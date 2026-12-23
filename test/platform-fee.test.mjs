import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOrderFee, formatOrderFee } from '../src/application/platform-fee.ts';
import { origin, owner, setup } from './shop-fixture.mjs';

test('la tarifa se convierte a céntimos exactos y rechaza formatos inválidos', () => {
  for (const [text, expected] of [
    ['0,10', 10],
    ['0.2', 20],
    [' 0 ', 0],
    ['123,45', 12345],
    ['999999,99', 99999999],
  ])
    assert.equal(parseOrderFee(text), expected);
  for (const value of ['', '-0,10', '1,234', '1e2', '1000000,00', '0.10 €', '1,2.3'])
    assert.equal(parseOrderFee(value), null);
  assert.equal(formatOrderFee(null), '');
  assert.equal(formatOrderFee(20), '0,20');
});

test('solo administración guarda o cambia la tarifa sin tocar pedidos ni precios', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  const path = '/mis-tiendas/pide-paga';
  async function login(subject, email) {
    const start = await request('/auth/google');
    const state = new URL(start.headers.get('Location')).searchParams.get('state');
    const res = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
      1_000_000,
      async () => ({ subject, email }),
    );
    assert.equal(res.status, 303);
    return { Cookie: res.headers.getSetCookie().at(-1).split(';')[0] };
  }
  const admin = await login('fee-admin', owner);
  const post = (body, headers = admin, from = origin) =>
    request(path, {
      method: 'POST',
      headers: { ...headers, Origin: from, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    });
  const fee = () =>
    raw.prepare('SELECT per_order_fee_cents AS n FROM platform_settings WHERE id=1').get()?.n;
  const initial = await (await request(path, { headers: admin })).text();
  assert.match(initial, /id="order-fee"[^>]+value=""/);
  assert.equal(fee(), undefined);
  assert.equal(
    (await post({ action: 'set-order-fee', fee: '0,10' }, admin, 'https://otro.example')).status,
    403,
  );
  raw
    .prepare(
      "INSERT INTO store_memberships(store_slug,google_subject,access_role) VALUES ('noctiva','other-owner','staff')",
    )
    .run();
  const merchant = await login('other-owner', 'other@gmail.com');
  assert.equal((await post({ action: 'set-order-fee', fee: '0,10' }, merchant)).status, 403);
  assert.equal((await request(path, { headers: merchant })).status, 403);
  for (const invalid of [
    { action: 'set-order-fee', fee: '-0,01' },
    [
      ['action', 'set-order-fee'],
      ['fee', '0,10'],
      ['fee', '0,20'],
    ],
  ]) {
    const result = await post(invalid);
    assert.equal(result.status, 422);
    assert.match(await result.text(), /aria-invalid="true"/);
    assert.equal(fee(), undefined);
  }
  const first = await post({ action: 'set-order-fee', fee: '0,10' });
  assert.equal(first.status, 303);
  assert.equal(fee(), 10);
  const updated = await post({ action: 'set-order-fee', fee: '0.20' });
  assert.equal(updated.status, 303);
  assert.equal(fee(), 20);
  assert.equal(updated.headers.get('Location'), path + '?tarifa=guardada');
  const persisted = await (
    await request(updated.headers.get('Location'), { headers: admin })
  ).text();
  assert.match(persisted, /value="0,20"/);
  assert.match(persisted, /role="status">Tarifa actualizada/);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM customer_orders').get().n, 0);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM store_products').get().n, 0);
});
