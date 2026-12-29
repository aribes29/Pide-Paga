import { test } from 'node:test';
import assert from 'node:assert/strict';
import { origin } from './shop-fixture.mjs';
import { tableFixture, tablePoint, pickupPoint, foreignPoint } from './table-layout-fixture.mjs';

test('La pausa QR conserva carta, mesas, pedidos anteriores y otras modalidades; protege API y confirmación atómica', async () => {
  const { request, raw, cookie, now, env } = await tableFixture();
  try {
    const slug = 'prueba-mesas',
      base = '/comprar/' + slug;
    const settings = '/tiendas/' + slug + '/modalidad-pedidos';
    const product = crypto.randomUUID(),
      qr = '?punto=' + tablePoint;
    const detail = base + '/productos/' + product;
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'prueba-mesas','Agua de prueba','Bebida',250,?,5,5,1)",
      )
      .run(product, now);
    raw.prepare('UPDATE delivery_points SET code=? WHERE id=?').run('MESA7', tablePoint);
    const merchant = { Cookie: cookie, Origin: origin };
    const get = (path, headers) => request(path, { headers }, now);
    const post = (path, fields, headers) =>
      request(
        path,
        {
          method: 'POST',
          headers: { Origin: origin, ...headers },
          body: new URLSearchParams(fields),
        },
        now,
      );
    const entry = await get(base + qr, {});
    const first = await get(entry.headers.get('Location'), {});
    const signed = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(first.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
      now,
      async () => ({ subject: 'paused-table-buyer', email: 'buyer@example.com' }),
    );
    const customer = { Cookie: signed.headers.getSetCookie().at(-1).split(';')[0] };
    const add = (query = qr) => post(detail + '/anadir' + query, { quantity: '1' }, customer);
    const order = (id, query = qr) =>
      post(base + '/realizar-pedido' + query, { pedido: id, total: '250' }, customer);
    const pause = (digital, headers = merchant, path = settings) =>
      post(path, { action: 'table-orders', digital }, headers);
    const old = crypto.randomUUID();
    assert.match(await (await get(settings, merchant)).text(), /Pedidos mediante QR de mesa/);
    assert.equal((await pause('0', { ...merchant, Origin: 'https://otro.example' })).status, 403);
    assert.equal((await pause('2')).status, 422);
    assert.equal(
      (await pause('0', merchant, '/tiendas/otra-tienda/modalidad-pedidos')).status,
      404,
    );
    assert.equal((await add()).status, 303);
    assert.equal((await order(old)).status, 303);
    assert.equal((await add()).status, 303);
    assert.equal((await pause('0')).status, 303);
    const html = await (await get(base + qr, customer)).text();
    assert.match(html, /Agua de prueba/);
    assert.match(html, /2,50/);
    assert.match(html, /Pedidos por QR temporalmente no disponibles/);
    assert.doesNotMatch(html, /data-live-buy|data-open-cart|data-live-sold/);
    const details = await (await get(detail + qr, customer)).text();
    assert.match(details, /Pedidos por QR temporalmente no disponibles/);
    assert.match(details, new RegExp('punto=' + tablePoint));
    assert.doesNotMatch(details, /data-detail-form/);
    const avail = await get(base + '/disponibilidad' + qr + '&id=' + product, customer);
    assert.equal(avail.headers.get('X-Order-Mode'), 'catalog');
    assert.equal(avail.headers.get('X-Digital-Products'), '');
    assert.equal((await get(base + '/disponibilidad?punto=' + foreignPoint, customer)).status, 404);
    assert.equal((await add()).status, 409);
    assert.equal((await order(crypto.randomUUID())).status, 409);
    assert.equal((await order(old)).status, 303);
    const reopened = await get(base + '?pedido=' + old, customer);
    assert.equal(reopened.status, 303);
    assert.equal(
      new URL(reopened.headers.get('Location'), origin).searchParams.get('punto'),
      tablePoint,
    );

    const merchantOrder = await get('/tiendas/' + slug + '/pedidos/' + old, merchant);
    assert.match(await merchantOrder.text(), /Mesa MESA7/);
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 1);
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(product).sale_units,
      4,
    );
    const pickup = await get(base + '?punto=' + pickupPoint, customer);
    assert.match(await pickup.text(), /data-live-buy/);
    assert.equal(
      (
        await get(base + '/disponibilidad?punto=' + pickupPoint + '&id=' + product, customer)
      ).headers.get('X-Order-Mode'),
      'full',
    );
    assert.equal((await pause('1')).status, 303);
    // Pause just before the atomic INSERT; the stale route must not create an order.
    const prepare = env.DB.prepare;
    let raced = false;
    env.DB.prepare = function (sql) {
      if (!raced && sql.includes('INSERT INTO customer_orders')) {
        raced = true;
        raw.prepare('UPDATE stores SET table_orders_enabled=0 WHERE slug=?').run(slug);
      }
      return prepare.call(this, sql);
    };
    assert.equal((await order(crypto.randomUUID())).status, 409);
    assert.ok(raced);
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 1);
    env.DB.prepare = prepare;
    assert.equal((await pause('1')).status, 303);
    assert.match(await (await get(base + qr, customer)).text(), /data-live-buy/);
    assert.equal((await order(crypto.randomUUID())).status, 303);
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 2);
    assert.equal(
      raw.prepare('SELECT code FROM delivery_points WHERE id=?').get(tablePoint).code,
      'MESA7',
    );
    assert.equal(
      raw.prepare('SELECT order_mode FROM stores WHERE slug=?').get(slug).order_mode,
      'full',
    );
    assert.equal(
      raw.prepare("SELECT table_orders_enabled FROM stores WHERE slug='otra-tienda'").get()
        .table_orders_enabled,
      1,
    );
  } finally {
    raw.close();
  }
});
