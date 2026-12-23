import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner, photo } from './shop-fixture.mjs';
import { merchantRoute } from '../dist/server/index.js';

const route = '/mis-tiendas/nueva/importar',
  local = 'https://localhost:8787',
  key = 'a'.repeat(64),
  site = 'https://merchant.example.org/menu',
  logo = 'https://merchant.example.org/logo.png';
const html =
  '<html><script type="application/ld+json">' +
  JSON.stringify({ '@type': 'Restaurant', name: 'Fixture', logo }) +
  '</script></html>';
const start = 1_000_000;
async function login(req) {
  const r = await req('/auth/google');
  const result = await req(
    '/auth/google/callback?code=fixture&state=' +
      new URL(r.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: r.headers.getSetCookie()[0].split(';')[0] } },
    start,
    async () => ({ subject: 'image-fixture-owner', email: owner }),
  );
  return result.headers.getSetCookie().at(-1).split(';')[0];
}
test('image import authorizes exact candidate, validates relay response, does not create records', async (t) => {
  const { raw, env } = setup();
  env.APP_ORIGIN = local;
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = key;
  const req = (path, options = {}, now = start, exchange) =>
    merchantRoute(new Request(local + path, options), env, now, exchange);
  try {
    const cookie = await login(req);
    let calls = 0;
    let responseMode = 'valid';
    t.mock.method(globalThis, 'fetch', async (input, init) => {
      const u = new URL(input);
      assert.equal(u.origin, 'http://127.0.0.1:4181');
      assert.equal(init.redirect, 'manual');
      assert.equal(init.headers.Authorization, 'Bearer ' + key);
      if (u.pathname === '/estado')
        return new Response(null, { status: 204, headers: { 'X-Onboarding-Web-Image': '1' } });
      if (u.pathname === '/web')
        return new Response(JSON.stringify({ url: site, html }), {
          headers: { 'Content-Type': 'application/json' },
        });
      assert.equal(u.pathname, '/web-imagen');
      calls++;
      assert.deepEqual(JSON.parse(init.body), {
        confirmed: true,
        kind: 'logo',
        source: site,
        url: logo,
      });
      if (responseMode === 'redirect')
        return new Response(null, {
          status: 302,
          headers: { Location: 'https://outside.example.org/' },
        });
      if (responseMode === 'bad-signature')
        return new Response(
          JSON.stringify({ mime: 'image/jpeg', base64: photo.toString('base64') }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      if (responseMode === 'big-dimensions') {
        const x = Buffer.from(photo);
        x.writeUInt32BE(50_000, 16);
        return new Response(JSON.stringify({ mime: 'image/png', base64: x.toString('base64') }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (responseMode === 'too-big')
        return new Response('x'.repeat(250_000), {
          headers: { 'Content-Type': 'application/json' },
        });
      return new Response(JSON.stringify({ mime: 'image/png', base64: photo.toString('base64') }), {
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const mode = await (await req(route + '/modo', { headers: { Cookie: cookie } })).json();
    assert.equal(mode.webImage, true);
    assert.equal(mode.webProductImage, false);
    const postWeb = await req(route + '/web', {
      method: 'POST',
      headers: { Cookie: cookie, Origin: local, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: site, confirmed: true }),
    });
    assert.equal(postWeb.status, 200);
    const d = await postWeb.json();
    assert.equal(d.webIdentity.logo, logo);
    assert.match(d.webImageAuth.logo, /^\d+\.[a-f0-9]{64}$/);
    const data = {
      confirmed: true,
      kind: 'logo',
      source: site,
      url: logo,
      authorization: d.webImageAuth.logo,
    };
    let now = start;
    const post = (body, headers = {}) => {
      now += 80_000;
      return req(
        route + '/web-imagen',
        {
          method: 'POST',
          headers: {
            Cookie: cookie,
            Origin: local,
            'Content-Type': 'application/json',
            ...headers,
          },
          body: JSON.stringify(body),
        },
        now,
      );
    };
    assert.notEqual((await post(data, { Cookie: '' })).status, 200);
    assert.equal((await post(data, { Origin: 'https://evil.example.org' })).status, 403);
    assert.equal((await post({ ...data, confirmed: false })).status, 422);
    assert.equal((await post({ ...data, url: logo + '?other' })).status, 422);
    assert.equal((await post({ ...data, url: 'https://other.example.org/logo.png' })).status, 422);
    assert.equal((await post({ ...data, kind: 'cabecera' })).status, 422);
    assert.equal(calls, 0);
    responseMode = 'redirect';
    assert.equal((await post(data)).status, 422);
    responseMode = 'bad-signature';
    assert.equal((await post(data)).status, 422);
    responseMode = 'big-dimensions';
    assert.equal((await post(data)).status, 422);
    responseMode = 'too-big';
    assert.equal((await post(data)).status, 422);
    responseMode = 'valid';
    const good = await post(data);
    assert.equal(good.status, 200);
    assert.equal((await good.json()).imagen, 'data:image/png;base64,' + photo.toString('base64'));
    assert.equal(good.headers.get('Cache-Control'), 'no-store');
    assert.equal(calls, 5);
    assert.equal(raw.prepare("SELECT count(*) n FROM stores WHERE slug='fixture'").get().n, 0);
  } finally {
    raw.close();
  }
});
test('product image route requires the exact row identity and uses bounded relay', async (t) => {
  const { raw, env } = setup();
  env.APP_ORIGIN = local;
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = key;
  const req = (path, options = {}, now = start, exchange) =>
    merchantRoute(new Request(local + path, options), env, now, exchange);
  try {
    const cookie = await login(req),
      pic = 'https://merchant.example.org/flan.png';
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async (input, init) => {
      const u = new URL(input);
      assert.equal(u.origin, 'http://127.0.0.1:4181');
      if (u.pathname === '/estado')
        return new Response(null, {
          status: 204,
          headers: { 'X-Onboarding-Web-Image': '1', 'X-Onboarding-Web-Product-Image': '1' },
        });
      if (u.pathname === '/web')
        return new Response(
          JSON.stringify({
            url: site,
            html:
              '<script type="application/ld+json">' +
              JSON.stringify({
                '@type': 'Restaurant',
                name: 'Fixture',
                hasMenu: {
                  hasMenuItem: [
                    {
                      '@type': 'MenuItem',
                      name: 'Flan',
                      image: pic,
                      offers: { price: 3, priceCurrency: 'EUR' },
                    },
                  ],
                },
              }) +
              '</script>',
          }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      assert.equal(u.pathname, '/web-imagen');
      calls++;
      assert.deepEqual(JSON.parse(init.body), {
        confirmed: true,
        kind: 'producto',
        source: site,
        url: pic,
      });
      return new Response(JSON.stringify({ mime: 'image/png', base64: photo.toString('base64') }), {
        headers: { 'Content-Type': 'application/json' },
      });
    });
    assert.equal(
      (await (await req(route + '/modo', { headers: { Cookie: cookie } })).json()).webProductImage,
      true,
    );
    let now = start;
    const post = (path, body) =>
      req(
        route + path,
        {
          method: 'POST',
          headers: { Cookie: cookie, Origin: local, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        (now += 80_000),
      );
    const draft = await (await post('/web', { url: site, confirmed: true })).json();
    const p = draft.productos[0];
    assert.equal(p.webFotoUrl, pic);
    assert.ok(p.webFoto.authorization);
    assert.ok(p.webFoto.productId);
    const body = { kind: 'producto', confirmed: true, source: site, url: pic, ...p.webFoto };
    assert.equal(
      (await post('/web-imagen', { ...body, productId: crypto.randomUUID() })).status,
      422,
    );
    assert.equal((await post('/web-imagen', { ...body, confirmed: false })).status, 422);
    assert.equal((await post('/web-imagen', { ...body, url: pic + '?other' })).status, 422);
    assert.equal(calls, 0);
    const good = await post('/web-imagen', body);
    assert.equal(good.status, 200);
    assert.equal(calls, 1);
    assert.equal((await good.json()).imagen, 'data:image/png;base64,' + photo.toString('base64'));
    assert.equal(raw.prepare("SELECT count(*) n FROM stores WHERE slug='fixture'").get().n, 0);
  } finally {
    raw.close();
  }
});
test('image route unavailable in staging/production even with connector key', async (t) => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  env.ONBOARDING_WINDOWS_OCR_KEY = key;
  try {
    const cookie = await login(request);
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async () => {
      calls++;
      throw Error('No network');
    });
    const result = await request(route + '/web-imagen', {
      method: 'POST',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        confirmed: true,
        kind: 'logo',
        source: site,
        url: logo,
        authorization: 'fake',
      }),
    });
    assert.equal(result.status, 503);
    assert.equal(calls, 0);
  } finally {
    raw.close();
  }
});
