import { test } from 'node:test';
import assert from 'node:assert/strict';
import { origin } from './shop-fixture.mjs';
import { tableFixture, tablePoint, pickupPoint, tableSlug } from './table-layout-fixture.mjs';

test('Para llevar: configuración propia, directa o QR, reserva, pausa, carrera y repetición sin duplicar pedido', async () => {
  const { request, raw, cookie, now: started, env } = await tableFixture();
  let now = started;
  try {
    const base = '/comprar/' + tableSlug,
      settings = '/tiendas/' + tableSlug + '/modalidad-pedidos';
    const counter = crypto.randomUUID(),
      foreign = crypto.randomUUID(),
      next = crypto.randomUUID(),
      product = crypto.randomUUID();
    raw
      .prepare(
        "INSERT INTO delivery_points(id,store_slug,kind,code,name) VALUES (?,?,'pickup',?,?)",
      )
      .run(counter, tableSlug, 'MOSTRADOR', 'Mostrador propio');
    raw
      .prepare("INSERT INTO delivery_points(id,store_slug,kind,code) VALUES (?,?,'pickup',?)")
      .run(next, tableSlug, 'MOSTRADOR2');
    raw
      .prepare(
        "INSERT INTO delivery_points(id,store_slug,kind,code) VALUES (?,'otra-tienda','pickup','AJENO')",
      )
      .run(foreign);
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,?,'Agua de prueba','Bebida',250,?,15,15,1)",
      )
      .run(product, tableSlug, now);
    const merchant = { Cookie: cookie },
      get = (path, headers) => request(path, { headers }, now);
    const post = (path, fields, headers) =>
      request(
        path,
        {
          method: 'POST',
          headers: { Origin: origin, ...headers },
          body: new URLSearchParams(fields),
        },
        (now += 8000),
      );
    const configure = (digital, point, headers = merchant) =>
      post(settings, { action: 'takeaway', digital, counter: point ?? '' }, headers);
    assert.deepEqual(
      {
        ...raw
          .prepare('SELECT takeaway_enabled,takeaway_point_id FROM stores WHERE slug=?')
          .get(tableSlug),
      },
      { takeaway_enabled: 0, takeaway_point_id: null },
    );
    assert.match(
      await (await get('/tiendas/' + tableSlug + '?vista=ajustes', merchant)).text(),
      /Servicio en mesa[\s\S]*Para llevar/,
    );
    assert.equal((await configure('1', null)).status, 422);
    assert.equal((await configure('1', foreign)).status, 422);
    assert.equal((await configure('1', tablePoint)).status, 422);
    assert.equal(
      (await configure('1', counter, { ...merchant, Origin: 'https://otro.example' })).status,
      403,
    );
    assert.equal((await configure('1', counter)).status, 303);
    assert.equal(raw.prepare('SELECT count(*) n FROM delivery_points').get().n, 6);
    raw
      .prepare('UPDATE store_operating_settings SET pickup_enabled=0 WHERE store_slug=?')
      .run(tableSlug);
    const login = await request('/auth/google?modo=cliente', {}, now);
    const signed = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(login.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: login.headers.getSetCookie()[0].split(';')[0] } },
      now,
      async () => ({ subject: 'takeaway-test', email: 'takeaway@example.com' }),
    );
    const customer = { Cookie: signed.headers.getSetCookie().at(-1).split(';')[0] };
    const add = (point = '') =>
      post(base + '/productos/' + product + '/anadir' + point, { quantity: '1' }, customer);
    const order = (fields, query = '') =>
      post(
        base + '/realizar-pedido' + query,
        { pedido: crypto.randomUUID(), total: '250', ...fields },
        customer,
      );
    const direct = (id, point = counter) =>
      order({ pedido: id, punto: 'para-llevar', takeaway_point: point });
    const count = () => raw.prepare('SELECT count(*) n FROM customer_orders').get().n;
    await add();
    const cart = await (await get(base + '?ver=pedido', customer)).text();
    assert.match(cart, /value="para-llevar"/);
    assert.match(cart, new RegExp('name="takeaway_point" value="' + counter + '"'));
    assert.doesNotMatch(cart, new RegExp('value="' + pickupPoint + '"'));
    assert.equal((await order({ punto: pickupPoint })).status, 409);
    assert.equal((await direct(crypto.randomUUID(), foreign)).status, 409);
    assert.equal(count(), 0);
    const first = crypto.randomUUID();
    assert.equal((await direct(first)).status, 303);
    assert.deepEqual(
      {
        ...raw
          .prepare(
            'SELECT delivery_point_id,delivery_point_kind,delivery_point_code,total_cents FROM customer_orders WHERE id=?',
          )
          .get(first),
      },
      {
        delivery_point_id: counter,
        delivery_point_kind: 'pickup',
        delivery_point_code: 'MOSTRADOR',
        total_cents: 250,
      },
    );
    assert.equal((await direct(first)).status, 303);
    assert.equal(count(), 1);
    assert.match(
      await (await get('/tiendas/' + tableSlug + '/pedidos/' + first, merchant)).text(),
      /Mostrador propio/,
    );
    const qr = '?punto=' + counter;
    assert.equal((await add(qr)).status, 303);
    assert.match(
      await (await get(base + qr + '&ver=pedido', customer)).text(),
      /value="para-llevar" selected/,
    );
    assert.equal((await order({ punto: 'para-llevar', takeaway_point: counter }, qr)).status, 303);
    assert.equal(count(), 2);
    assert.equal((await add('?punto=' + pickupPoint)).status, 303);
    // The historical non-counter QR remains valid even when ordinary direct pickup is off.
    assert.equal((await order({}, '?punto=' + pickupPoint)).status, 303);
    assert.equal(count(), 3);
    assert.equal((await add()).status, 303);
    assert.equal((await configure('0', null)).status, 303);
    assert.equal(
      raw.prepare('SELECT takeaway_point_id FROM stores WHERE slug=?').get(tableSlug)
        .takeaway_point_id,
      counter,
    );
    assert.doesNotMatch(
      await (await get(base + '?ver=pedido', customer)).text(),
      /value="para-llevar"/,
    );
    assert.match(
      await (await get(base + qr, customer)).text(),
      /Los pedidos en este punto están desactivados/,
    );
    assert.equal((await order({ punto: counter })).status, 409);
    assert.equal((await direct(crypto.randomUUID())).status, 409);
    assert.equal((await order({}, qr)).status, 409);
    assert.equal((await direct(first)).status, 303);
    assert.equal(count(), 3);
    assert.equal((await configure('1', counter)).status, 303);
    const beforeRace = env.DB.prepare;
    let raced = false;
    env.DB.prepare = function (sql) {
      if (!raced && sql.includes('INSERT INTO customer_orders')) {
        raced = true;
        raw.prepare('UPDATE stores SET takeaway_point_id=? WHERE slug=?').run(next, tableSlug);
      }
      return beforeRace.call(this, sql);
    };
    assert.equal((await direct(crypto.randomUUID())).status, 409);
    env.DB.prepare = beforeRace;
    assert.equal(raced, true);
    assert.equal(count(), 3);
    assert.equal((await direct(crypto.randomUUID())).status, 409);
    const last = crypto.randomUUID();
    assert.equal((await direct(last, next)).status, 303);
    assert.equal(
      raw.prepare('SELECT delivery_point_id FROM customer_orders WHERE id=?').get(last)
        .delivery_point_id,
      next,
    );
    assert.equal(count(), 4);
    raw.prepare('UPDATE delivery_points SET active=0 WHERE id=?').run(next);
    await add();
    assert.equal((await direct(crypto.randomUUID(), next)).status, 409);
    assert.equal((await order({}, '?punto=' + next)).status, 404);
    assert.equal((await order({ pedido: last }, '?punto=' + next)).status, 303);
    assert.equal(count(), 4);
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(product).sale_units,
      11,
    );
    assert.deepEqual(
      {
        ...raw
          .prepare("SELECT takeaway_enabled,takeaway_point_id FROM stores WHERE slug='otra-tienda'")
          .get(),
      },
      { takeaway_enabled: 0, takeaway_point_id: null },
    );
  } finally {
    raw.close();
  }
});
