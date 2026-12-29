import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, origin, owner, photo } from './shop-fixture.mjs';

const upgrade = readFileSync(
  new URL('../drizzle/0061_menu_template_visual.sql', import.meta.url),
  'utf8',
);
const itemA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const itemB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('new hospitality shops expose compact stock controls while legacy shops retain previous behavior', async () => {
  const { raw, request, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const start = await request('/auth/google');
    const end = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(start.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
      1000000,
      async () => ({ subject: 'menu-owner', email: owner }),
    );
    const headers = { Cookie: end.headers.getSetCookie().at(-1).split(';')[0], Origin: origin };
    const shop = (slug, id) => {
      raw.prepare('INSERT INTO stores(slug,name) VALUES (?,?)').run(slug, slug);
      raw
        .prepare(
          "INSERT INTO store_operating_settings(store_slug,directory_category) VALUES (?,'Hamburgueserías')",
        )
        .run(slug);
      raw.prepare("INSERT INTO store_memberships VALUES (?,'menu-owner','owner')").run(slug);
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible,digital_orderable,catalog_category) VALUES (?,?, 'Producto de prueba','Descripción ficticia',350,1,6,3,1,1,'Comidas')",
        )
        .run(id, slug);
    };
    shop('old-burger', itemA);
    raw.exec(upgrade);
    shop('new-burger', itemB);
    raw
      .prepare(
        "INSERT INTO store_menu_imports(id,attempt,slug,creator,template,color,logo,logo_type,cover,cover_type,review_json) VALUES ('menu-identity','fixture','new-burger','menu-owner','brasa','#764c34',?,'image/png',?,'image/png','{}')",
      )
      .run(photo, photo);

    const old = await request('/tiendas/old-burger', { headers });
    assert.equal(old.status, 200);
    assert.doesNotMatch(await old.text(), /data-card-step/);
    const fresh = await request('/tiendas/new-burger', { headers });
    const body = await fresh.text();
    assert.equal(fresh.status, 200);
    assert.match(body, /data-card-step="1"/);
    assert.match(body, /name="stockUnits"[^>]+value="6".*name="saleUnits"[^>]+value="3"/s);
    const css = await request('/tiendas/new-burger/tema.css', { headers });
    const style = await css.text();
    assert.match(style, /merchant-menu-toolbar\{display:flex/);
    assert.match(style, /\/comprar\/new-burger\/marca\/cabecera/);
    assert.match(style, /\/comprar\/new-burger\/marca\/logo/);
    const oldCss = await request('/tiendas/old-burger/tema.css', { headers });
    assert.doesNotMatch(await oldCss.text(), /merchant-menu-toolbar\{display:flex/);
    const form = (stockUnits, saleUnits, previousStock = 6, previousSale = 3) =>
      new URLSearchParams({
        stockUnits,
        saleUnits,
        previousStock,
        previousSale,
        price: '3,50',
        previousPrice: '3,50',
      });
    const post = (shop, id, body, h = headers) =>
      request('/tiendas/' + shop + '/productos/' + id + '/ajustar-existencias', {
        method: 'POST',
        headers: h,
        body,
      });
    assert.equal((await post('old-burger', itemA, form(7, 4))).status, 404);
    assert.equal(
      (await post('new-burger', itemB, form(7, 4), { ...headers, Origin: 'https://other.example' }))
        .status,
      403,
    );
    const invalid = await post('new-burger', itemB, form(4, 5));
    assert.match(invalid.headers.get('Location'), /existencias=invalidas/);
    const success = await post('new-burger', itemB, form(7, 4));
    assert.match(success.headers.get('Location'), /existencias=guardadas/);
    const conflict = await post('new-burger', itemB, form(8, 5));
    assert.match(conflict.headers.get('Location'), /existencias=conflicto/);
    assert.deepEqual(
      {
        ...raw
          .prepare('SELECT stock_units,sale_units,price_cents FROM store_products WHERE id=?')
          .get(itemA),
      },
      { stock_units: 6, sale_units: 3, price_cents: 350 },
    );
    assert.deepEqual(
      {
        ...raw
          .prepare('SELECT stock_units,sale_units,price_cents FROM store_products WHERE id=?')
          .get(itemB),
      },
      { stock_units: 7, sale_units: 4, price_cents: 350 },
    );
  } finally {
    raw.close();
  }
});
