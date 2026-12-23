import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

test('solo administración puede cambiar el límite de reparto y Ajustes aplica el límite guardado', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  const root = '/mis-tiendas/pide-paga',
    settings = '/tiendas/noctiva/ajustes';
  async function login(subject, email) {
    const first = await request('/auth/google');
    const flow = first.headers.getSetCookie().at(0).split(';')[0];
    const state = new URL(first.headers.get('Location')).searchParams.get('state');
    const done = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: flow } },
      1_000_000,
      async () => ({ subject, email }),
    );
    return done.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-noctiva-merchant='))
      .split(';')[0];
  }
  const get = (path, Cookie) => request(path, { headers: { Cookie } });
  const post = (path, Cookie, values, Origin = origin) =>
    request(path, {
      method: 'POST',
      headers: { Cookie, Origin },
      body: new URLSearchParams(values),
    });
  const limit = (Cookie, max_km, site = origin) =>
    post(root, Cookie, { action: 'set-delivery-radius', max_km }, site);
  const hours = Object.fromEntries(
    ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [
      'hours_' + day + '_mode',
      'closed',
    ]),
  );
  const shop = (Cookie, radius_km) =>
    post(settings, Cookie, {
      ...hours,
      radius_km,
      address: 'Dirección de prueba',
      latitude: '41',
      longitude: '1',
      home_delivery: '1',
    });
  const max = () => raw.prepare('SELECT max_km FROM platform_delivery_policy').get()?.max_km;
  const stored = () =>
    raw.prepare("SELECT radius_km FROM store_operating_settings WHERE store_slug='noctiva'").get()
      ?.radius_km;
  try {
    const admin = await login('test-admin', 'admin@example.com'),
      merchant = await login('test-owner', owner);
    assert.equal((await limit(merchant, '8')).status, 403);
    assert.equal((await limit(admin, '8', 'https://otro.example')).status, 403);
    for (const bad of ['0', '501', '8.5', '']) assert.equal((await limit(admin, bad)).status, 422);
    assert.equal(max(), undefined);
    assert.equal((await shop(merchant, '10')).status, 303);
    assert.equal((await limit(admin, '8')).status, 409);
    assert.equal(stored(), 10);
    assert.equal((await limit(admin, '15')).status, 303);
    assert.equal(max(), 15);
    assert.equal(stored(), 10);
    const page = await (await get('/tiendas/noctiva?vista=ajustes', merchant)).text();
    assert.match(page, /name="radius_km" type="range" min="1" max="15"/);
    const tooHigh = await shop(merchant, '16');
    assert.equal(tooHigh.status, 422);
    assert.match(await tooHigh.text(), /entre 1 y 15 km/);
    assert.equal(stored(), 10);
    assert.equal((await shop(merchant, '15')).status, 303);
    assert.equal(stored(), 15);
    assert.equal(
      raw
        .prepare(
          "SELECT COUNT(*) AS n FROM platform_audit WHERE action='Límite de reparto actualizado'",
        )
        .get().n,
      1,
    );
  } finally {
    raw.close();
  }
});
