import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { setup, origin, owner } from './shop-fixture.mjs';

test('panel privado: métricas agregadas, apariencia aislada y relevo voluntario del encargado', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  const now = Date.now(),
    root = '/mis-tiendas/pide-paga',
    shop = 'prueba-panel';
  const cookieName = '__Host-noctiva-merchant=';
  async function login(subject, email) {
    const first = await request('/auth/google', {}, now);
    const flow = first.headers.getSetCookie().at(0).split(';')[0];
    const state = new URL(first.headers.get('Location')).searchParams.get('state');
    const done = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: flow } },
      now,
      async () => ({ subject, email }),
    );
    return done.headers
      .getSetCookie()
      .find((c) => c.startsWith(cookieName))
      ?.split(';')[0];
  }
  const get = (path, Cookie) => request(path, { headers: { Cookie } }, now);
  const post = (path, Cookie, values, Origin = origin) =>
    request(
      path,
      { method: 'POST', headers: { Cookie, Origin }, body: new URLSearchParams(values) },
      now,
    );
  const current = () =>
    raw
      .prepare(
        "SELECT google_subject FROM store_memberships WHERE store_slug=? AND access_role='owner'",
      )
      .get(shop)?.google_subject;
  try {
    raw
      .prepare(
        "INSERT INTO store_creations(slug,name,google_subject) VALUES (?,'Tienda de prueba','old-owner')",
      )
      .run(shop);
    const admin = await login('admin-one', 'admin@example.com');
    const old = await login('old-owner', owner);
    assert.ok(admin && old);
    assert.equal((await get(root, old)).status, 403);
    assert.equal(
      (
        await post(root, old, {
          action: 'invite-owner',
          store: shop,
          email: 'incoming@example.com',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await post(root, admin, {
          action: 'invite-owner',
          store: 'pide-paga',
          email: 'incoming@example.com',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await post(
          root,
          admin,
          { action: 'invite-owner', store: shop, email: 'incoming@example.com' },
          'https://otro.example',
        )
      ).status,
      403,
    );

    const ps = [];
    await worker.fetch(new Request(origin + '/mis-tiendas?test=no-guardar'), env, {
      waitUntil(p) {
        ps.push(p);
      },
    });
    await Promise.all(ps);
    assert.equal(
      raw
        .prepare("SELECT COUNT(*) AS n FROM platform_request_hourly WHERE route='/mis-tiendas'")
        .get().n,
      1,
    );
    raw
      .prepare("INSERT INTO platform_request_hourly VALUES (?,'/tiendas/:slug',403,250,6)")
      .run(Math.floor(now / 3600000));
    const dashboard = await (await get(root + '?tienda=' + shop, admin)).text();
    assert.match(dashboard, /Administración de Pide-Paga/);
    assert.match(dashboard, /403 · Acceso denegado/);
    assert.match(dashboard, /≤ 250 ms/);
    assert.match(dashboard, /id="seccion-3" open/);
    assert.doesNotMatch(dashboard, /no-guardar/);
    assert.match(await (await get(root, admin)).text(), /id="seccion-1" open/);

    const invite = () =>
      post(root, admin, { action: 'invite-owner', store: shop, email: 'incoming@example.com' });
    assert.equal((await invite()).status, 303);
    assert.equal(current(), 'old-owner');
    assert.equal(
      (await post('/mis-tiendas', old, { action: 'accept-owner', store: shop })).status,
      409,
    );
    assert.equal((await post(root, admin, { action: 'cancel-owner', store: shop })).status, 303);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM platform_owner_invites').get().n, 0);
    assert.equal((await invite()).status, 303);
    const recipient = await login('new-owner', 'incoming@example.com');
    assert.ok(recipient);
    assert.match(await (await get('/mis-tiendas', recipient)).text(), /Aceptar el encargo/);
    assert.equal(
      (await post('/mis-tiendas', recipient, { action: 'accept-owner', store: shop })).status,
      303,
    );
    assert.equal(current(), 'new-owner');
    assert.equal(
      (await post('/mis-tiendas', recipient, { action: 'accept-owner', store: shop })).status,
      409,
    );
    assert.equal((await get('/tiendas/' + shop, old)).status, 404);
    assert.equal((await get('/tiendas/' + shop, recipient)).status, 200);

    const palette = { action: 'theme' };
    for (const mode of ['night', 'day'])
      Object.assign(
        palette,
        Object.fromEntries(
          Object.entries({
            background: mode === 'night' ? '#261840' : '#F5EBDD',
            surface: '#FFF6E9',
            text: '#2B1D3A',
            primary: '#5F8F5A',
            accent: '#663E21',
          }).map(([k, v]) => [mode + '-' + k, v]),
        ),
      );
    assert.equal((await post(root, admin, { ...palette, 'night-text': '#FFF6E9' })).status, 422);
    assert.equal((await post(root, recipient, palette)).status, 403);
    assert.equal((await post(root, admin, palette)).status, 303);
    const css = await (await get('/apariencia-plataforma.css', admin)).text();
    assert.match(css, /#261840/);
    assert.match(css, /#F5EBDD/);
    assert.match(await (await get('/mis-tiendas', recipient)).text(), /apariencia-plataforma\.css/);
    assert.doesNotMatch(
      await (await get('/tiendas/' + shop, recipient)).text(),
      /apariencia-plataforma\.css/,
    );
    assert.match(
      await (await worker.fetch(new Request(origin + '/'), env)).text(),
      /apariencia-plataforma\.css/,
    );
    assert.deepEqual(
      raw
        .prepare('SELECT action FROM platform_audit ORDER BY id')
        .all()
        .map((row) => row.action),
      [
        'Invitación de encargado creada',
        'Invitación de encargado retirada',
        'Invitación de encargado creada',
        'Encargo aceptado',
        'Apariencia guardada',
      ],
    );
    assert.equal(
      (
        await post(root, admin, {
          action: 'invite-owner',
          store: 'noctiva',
          email: 'incoming@example.com',
        })
      ).status,
      303,
    );
    assert.equal(
      (await post('/mis-tiendas', recipient, { action: 'accept-owner', store: 'noctiva' })).status,
      303,
    );
    assert.equal(
      raw
        .prepare(
          "SELECT google_subject FROM store_memberships WHERE store_slug='noctiva' AND access_role='owner'",
        )
        .get().google_subject,
      'new-owner',
    );
    assert.equal((await get('/tiendas/noctiva?vista=ajustes', recipient)).status, 200);
    assert.equal((await get('/tiendas/noctiva?vista=ajustes', old)).status, 404);
    assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    raw.close();
  }
});
