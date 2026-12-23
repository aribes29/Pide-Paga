import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

async function login(request, subject, email, customer = false) {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  assert.equal(start.status, 303);
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const result = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  assert.equal(result.status, 303);
  return result.headers.getSetCookie().at(-1).split(';')[0];
}
function post(request, Cookie, path, fields, { multipart = false } = {}) {
  const body = multipart ? new FormData() : new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return request(path, { method: 'POST', headers: { Cookie, Origin: origin }, body });
}
const merchant = '/tiendas/noctiva',
  client = '/comprar/noctiva';

test('los formularios guardan comillas y caracteres reales literalmente: tienda, producto y extra', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const cookie = await login(request, 'merchant-forms', owner);
    const store = "Café d'Anna & Fills";
    const name = "Yocool d'Anna";
    const description = 'Receta "Especial"; sin cacao';
    const ingredients = "Leche de l'Empordà & cultivos";
    const extra = "Miel d'acacia";
    assert.equal((await post(request, cookie, '/mis-tiendas/nueva', { name: store })).status, 303);
    assert.equal(
      raw.prepare('SELECT name FROM stores WHERE slug=?').get('cafe-d-anna-fills').name,
      store,
    );
    assert.equal(
      (
        await post(
          request,
          cookie,
          merchant + '/productos/nuevo',
          {
            name,
            category: 'Fermentos lácticos',
            description,
            ingredients,
            price: '4,50',
            quantity: '400',
            unit: 'g',
            stockUnits: '4',
            saleUnits: '4',
          },
          { multipart: true },
        )
      ).status,
      303,
    );
    assert.deepEqual(
      {
        ...raw
          .prepare(
            'SELECT name,description,ingredients,price_cents FROM store_products WHERE store_slug=?',
          )
          .get('noctiva'),
      },
      { name, description, ingredients, price_cents: 450 },
    );
    assert.equal(
      (
        await post(
          request,
          cookie,
          merchant + '/extras/nuevo',
          { name: extra, label: "D'acacia", price: '0,20', active: '1' },
          { multipart: true },
        )
      ).status,
      303,
    );
    assert.deepEqual(
      {
        ...raw
          .prepare('SELECT name,label,price_cents FROM store_extras WHERE store_slug=?')
          .get('noctiva'),
      },
      { name: extra, label: "D'acacia", price_cents: 20 },
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, 2);
  } finally {
    raw.close();
  }
});

test('puntos, ajuste de tienda y pedido guardan direcciones con apóstrofos sin modificar otras filas', async () => {
  const { request, raw } = setup();
  try {
    const shop = await login(request, 'merchant-addresses', owner);
    const buyer = await login(request, 'buyer-addresses', 'buyer@gmail.com', true);
    const address = "Carrer de l'Argentera, 7; porta B";
    const point = "Mercat d'Anna";
    assert.equal(
      (
        await post(request, shop, merchant + '/puntos', {
          kind: 'pickup',
          code: 'POINT-01',
          name: point,
          address,
        })
      ).status,
      303,
    );
    assert.deepEqual(
      { ...raw.prepare('SELECT name,address FROM delivery_points WHERE code=?').get('POINT-01') },
      { name: point, address },
    );
    assert.equal(
      (
        await post(request, shop, merchant + '/ajustes', {
          ...Object.fromEntries(
            ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [
              'hours_' + day + '_mode',
              'closed',
            ]),
          ),
          address,
          latitude: '41,1498',
          longitude: '1,1055',
          home_delivery: '1',
          radius_km: '3',
        })
      ).status,
      303,
    );
    assert.equal(
      raw.prepare('SELECT address FROM store_operating_settings WHERE store_slug=?').get('noctiva')
        .address,
      address,
    );
    const id = crypto.randomUUID();
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva','Original','Ficha',450,1,3,3)",
      )
      .run(id);
    assert.equal(
      (await post(request, buyer, client + '/productos/' + id + '/anadir', { quantity: '1' }))
        .status,
      303,
    );
    const pedido = crypto.randomUUID(),
      destination = "Passatge d'Enric, 4; 2n";
    assert.equal(
      (
        await post(request, buyer, client + '/realizar-pedido', {
          pedido,
          total: '450',
          punto: 'domicilio',
          direccion: destination,
        })
      ).status,
      303,
    );
    assert.deepEqual(
      {
        ...raw
          .prepare('SELECT home_delivery_address,total_cents FROM customer_orders WHERE id=?')
          .get(pedido),
      },
      { home_delivery_address: destination, total_cents: 450 },
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(id).sale_units,
      2,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM delivery_points').get().n, 1);
    assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    raw.close();
  }
});
