import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

const merchant = '/tiendas/noctiva',
  team = merchant + '/equipo';
async function login(request, subject, email, now = 1_000_000, mode = '') {
  const start = await request('/auth/google' + mode, {}, now);
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const callback = await request(
    '/auth/google/callback?state=' + state + '&code=fake',
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    now,
    async () => ({ subject, email }),
  );
  return { callback, cookie: callback.headers.getSetCookie().at(-1)?.split(';')[0] };
}
const headers = (cookie) => ({ Cookie: cookie, Origin: origin, Accept: 'application/json' });
test('contacto y equipo conservan permisos por tienda, aceptación y un solo encargado', async () => {
  const { request, raw } = setup();
  try {
    const oldSubject = 'owner-noctiva',
      staffSubject = 'staff-noctiva',
      staffEmail = 'employee@example.com';
    const old = await login(request, oldSubject, owner);
    assert.equal(old.callback.status, 303);
    const customer = await login(
      request,
      'customer-noctiva',
      'buyer@example.com',
      1_000_000,
      '?modo=cliente',
    );
    const get = (path, cookie = old.cookie, now = 1_000_000) =>
      request(path, { headers: { Cookie: cookie } }, now);
    const settings = await (await get(merchant + '?vista=ajustes')).text();
    assert.match(settings, /data-settings-fold="1" name="noctiva-settings" open/);
    assert.match(settings, /data-settings-fold="2" name="noctiva-settings">/);
    assert.match(settings, /name="contact_phone"/);
    assert.doesNotMatch(
      await (await get('/comprar/noctiva', customer.cookie)).text(),
      /shop-public-contact/,
    );
    const postSettings = (overrides = {}) =>
      request(merchant + '/ajustes', {
        method: 'POST',
        headers: headers(old.cookie),
        body: new URLSearchParams({
          ...Object.fromEntries(
            ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [
              'hours_' + day + '_mode',
              'closed',
            ]),
          ),
          address: 'Carrer de prova 12, Reus',
          latitude: '41,1498',
          longitude: '1.1055',
          home_delivery: '1',
          radius_km: '6',
          hours_mon_mode: 'open',
          hours_mon_first_start: '09:00',
          hours_mon_first_end: '14:30',
          hours_mon_second_start: '17:00',
          hours_mon_second_end: '20:00',
          pickup_enabled: '0',
          shipping_cents: '2,90',
          payment_present: '1',
          payment_method: 'cash',
          payment_cash: '1',
          exception_present: '1',
          exception_from: '2026-12-24',
          exception_to: '',
          exception_start: '',
          exception_end: '',
          exception_mode: 'closed',
          exception_note: 'Festivo',
          ...overrides,
        }),
      });
    const initial = await postSettings({ contact_email: 'anterior@example.com' });
    assert.equal(initial.status, 303, await initial.clone().text());
    const preserved = () =>
      raw
        .prepare(
          "SELECT address,home_delivery,radius_km,pickup_enabled,shipping_cents,hours_json,payment_json,exceptions_json FROM store_operating_settings WHERE store_slug='noctiva'",
        )
        .get();
    const before = preserved();
    assert.equal(before.shipping_cents, 290);
    assert.match(before.payment_json, /cash/);
    assert.match(before.exceptions_json, /Festivo/);
    const save = await postSettings({
      contact_phone: '+34 600 012 345',
      contact_email: 'hola@example.com',
      contact_whatsapp: '+34 623 987 654',
    });
    assert.equal(save.status, 303, await save.clone().text());
    assert.deepEqual(preserved(), before);
    let publicHtml = await (await get('/comprar/noctiva', customer.cookie)).text();
    assert.match(publicHtml, /hola@example\.com/);
    assert.match(publicHtml, /600 012 345/);
    assert.doesNotMatch(publicHtml, /Encargado y empleados|employee@example\.com/);
    const bad = await postSettings({ contact_email: 'dirección incorrecta' });
    assert.equal(bad.status, 422);
    assert.equal(
      raw
        .prepare("SELECT contact_email FROM store_operating_settings WHERE store_slug='noctiva'")
        .get().contact_email,
      'hola@example.com',
    );
    const post = (cookie, data, now = 1_000_000, path = team) =>
      request(
        path,
        { method: 'POST', headers: headers(cookie), body: new URLSearchParams(data) },
        now,
      );
    const invite = await post(old.cookie, { action: 'invite', email: staffEmail, role: 'kitchen' });
    assert.equal(invite.status, 200, await invite.clone().text());
    assert.match(await invite.text(), /pend|invitación/i);
    assert.equal(
      (await post(old.cookie, { action: 'invite', email: staffEmail, role: 'kitchen' })).status,
      409,
    );
    assert.equal(
      (await post(old.cookie, { action: 'invite', email: owner, role: 'kitchen' })).status,
      422,
    );
    const staff = await login(request, staffSubject, staffEmail);
    assert.equal(staff.callback.status, 303);
    assert.match(await (await get('/mis-tiendas', staff.cookie)).text(), /Aceptar invitación/);
    assert.equal((await get(merchant, staff.cookie)).status, 404);
    assert.equal(
      (await post(staff.cookie, { action: 'invite', email: 'other@example.com', role: 'waiter' }))
        .status,
      403,
    );
    assert.equal((await post(staff.cookie, { action: 'accept' })).status, 200);
    const item = '20000000-0000-4000-8000-000000000001';
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva','Bote','Prueba',451,1,6,3)",
      )
      .run(item);
    const kitchen = await (await get(merchant, staff.cookie)).text();
    assert.match(kitchen, /Área de Cocina/);
    assert.doesNotMatch(kitchen, /4,51|Equipo de la tienda/);
    assert.equal((await get(merchant + '?vista=ajustes', staff.cookie)).status, 403);
    assert.equal((await get(merchant + '/productos/' + item, staff.cookie)).status, 403);
    const amount = { id: item, stock: '4', sale: '2', 'previous-stock': '6', 'previous-sale': '3' };
    const inv = await post(staff.cookie, amount, 1_000_000, team + '/inventario');
    assert.equal(inv.status, 303, await inv.clone().text());
    assert.deepEqual(
      Object.values(
        raw
          .prepare('SELECT stock_units,sale_units,price_cents FROM store_products WHERE id=?')
          .get(item),
      ),
      [4, 2, 451],
    );
    assert.equal(
      (await post(old.cookie, { action: 'role', email: staffEmail, role: 'cleaning' })).status,
      200,
    );
    assert.match(await (await get(merchant, staff.cookie)).text(), /Área de Limpieza/);
    assert.equal(
      (await post(staff.cookie, { ...amount, stock: '7' }, 1_000_000, team + '/inventario')).status,
      403,
    );
    assert.equal(
      (
        await post(old.cookie, {
          action: 'transfer',
          email: staffEmail,
          role: 'cleaning',
          confirm: '1',
        })
      ).status,
      200,
    );
    assert.equal((await get(merchant + '?vista=ajustes', old.cookie)).status, 200);
    assert.match(await (await get('/mis-tiendas', staff.cookie)).text(), /Aceptar el cargo/);
    assert.equal((await post(staff.cookie, { action: 'accept-transfer' })).status, 422);
    assert.equal(
      (await post(staff.cookie, { action: 'accept-transfer', confirm: '1' })).status,
      200,
    );
    assert.deepEqual(
      raw
        .prepare(
          "SELECT google_subject FROM store_memberships WHERE store_slug='noctiva' AND access_role='owner'",
        )
        .all()
        .map((row) => row.google_subject),
      [staffSubject],
    );
    assert.equal((await get(merchant + '?vista=ajustes', staff.cookie)).status, 404);
    assert.equal((await get(merchant + '?vista=ajustes', old.cookie)).status, 404);
    const newOwner = await login(request, staffSubject, staffEmail);
    assert.equal((await get(merchant + '?vista=ajustes', newOwner.cookie)).status, 200);
    const former = await login(request, oldSubject, owner);
    assert.match(await (await get(merchant, former.cookie)).text(), /Área de Limpieza/);
    assert.equal(
      (await post(newOwner.cookie, { action: 'remove', email: owner, confirm: '1' })).status,
      200,
    );
    assert.equal((await get(merchant, former.cookie)).status, 404);
    assert.notEqual((await login(request, oldSubject, owner)).callback.status, 303);
    assert.deepEqual(
      raw
        .prepare(
          "SELECT google_subject FROM store_memberships WHERE store_slug='noctiva' AND access_role='owner'",
        )
        .all()
        .map((row) => row.google_subject),
      [staffSubject],
    );
    const actions = raw
      .prepare('SELECT action FROM noctiva_team_audit')
      .all()
      .map((r) => r.action);
    for (const action of [
      'invitar',
      'aceptar invitación',
      'cambiar rol',
      'transferir',
      'accepted',
      'traspaso',
      'retirar',
    ])
      assert.ok(actions.includes(action), action);
    publicHtml = await (await get('/comprar/noctiva', customer.cookie)).text();
    assert.doesNotMatch(publicHtml, /employee@example\.com|owner@gmail\.com/);
  } finally {
    raw.close();
  }
});
