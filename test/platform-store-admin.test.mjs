import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

const centre = '/mis-tiendas/pide-paga';
const adminEmail = 'platform-admin@example.com';
test('la administración archiva y recupera una tienda con todos sus datos', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = adminEmail;
  const shop = 'tienda-prueba-administracion',
    name = 'Tienda prueba administración';
  async function login(subject, email, customer = false) {
    const first = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
    const flow = first.headers.getSetCookie().at(0).split(';')[0];
    const state = new URL(first.headers.get('Location')).searchParams.get('state');
    const signed = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: flow } },
      1_000_000,
      async () => ({ subject, email }),
    );
    return signed.headers.getSetCookie().at(-1).split(';')[0];
  }
  const insertShop = (slug, title) =>
    raw
      .prepare('INSERT INTO store_creations (slug,name,google_subject) VALUES (?,?,?)')
      .run(slug, title, 'owner-test');
  const exists = (slug) => !!raw.prepare('SELECT 1 FROM stores WHERE slug=?').get(slug);
  const post = (cookie, slug, value, overrides = {}, now = 1_000_000) =>
    request(
      centre,
      {
        method: 'POST',
        headers: { Cookie: cookie, Origin: origin, ...overrides },
        body: new URLSearchParams({ action: 'delete', store: slug, confirmation: value }),
      },
      now,
    );
  const restored = (cookie, slug = shop, time = '1000000', overrides = {}) =>
    request(centre, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: origin, ...overrides },
      body: new URLSearchParams({ action: 'restore-store', store: slug, archived_at: time }),
    });
  const read = (path, Cookie) => request(path, { headers: Cookie ? { Cookie } : {} });
  const publicPoint = 'a1345678-1111-2222-3333-987654321abc';
  try {
    insertShop(shop, name);
    insertShop('pide-paga', 'Pide-Paga');
    insertShop('tienda-control', 'Tienda control');
    raw
      .prepare(
        "INSERT INTO store_products (id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES ('purge-test',?,'Producto de prueba','Prueba',600,1,1,1,1)",
      )
      .run(shop);
    raw
      .prepare(
        "INSERT INTO customer_orders (id,store_slug,customer_subject,created_at,total_cents) VALUES ('purge-order',?,'test-customer',1,600)",
      )
      .run(shop);
    raw
      .prepare(
        "INSERT INTO customer_order_lines (order_id,product_id,name,unit_cents,units,variant) VALUES ('purge-order','purge-test','Producto de prueba',600,1,'')",
      )
      .run();
    raw
      .prepare(
        "INSERT INTO store_extras (store_slug,id,name,label,price_cents) VALUES (?,'_test','Extra','Extra',100)",
      )
      .run(shop);
    raw
      .prepare(
        "INSERT INTO store_menu_imports(id,attempt,slug,creator,template,color,review_json) VALUES('test-import','first',?,'owner-test','general','#123456','{}')",
      )
      .run(shop);
    raw
      .prepare(
        "INSERT INTO delivery_points(id,store_slug,kind,code,name) VALUES (?,?,'pickup','CENTRO','Punto de prueba')",
      )
      .run(publicPoint, shop);
    const administrator = await login('platform-test', adminEmail);
    const merchant = await login('owner-test', owner);
    const client = await login('customer-test', 'cliente@example.com', true);
    const adminHeaders = { Cookie: administrator };
    assert.match(await (await read('/comprar', client)).text(), new RegExp('/comprar/' + shop));
    assert.equal((await read('/comprar/' + shop + '?punto=' + publicPoint)).status, 303);
    assert.equal(
      raw
        .prepare("SELECT COUNT(*) AS n FROM store_memberships WHERE google_subject='platform-test'")
        .get().n,
      0,
    );
    const adminPage = await request(centre + '?tienda=' + shop, { headers: adminHeaders });
    assert.equal(adminPage.status, 200);
    const page = await adminPage.text();
    assert.match(page, new RegExp('/tiendas/' + shop));
    assert.doesNotMatch(page, /borrar=pide-paga/);
    const overview = await request('/tiendas/' + shop, { headers: adminHeaders });
    assert.equal(overview.status, 200);
    const contents = await overview.text();
    assert.match(contents, /Solo consulta/);
    assert.match(contents, /Producto de prueba/);
    assert.equal(
      (await request('/tiendas/' + shop + '?vista=ajustes', { headers: adminHeaders })).status,
      200,
    );
    assert.equal(
      (await request('/tiendas/' + shop + '/productos/nuevo', { headers: adminHeaders })).status,
      404,
    );
    assert.equal((await request(centre, { headers: { Cookie: merchant } })).status, 403);
    const confirmation = await request(centre + '?borrar=' + shop, { headers: adminHeaders });
    assert.equal(confirmation.status, 200);
    assert.match(await confirmation.text(), /Puedes recuperarla/);
    assert.ok(exists(shop));
    assert.equal((await post(administrator, 'pide-paga', 'Pide-Paga')).status, 403);
    assert.equal(
      (await request(centre + '?borrar=pide-paga', { headers: adminHeaders })).status,
      403,
    );
    assert.equal((await post(merchant, shop, name)).status, 403);
    assert.equal(
      (await post(administrator, shop, name, { Origin: 'https://otro.example' })).status,
      403,
    );
    assert.equal((await post(administrator, shop, 'Otro nombre')).status, 422);
    assert.equal((await post(administrator, shop, name, {}, 9_999_999)).status, 401);
    assert.ok(exists(shop));
    const done = await post(administrator, shop, name);
    assert.equal(done.status, 303, await done.text());
    assert.match(done.headers.get('Location'), /papelera=1.*guardado=archivada/);
    assert.equal(exists(shop), true);
    assert.equal((await request('/tiendas/' + shop, { headers: adminHeaders })).status, 404);
    assert.equal((await post(administrator, shop, name)).status, 404);
    assert.ok(exists('tienda-control') && exists('pide-paga') && exists('noctiva'));
    for (const table of [
      'store_products',
      'store_extras',
      'customer_orders',
      'delivery_points',
      'store_memberships',
    ]) {
      assert.equal(
        raw.prepare('SELECT count(*) AS n FROM ' + table + ' WHERE store_slug=?').get(shop).n,
        1,
      );
    }
    assert.ok(raw.prepare("SELECT 1 FROM customer_order_lines WHERE order_id='purge-order'").get());
    assert.ok(raw.prepare('SELECT 1 FROM store_menu_imports WHERE slug=?').get(shop));
    assert.equal((await read('/tiendas/' + shop, merchant)).status, 404);
    assert.equal((await read('/comprar/' + shop, client)).status, 404);
    assert.equal((await read('/comprar/' + shop + '?punto=' + publicPoint)).status, 404);
    assert.equal((await read('/comprar/' + shop + '/disponibilidad', client)).status, 404);
    assert.doesNotMatch(
      await (await read('/comprar', client)).text(),
      new RegExp('/comprar/' + shop),
    );
    assert.match(
      await (await read(centre + '?papelera=1', administrator)).text(),
      /Papelera de tiendas/,
    );
    assert.equal((await restored(merchant)).status, 403);
    assert.equal((await restored(administrator, 'pide-paga')).status, 403);
    assert.equal(
      (await restored(administrator, shop, '1000000', { Origin: 'https://otro.example' })).status,
      403,
    );
    assert.equal((await restored(administrator, shop, '123')).status, 409);
    assert.equal((await restored(administrator)).status, 303);
    assert.equal((await restored(administrator)).status, 409);
    assert.match(await (await read('/comprar', client)).text(), new RegExp('/comprar/' + shop));
    assert.equal((await read('/comprar/' + shop + '?punto=' + publicPoint)).status, 303);
    assert.equal((await read('/tiendas/' + shop, merchant)).status, 200);
    assert.deepEqual(
      raw
        .prepare('SELECT action FROM platform_audit WHERE target=? ORDER BY id')
        .all(shop)
        .map((row) => row.action),
      ['Tienda enviada a la papelera', 'Tienda recuperada'],
    );
    assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
    raw.prepare("UPDATE store_creators SET enabled=0 WHERE google_subject='platform-test'").run();
    assert.equal((await request('/tiendas/tienda-control', { headers: adminHeaders })).status, 404);
  } finally {
    raw.close();
  }
});
