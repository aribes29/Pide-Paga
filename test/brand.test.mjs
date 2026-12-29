import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { origin, owner, setup } from './shop-fixture.mjs';

test('la marca enlaza un favicon sin sesión y el botón de crear usa un icono', async () => {
  const { request, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  const root = await worker.fetch(new Request(origin), env);
  assert.match(await root.text(), /<link rel="icon"[^>]+href="\/favicon.svg"/);
  const favicon = await worker.fetch(new Request(origin + '/favicon.svg'), env);
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers.get('Content-Type'), /^image\/svg\+xml/);
  assert.match(await favicon.text(), /<svg .*viewBox="0 0 64 64"/);
  assert.equal(favicon.headers.has('Set-Cookie'), false);
  const start = await request('/auth/google');
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const login = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject: 'brand-test-owner', email: owner }),
  );
  const session = login.headers.getSetCookie().at(-1).split(';')[0];
  const html = await (await request('/mis-tiendas', { headers: { Cookie: session } })).text();
  assert.match(html, /class="platform-wordmark"/);
  assert.match(html, /<link rel="icon"[^>]+href="\/favicon.svg"/);
  assert.match(html, /class="ml-create create-store-link"[^>]+>\s*<svg/);
  const onboarding = await request('/mis-tiendas/nueva/importar', { headers: { Cookie: session } });
  assert.equal(onboarding.status, 200);
  assert.match(await onboarding.text(), /<link rel="icon"[^>]+href="\/favicon.svg"/);
});
