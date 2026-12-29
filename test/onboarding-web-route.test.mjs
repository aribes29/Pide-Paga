import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';
import { merchantRoute } from '../dist/server/index.js';

const route = '/mis-tiendas/nueva/importar';
const local = 'https://localhost:8787';
const localKey = 'a'.repeat(64); // synthetic only
const fixtureSite = 'https://merchant.example.org/menu';
const html =
  '<html><script type="application/ld+json">' +
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: 'Cafetería ficticia',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Calle de prueba 2',
      addressLocality: 'Reus',
    },
    telephone: '+34000000000',
  }) +
  '</script><a href="https://menu.example.org/restaurant">Carta</a><table><caption>Carta</caption><thead><tr><th>Nombre</th><th>Precio</th></tr></thead><tbody><tr><td>Flan</td><td>3 EUR</td></tr></tbody></table></html>';

async function merchantLogin(request) {
  const start = await request('/auth/google');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject: 'web-import-owner', email: owner }),
  );
  return response.headers.getSetCookie().at(-1).split(';')[0];
}

test('la importación web local requiere creador, origen correcto, confirmación y cuota; solo devuelve borrador', async (t) => {
  const { raw, env } = setup();
  env.APP_ORIGIN = local;
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = localKey;
  const req = (path, options = {}, now = 1_000_000, exchange) =>
    merchantRoute(new Request(local + path, options), env, now, exchange);
  try {
    const cookie = await merchantLogin(req);
    let webCalls = 0;
    t.mock.method(globalThis, 'fetch', async (input, init) => {
      const url = new URL(input);
      assert.equal(url.origin, 'http://127.0.0.1:4181');
      assert.equal(init.redirect, 'manual');
      assert.equal(init.headers.Authorization, 'Bearer ' + localKey);
      if (url.pathname === '/estado') return new Response(null, { status: 204 });
      assert.equal(url.pathname, '/web');
      webCalls++;
      assert.deepEqual(JSON.parse(init.body), { url: fixtureSite, confirmed: true });
      return new Response(
        JSON.stringify({
          url: fixtureSite,
          html,
          pages: [
            { url: fixtureSite, html },
            {
              url: 'https://merchant.example.org/contact',
              html: '<section><p class="contact-label">Horario</p><ul><li><span>Lunes</span><b>10:00-14:00</b></li></ul></section><div class="carta-seccion" id="entrantes"><h2>Entrantes</h2><div class="type-carta-menu" data-elementor-type="loop-item"><div class="lp-plato-txt"><h3>Focaccia</h3><div class="elementor-widget-text-editor">Tomate</div></div><div class="lp-precio-wrap"></div></div></div>',
            },
          ],
          warnings: [{ url: 'https://merchant.example.org/hours', code: 'web-http' }],
          limited: true,
        }),
        {
          headers: { 'Content-Type': 'application/json' },
        },
      );
    });
    const data = { url: fixtureSite, confirmed: true };
    const post = (body, headers = {}) =>
      req(route + '/web', {
        method: 'POST',
        headers: { Origin: local, 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
    assert.notEqual((await post(data)).status, 200);
    assert.equal(
      (await post(data, { Cookie: cookie, Origin: 'https://evil.example.org' })).status,
      403,
    );
    assert.equal((await post({ ...data, confirmed: false }, { Cookie: cookie })).status, 422);
    assert.equal(webCalls, 0);
    const mode = await (await req(route + '/modo', { headers: { Cookie: cookie } })).json();
    assert.equal(mode.web, true);
    const before = raw.prepare('SELECT count(*) n FROM stores').get().n;
    const result = await post(data, { Cookie: cookie });
    assert.equal(result.status, 200);
    const draft = await result.json();
    assert.equal(webCalls, 1);
    assert.equal(draft.webSource, fixtureSite);
    assert.equal(draft.tienda.nombre, 'Cafetería ficticia');
    assert.equal(Object.hasOwn(draft, 'html'), false);
    assert.deepEqual(draft.webMenuLinks, ['https://menu.example.org/restaurant']);
    assert.equal(draft.webCatalogStatus, 'ready');
    assert.deepEqual(draft.webPages, [fixtureSite, 'https://merchant.example.org/contact']);
    assert.equal(draft.webWarnings[0].code, 'web-http');
    assert.equal(draft.webLimited, true);
    assert.ok(
      draft.webEvidence.horario.some(
        (e) => e.url.endsWith('/contact') && e.value === '10:00-14:00',
      ),
    );
    assert.equal(draft.productos[0].nombre, 'Flan');
    assert.equal(draft.productos[0].precio, '3');
    const pending = draft.productos.find((p) => p.nombre === 'Focaccia');
    assert.equal(pending.precio, '');
    assert.equal(pending.verificar, true);
    const rejected = await req(route + '/publicar', {
      method: 'POST',
      headers: { Origin: local, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...draft, importId: crypto.randomUUID(), confirmados: true }),
    });
    assert.equal(rejected.status, 422);
    assert.match((await rejected.json()).error, /Confirma los nombres y los precios/);
    assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, before);
  } finally {
    raw.close();
  }
});

test('external menu is a separately confirmed public URL and dynamic shell has clear status', async (t) => {
  const { raw, env } = setup();
  env.APP_ORIGIN = local;
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = localKey;
  const req = (path, options = {}, now = 1_000_000, exchange) =>
    merchantRoute(new Request(local + path, options), env, now, exchange);
  try {
    const cookie = await merchantLogin(req),
      provider = 'https://menu.example.org/restaurant';
    let calls = [];
    let fail = false;
    t.mock.method(globalThis, 'fetch', async (input, init) => {
      const u = new URL(input);
      assert.equal(u.origin, 'http://127.0.0.1:4181');
      assert.equal(u.pathname, '/web');
      const body = JSON.parse(init.body);
      calls.push(body.url);
      if (fail === 'connector') throw Error('fixture relay unreachable');
      if (fail)
        return new Response(JSON.stringify({ errorCode: 'web-http' }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        });
      const page =
        body.url === fixtureSite
          ? '<html><nav><a href="' + provider + '">Ver la carta</a></nav></html>'
          : '<html><body><div id="__next"></div><script src="/static.js"></script><script id="__NEXT_DATA__" type="application/json">{}</script></body></html>';
      return new Response(JSON.stringify({ url: body.url, html: page }), {
        headers: { 'Content-Type': 'application/json' },
      });
    });
    let now = 1_000_000;
    const post = (body) =>
      req(
        route + '/web',
        {
          method: 'POST',
          headers: { Cookie: cookie, Origin: local, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        (now += 80_000),
      );
    const a = await (await post({ url: fixtureSite, confirmed: true })).json();
    assert.equal(a.webCatalogStatus, 'empty');
    assert.deepEqual(a.webMenuLinks, [provider]);
    assert.deepEqual(calls, [fixtureSite]);
    assert.equal((await post({ url: provider, confirmed: false })).status, 422);
    assert.deepEqual(calls, [fixtureSite]);
    const b = await (await post({ url: provider, confirmed: true })).json();
    assert.equal(b.webCatalogStatus, 'dynamic');
    assert.equal(b.productos.length, 0);
    assert.deepEqual(calls, [fixtureSite, provider]);
    fail = true;
    const e = await post({ url: provider, confirmed: true });
    assert.equal(e.status, 422);
    assert.equal((await e.json()).errorCode, 'web-http');
    const before = calls.length;
    const invalid = await post({ url: 'https://127.0.0.1/', confirmed: true });
    assert.equal((await invalid.json()).errorCode, 'web-url');
    assert.equal(calls.length, before);
    fail = 'connector';
    const disconnected = await post({ url: provider, confirmed: true });
    assert.equal((await disconnected.json()).errorCode, 'web-connector');
  } finally {
    raw.close();
  }
});
test('la importación web está deshabilitada fuera de develop local, incluso con clave', async (t) => {
  const { raw, env, request } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = localKey;
  try {
    const cookie = await merchantLogin(request);
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async () => {
      calls++;
      throw Error('No debe salir a red');
    });
    const mode = await (await request(route + '/modo', { headers: { Cookie: cookie } })).json();
    assert.equal(mode.web, false);
    const denied = await request(route + '/web', {
      method: 'POST',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: fixtureSite, confirmed: true }),
    });
    assert.equal(denied.status, 503);
    assert.equal(calls, 0);
  } finally {
    raw.close();
  }
});

test('local uses reviewed reader first and never retries a rejection over the connector', async (t) => {
  const { raw, request, env } = setup(true, true, local);
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = localKey;
  env.ONBOARDING_CLOUD_WEB_HOSTS = 'merchant.example.org';
  try {
    const cookie = await merchantLogin(request);
    let loopback = 0,
      dns = 0;
    t.mock.method(globalThis, 'fetch', async (input, init) => {
      const url = new URL(input);
      if (url.origin === 'https://cloudflare-dns.com') {
        dns++;
        return Response.json({ Status: 0, Answer: [{ type: 1, data: '127.0.0.1' }] });
      }
      assert.equal(url.origin, 'http://127.0.0.1:4181');
      assert.equal(url.pathname, '/web');
      assert.equal(init.headers.Authorization, 'Bearer ' + localKey);
      loopback++;
      return Response.json({ url: 'https://other.example.org/menu', html });
    });
    let now = 1_000_000;
    const post = (url) =>
      request(
        route + '/web',
        {
          method: 'POST',
          headers: { Origin: local, Cookie: cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, confirmed: true }),
        },
        (now += 90_000),
      );
    const blocked = await post(fixtureSite);
    assert.equal(blocked.status, 422);
    assert.equal((await blocked.json()).errorCode, 'web-dns');
    assert.equal(dns, 1);
    assert.equal(loopback, 0);
    const optional = await post('https://other.example.org/menu');
    assert.equal(optional.status, 200);
    assert.equal(loopback, 1);
    assert.equal((await optional.json()).productos[0].nombre, 'Flan');
  } finally {
    raw.close();
  }
});
