import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, owner } from './shop-fixture.mjs';
import { merchantRoute } from '../dist/server/index.js';

const local = 'https://localhost:8787',
  root = '/mis-tiendas/nueva/importar',
  source = 'https://menu.example.org/restaurant';
const token = 'a'.repeat(48),
  account = 'b'.repeat(32),
  relay = 'c'.repeat(64);
const start = 1_000_000;
const staticShell = '<html><div id="__next"></div><script src="/static/bundle.js"></script></html>';
const cards =
  '<html><section class="menu-section"><h2>Platos</h2><article class="menu-item"><h3>Pizza</h3><span class="price">12 EUR</span><p class="description">Tomate</p></article></section><script>window.alert("never run")</script></html>';
function response(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}
async function login(req) {
  const first = await req('/auth/google');
  const flow = first.headers.getSetCookie()[0].split(';')[0];
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const logged = await req(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: flow } },
    start,
    async () => ({ subject: 'render-owner', email: owner }),
  );
  return logged.headers.getSetCookie().at(-1).split(';')[0];
}
function configure(env) {
  Object.assign(env, {
    APP_ORIGIN: local,
    STORE_CREATOR_EMAIL: owner,
    ONBOARDING_WINDOWS_OCR_KEY: relay,
    CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED: '1',
    CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID: account,
    CLOUDFLARE_BROWSER_RUN_TOKEN: token,
    CLOUDFLARE_BROWSER_RUN_HOSTS: 'menu.example.org',
  });
}
function mockTransport(t, options) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const u = new URL(input);
    if (u.origin === 'http://127.0.0.1:4181') {
      assert.equal(init.headers.Authorization, 'Bearer ' + relay);
      assert.equal(init.redirect, 'manual');
      if (u.pathname === '/estado')
        return new Response(null, {
          status: 204,
          headers: { 'X-Onboarding-Web-Render-Check': '1' },
        });
      const data = JSON.parse(init.body);
      assert.equal(data.confirmed, true);
      assert.equal(data.url, source);
      if (u.pathname === '/web') return response({ url: source, html: staticShell });
      assert.equal(u.pathname, '/web-render-check');
      return response({ url: source, allowed: options.preflight !== false });
    }
    assert.equal(
      u.href,
      'https://api.cloudflare.com/client/v4/accounts/' + account + '/browser-run/content',
    );
    assert.equal(init.headers.Authorization, 'Bearer ' + token);
    assert.equal(init.redirect, 'manual');
    const body = JSON.parse(init.body);
    calls.push(body);
    assert.equal(body.url, source);
    assert.equal(body.actionTimeout, 20000);
    assert.equal(body.gotoOptions.timeout, 12000);
    assert.equal(body.cookies, undefined);
    assert.equal(body.authenticate, undefined);
    assert.equal(body.addScriptTag, undefined);
    assert.deepEqual(body.allowResourceTypes, ['document', 'stylesheet', 'script', 'xhr', 'fetch']);
    const allow = new RegExp(body.allowRequestPattern[0]);
    assert.equal(allow.test(source), true);
    for (const forbidden of [
      'https://menu.example.org.evil.com/',
      'https://menu.example.org@evil.com/',
      'https://menu.example.org:8080/',
      'http://menu.example.org/',
      'https://127.0.0.1/',
      'https://other.example.org/',
    ])
      assert.equal(allow.test(forbidden), false);
    return (
      options.provider?.() ??
      response({ success: true, meta: { finalUrl: source, status: 200 }, result: cards }, 200, {
        'X-Browser-Ms-Used': '8000',
      })
    );
  });
  return calls;
}
for (const mode of [
  'success',
  'quota',
  'busy',
  'preflight',
  'redirect',
  'unexpected',
  'timeout',
  'oversize',
  'no-verified-plan',
])
  test(
    'Browser Run route ' + mode + ' is consent-gated, bounded and never publishes',
    async (t) => {
      const { raw, env } = setup();
      configure(env);
      if (mode === 'no-verified-plan') env.CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED = '0';
      const req = (path, options = {}, now = start, exchange) =>
        merchantRoute(new Request(local + path, options), env, now, exchange);
      try {
        const cookie = await login(req);
        const transport = { preflight: mode !== 'preflight' };
        if (mode === 'quota')
          transport.provider = () =>
            response(
              {
                success: false,
                errors: [{ code: 2001, message: 'Browser time limit exceeded for today' }],
              },
              429,
            );
        if (mode === 'busy')
          transport.provider = () =>
            response(
              { success: false, errors: [{ code: 2001, message: 'Rate limit exceeded' }] },
              429,
            );
        if (mode === 'redirect')
          transport.provider = () =>
            response({
              success: true,
              meta: { finalUrl: 'https://other.example.org/', status: 200 },
              result: cards,
            });
        if (mode === 'unexpected')
          transport.provider = () => response({ success: true, result: cards });
        if (mode === 'timeout')
          transport.provider = () => {
            throw new DOMException('timeout', 'TimeoutError');
          };
        if (mode === 'oversize')
          transport.provider = () =>
            response({
              success: true,
              meta: { finalUrl: source, status: 200 },
              result: 'x'.repeat(1024 * 1024 + 1),
            });
        const calls = mockTransport(t, transport);
        const post = (path, data, now = start, custom = {}) =>
          req(
            root + path,
            {
              method: 'POST',
              headers: {
                Origin: local,
                Cookie: cookie,
                'Content-Type': 'application/json',
                ...custom,
              },
              body: JSON.stringify(data),
            },
            now,
          );
        const modeReply = await (await req(root + '/modo', { headers: { Cookie: cookie } })).json();
        assert.equal(modeReply.webRender, mode !== 'no-verified-plan');
        const staticResponse = await post('/web', { url: source, confirmed: true });
        assert.equal(staticResponse.status, 200);
        const draft = await staticResponse.json();
        if (mode === 'no-verified-plan') {
          assert.equal(draft.webRenderAuth, undefined);
          assert.equal(
            (await post('/web-render', { url: source, confirmed: true, authorization: 'fake' }))
              .status,
            503,
          );
          assert.equal(calls.length, 0);
          return;
        }
        assert.equal(draft.webRenderSource, source);
        assert.equal(typeof draft.webRenderAuth, 'string');
        assert.equal(draft.webCatalogStatus, 'dynamic');
        const data = { url: source, confirmed: true, authorization: draft.webRenderAuth };
        assert.equal((await post('/web-render', { ...data, confirmed: false })).status, 422);
        assert.equal(
          (await post('/web-render', { ...data, url: 'https://127.0.0.1/' })).status,
          403,
        );
        assert.equal(calls.length, 0);
        const before = raw.prepare('SELECT count(*) n FROM stores').get().n;
        const result = await post('/web-render', data, start + 1);
        const value = await result.json();
        if (mode === 'success') {
          assert.equal(result.status, 200, JSON.stringify(value));
          assert.equal(value.productos[0]?.nombre, 'Pizza');
          assert.equal(value.productos[0]?.precio, '12');
          assert.equal(value.productos[0]?.categoria, 'Platos');
          assert.equal(value.webRenderedSource, source);
          assert.equal(Object.hasOwn(value, 'html'), false);
          assert.equal(JSON.stringify(value).includes(token), false);
          assert.equal(calls.length, 1);
        } else if (mode === 'quota' || mode === 'busy') {
          assert.equal(result.status, 429, JSON.stringify(value));
          assert.equal(value.errorCode, mode === 'quota' ? 'web-render-quota' : 'web-render-busy');
          assert.ok(value.retryAt > start);
          const retry = await post('/web-render', data, start + 80_000);
          if (mode === 'quota') {
            assert.equal(retry.status, 429);
            assert.equal((await retry.json()).retryAt, 86_400_000);
            assert.equal(calls.length, 1);
          }
        } else {
          assert.equal(result.status, 422, JSON.stringify(value));
          assert.equal(
            value.errorCode,
            mode === 'preflight'
              ? 'web-render-blocked'
              : mode === 'timeout'
                ? 'web-render-timeout'
                : 'web-render-invalid',
          );
          assert.equal(calls.length, mode === 'preflight' ? 0 : 1);
        }
        assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, before);
      } finally {
        raw.close();
      }
    },
  );
