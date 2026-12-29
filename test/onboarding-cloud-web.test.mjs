import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin as cloudOrigin, owner } from './shop-fixture.mjs';

const route = '/mis-tiendas/nueva/importar';
const host = 'merchant.example.org';
const site = 'https://' + host;
const table =
  '<table><caption>Carta</caption><thead><tr><th>Nombre</th><th>Precio</th></tr></thead><tbody><tr><td>Flan</td><td>3 EUR</td></tr></tbody></table>';
const response = (body, media = 'text/html', status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': media } });
async function login(request) {
  const start = await request('/auth/google');
  const result = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject: 'cloud-reader-owner', email: owner }),
  );
  return result.headers.getSetCookie().at(-1).split(';')[0];
}

for (const origin of [cloudOrigin, 'https://localhost:8787']) {
  test('reviewed HTML host, consent, same-host menu and draft: ' + origin, async (t) => {
    const { raw, env, request } = setup(true, true, origin);
    try {
      env.STORE_CREATOR_EMAIL = owner;
      if (origin === cloudOrigin) env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL = 'fixture@example.invalid';
      env.ONBOARDING_CLOUD_WEB_HOSTS = host;
      const cookie = await login(request);
      let calls = [],
        mode = 'ok',
        now = 1_000_000;
      t.mock.method(globalThis, 'fetch', async function (input, init) {
        // Workers rejects fetch when called with a class instance as its receiver.
        if (this !== globalThis)
          throw new TypeError('Illegal invocation: incorrect this reference');
        const u = new URL(input);
        calls.push(u.href);
        assert.equal(init.redirect, 'manual');
        assert.equal(init.method, 'GET');
        assert.equal(new Headers(init.headers).get('Authorization'), null);
        assert.equal(new Headers(init.headers).get('Cookie'), null);
        if (u.host === 'cloudflare-dns.com') {
          assert.equal(u.searchParams.get('name'), host);
          const type = u.searchParams.get('type');
          return response(
            JSON.stringify({
              Status: 0,
              Answer:
                type === 'A'
                  ? [{ type: 1, data: mode === 'private' ? '127.0.0.1' : '93.184.216.34' }]
                  : [],
            }),
            'application/dns-json',
          );
        }
        assert.equal(u.host, host);
        if (u.pathname === '/robots.txt')
          return response(
            mode === 'robots' ? 'User-agent: *\nDisallow: /' : 'User-agent: *\nDisallow: /private',
            'text/plain',
          );
        if (mode === 'redirect')
          return new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1/' } });
        if (mode === 'large') return response('a'.repeat(1024 * 1024 + 1));
        if (u.pathname === '/')
          return response(
            '<main><a href="/menu">Carta</a><a href="https://elsewhere.example.org/menu">Carta externa</a><a href="/admin">Carta</a></main>',
          );
        if (u.pathname === '/menu' || u.pathname === '/carta/') return response(table);
        throw Error('unexpected path');
      });
      const post = (url, confirmed = true, override = {}) =>
        request(
          route + '/web',
          {
            method: 'POST',
            headers: {
              Origin: origin,
              Cookie: cookie,
              'Content-Type': 'application/json',
              ...override,
            },
            body: JSON.stringify({ url, confirmed }),
          },
          (now += 90_000),
        );
      const count = raw.prepare('SELECT count(*) n FROM stores').get().n;
      assert.equal(
        (await (await request(route + '/modo', { headers: { Cookie: cookie } })).json()).web,
        true,
      );
      assert.equal((await post(site + '/', false)).status, 422);
      assert.equal(
        (await post(site + '/', true, { Origin: 'https://evil.example.org' })).status,
        403,
      );
      assert.equal(
        (await (await post('https://unreviewed.example.org/menu')).json()).errorCode,
        'web-host',
      );
      assert.equal((await (await post(site + '/admin')).json()).errorCode, 'web-url');
      assert.equal(calls.length, 0);
      const result = await post(site + '/');
      assert.equal(result.status, 200);
      const draft = await result.json();
      assert.equal(draft.productos[0].nombre, 'Flan');
      assert.equal(draft.productos[0].precio, '3');
      assert.equal(draft.webCatalogStatus, 'ready');
      assert.deepEqual(draft.webPages, [site + '/', site + '/menu']);
      assert.equal(Object.hasOwn(draft, 'html'), false);
      assert.deepEqual(draft.webImageAuth, {});
      assert.equal(calls.length, 5);
      calls = [];
      const branch = await post(site + '/carta/?restaurante=reus_prim');
      assert.equal(branch.status, 200);
      assert.equal((await branch.json()).productos.length, 1);
      assert.equal(calls.length, 4);
      mode = 'private';
      calls = [];
      assert.equal((await (await post(site + '/menu')).json()).errorCode, 'web-dns');
      assert.equal(calls.length, 1);
      mode = 'robots';
      calls = [];
      assert.equal((await (await post(site + '/menu')).json()).errorCode, 'web-http');
      assert.equal(calls.length, 3);
      mode = 'redirect';
      calls = [];
      assert.equal((await (await post(site + '/menu')).json()).errorCode, 'web-redirect');
      assert.equal(calls.length, 4);
      mode = 'large';
      calls = [];
      assert.equal((await (await post(site + '/menu')).json()).errorCode, 'web-limit');
      assert.equal(calls.length, 4);
      assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, count);
      if (origin === cloudOrigin) delete env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL;
      else delete env.ONBOARDING_CLOUD_WEB_HOSTS;
      calls = [];
      assert.equal((await post(site + '/menu')).status, 503);
      assert.equal(calls.length, 0);
    } finally {
      raw.close();
    }
  });
}
