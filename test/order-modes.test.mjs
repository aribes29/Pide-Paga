import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

const login = async (request, subject, merchant = false) => {
  const started = await request('/auth/google' + (merchant ? '' : '?modo=cliente'));
  const state = new URL(started.headers.get('Location')).searchParams.get('state');
  const result = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: started.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email: subject === 'owner' ? owner : subject + '@gmail.com' }),
  );
  return { Cookie: result.headers.getSetCookie().at(-1).split(';')[0] };
};
const beer = '11111111-1111-4111-8111-111111111111',
  meal = '22222222-2222-4222-8222-222222222222';
test('catalog, mixed ordering, owner settings, cross-shop isolation and stale cart guards', async () => {
  const { request, raw } = setup();
  try {
    raw.exec("INSERT INTO stores(slug,name) VALUES ('other','Other')");
    const insert = raw.prepare(
      "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible,digital_orderable,catalog_category) VALUES (?, 'noctiva',?, 'Descripción',350,1,?,?,1,1,?)",
    );
    insert.run(beer, 'Bebida', 5, 5, 'Bebidas');
    insert.run(meal, 'Plato', 0, 0, 'Platos');
    const customer = await login(request, 'client'),
      merchant = await login(request, 'owner', true);
    const get = (path, headers = customer) => request(path, { headers });
    const post = (path, values, headers = customer, from = origin) =>
      request(path, {
        method: 'POST',
        headers: { ...headers, Origin: from },
        body: new URLSearchParams(values),
      });
    const base = '/comprar/noctiva',
      settings = '/tiendas/noctiva/modalidad-pedidos';
    assert.equal((await get(settings, merchant)).status, 200);
    assert.equal(
      (
        await post(
          '/tiendas/other/modalidad-pedidos',
          { action: 'mode', mode: 'catalog' },
          merchant,
        )
      ).status,
      404,
    );
    assert.equal(
      (await post(settings, { action: 'mode', mode: 'catalog' }, merchant, 'https://mal.example'))
        .status,
      403,
    );
    assert.equal((await post(settings, { action: 'mode', mode: 'bad' }, merchant)).status, 422);
    assert.equal(
      (await post(base + '/productos/' + beer + '/anadir', { quantity: '1' })).status,
      303,
    );
    assert.equal((await post(settings, { action: 'mode', mode: 'catalog' }, merchant)).status, 303);
    const catalog = await (await get(base)).text();
    assert.match(catalog, /Carta disponible para consulta/);
    assert.match(catalog, /Bebida/);
    assert.match(catalog, /Plato/);
    assert.doesNotMatch(catalog, /data-live-buy|data-open-cart|data-live-sold/);
    const details = await (await get(base + '/productos/' + meal)).text();
    assert.doesNotMatch(details, /Agotado|data-detail-form/);
    assert.match(details, /Carta disponible para consulta/);
    assert.equal(
      (await post(base + '/productos/' + beer + '/anadir', { quantity: '1' })).status,
      409,
    );
    assert.equal(
      (await post(base + '/realizar-pedido', { pedido: crypto.randomUUID(), total: '350' })).status,
      409,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    assert.equal((await post(settings, { action: 'mode', mode: 'partial' }, merchant)).status, 303);
    assert.equal(
      (await post(settings, { action: 'category', category: 'Platos', digital: '0' }, merchant))
        .status,
      303,
    );
    const mixed = await (await get(base)).text();
    assert.match(mixed, /Pedir al camarero/);
    assert.match(mixed, /data-live-buy/);
    assert.match(mixed, new RegExp('data-order-mode-enabled="0" data-live-product="' + meal + '"'));
    assert.doesNotMatch(
      await (await get(base + '/productos/' + meal)).text(),
      /Agotado|data-detail-form/,
    );
    assert.equal(
      (await post(base + '/productos/' + meal + '/anadir', { quantity: '1' })).status,
      409,
    );
    assert.equal(
      (await post(settings, { action: 'product', product: beer, digital: '0' }, merchant)).status,
      303,
    );
    assert.equal(
      (await post(base + '/realizar-pedido', { pedido: crypto.randomUUID(), total: '350' })).status,
      409,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    assert.equal((await post(settings, { action: 'mode', mode: 'full' }, merchant)).status, 303);
    const full = await (await get(base)).text();
    assert.match(full, /data-live-buy/);
    assert.match(full, /Agotado/);
    const confirmed = crypto.randomUUID();
    assert.equal(
      (await post(base + '/realizar-pedido', { pedido: confirmed, total: '350' })).status,
      303,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 1);
    assert.equal((await post(settings, { action: 'mode', mode: 'catalog' }, merchant)).status, 303);
    assert.equal(
      (await post(base + '/realizar-pedido', { pedido: confirmed, total: '350' })).status,
      303,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 1);
    assert.equal(
      raw.prepare('SELECT stock_units FROM store_products WHERE id=?').get(beer).stock_units,
      4,
    );
  } finally {
    raw.close();
  }
});
