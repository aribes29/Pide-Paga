import { test } from 'node:test';
import assert from 'node:assert/strict';
import { origin } from './shop-fixture.mjs';
import {
  tableFixture,
  path,
  tablePoint,
  foreignPoint,
  pickupPoint,
} from './table-layout-fixture.mjs';

test('plano de mesas autorizado y aislado, revisión CAS, vínculo de QR sin modificar puntos', async () => {
  const { request, raw, cookie, now } = await tableFixture();
  try {
    const signed = { Cookie: cookie };
    const get = (target) => request(target, { headers: signed }, now);
    const post = (payload, headers = {}, target = path) =>
      request(
        target,
        {
          method: 'POST',
          headers: { ...signed, Origin: origin, 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(payload),
        },
        now,
      );
    assert.equal((await request(path + '/disponible', {}, now)).status, 401);
    assert.equal((await get(path + '/disponible')).status, 204);
    assert.equal((await get('/tiendas/sin-mesas/mesas/disponible')).status, 404);
    assert.equal((await get('/tiendas/otra-tienda/mesas/disponible')).status, 404);
    const page = await get(path);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('Cache-Control'), 'no-store');
    const html = await page.text();
    assert.match(html, /data-table-layout/);
    assert.match(html, /MESA1/);
    assert.doesNotMatch(html, /MESA2|RECOGIDA/);
    const table = {
      id: crypto.randomUUID(),
      number: 1,
      capacity: 4,
      x: 250,
      y: 150,
      pointId: tablePoint,
    };
    const update = { revision: 0, tables: [table] };
    assert.equal((await post(update, { Origin: 'https://otro.example' })).status, 403);
    assert.equal((await post(update, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    for (const bad of [
      { ...table, x: -1 },
      { ...table, capacity: 0 },
      { ...table, number: 10000 },
      { ...table, pointId: foreignPoint },
      { ...table, pointId: pickupPoint },
      { ...table, pointId: 42 },
      { ...table, extra: true },
    ]) {
      assert.equal((await post({ revision: 0, tables: [bad] })).status, 422);
    }
    assert.equal(
      (
        await post({
          revision: 0,
          tables: [table, { ...table, id: crypto.randomUUID(), number: 2 }],
        })
      ).status,
      422,
    );
    assert.equal(
      (
        await post({
          revision: 0,
          tables: [table, { ...table, id: crypto.randomUUID(), pointId: null }],
        })
      ).status,
      422,
    );
    assert.equal((await post({ revision: 0, tables: Array(101).fill(table) })).status, 422);
    assert.equal(raw.prepare('SELECT count(*) n FROM store_table_layouts').get().n, 0);
    const a = await post(update);
    assert.equal(a.status, 200);
    assert.deepEqual(await a.json(), { revision: 1 });
    assert.equal((await post(update)).status, 409);
    const before = raw.prepare('SELECT * FROM delivery_points ORDER BY id').all();
    const results = await Promise.all([
      post({ revision: 1, tables: [{ ...table, x: 500 }] }),
      post({ revision: 1, tables: [{ ...table, x: 600 }] }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await post({ revision: 2, tables: [] })).status, 200);
    assert.deepEqual(raw.prepare('SELECT * FROM delivery_points ORDER BY id').all(), before);
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    raw.prepare('UPDATE delivery_points SET active=0 WHERE id=?').run(tablePoint);
    assert.equal((await post({ revision: 3, tables: [table] })).status, 422);
    assert.equal((await post({ revision: 3, tables: [{ ...table, pointId: null }] })).status, 200);
    raw.exec("UPDATE store_memberships SET access_role='staff' WHERE store_slug='prueba-mesas'");
    assert.equal((await get(path)).status, 403);
    assert.equal((await post({ revision: 4, tables: [] })).status, 403);
    assert.equal(raw.prepare('SELECT revision FROM store_table_layouts').get().revision, 4);
  } finally {
    raw.close();
  }
});

test('QR vinculado conserva su propio identificador y el pedido muestra el código de mesa, no el número del plano', async () => {
  const { request, raw, cookie, now } = await tableFixture();
  try {
    const productId = crypto.randomUUID();
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'prueba-mesas','Agua de prueba','Bebida',250,?,5,5,1)",
      )
      .run(productId, now);
    const merchant = { Cookie: cookie, Origin: origin };
    const save = await request(
      path,
      {
        method: 'POST',
        headers: { ...merchant, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision: 0,
          tables: [
            { id: crypto.randomUUID(), number: 99, capacity: 4, x: 10, y: 15, pointId: tablePoint },
          ],
        }),
      },
      now,
    );
    assert.equal(save.status, 200);
    const poster = await request(
      '/tiendas/prueba-mesas/puntos/' + tablePoint + '/cartel',
      { headers: merchant },
      now,
    );
    assert.match(await poster.text(), /Mesa MESA1/);
    const landing = '/comprar/prueba-mesas?punto=' + tablePoint;
    const entry = await request(landing, {}, now);
    const first = await request(entry.headers.get('Location'), {}, now);
    const signed = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(first.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
      now,
      async () => ({ subject: 'table-buyer', email: 'table-buyer@example.com' }),
    );
    assert.equal(signed.headers.get('Location'), landing);
    const customer = { Cookie: signed.headers.getSetCookie().at(-1).split(';')[0], Origin: origin };
    const add = await request(
      '/comprar/prueba-mesas/productos/' + productId + '/anadir?punto=' + tablePoint,
      { method: 'POST', headers: customer, body: new URLSearchParams({ quantity: '1' }) },
      now,
    );
    assert.equal(add.status, 303);
    const orderId = crypto.randomUUID();
    const order = await request(
      '/comprar/prueba-mesas/realizar-pedido?punto=' + tablePoint,
      {
        method: 'POST',
        headers: customer,
        body: new URLSearchParams({ pedido: orderId, total: '250' }),
      },
      now,
    );
    assert.equal(order.status, 303);
    const snapshot = raw
      .prepare('SELECT delivery_point_id,delivery_point_code FROM customer_orders WHERE id=?')
      .get(orderId);
    assert.equal(snapshot.delivery_point_id, tablePoint);
    assert.equal(snapshot.delivery_point_code, 'MESA1');
    const orderPage = await request(
      '/tiendas/prueba-mesas/pedidos/' + orderId,
      { headers: merchant },
      now,
    );
    assert.match(await orderPage.text(), /Mesa MESA1/);
  } finally {
    raw.close();
  }
});
