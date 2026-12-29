import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { setup, origin, owner, photo, productForm } from './shop-fixture.mjs';
import { estadosAlta, validarPublicacion } from '../src/onboarding/catalogo.mjs';

const route = '/mis-tiendas/nueva/importar';
const draft = (name, products) => ({
  progressive: true,
  orderMode: 'full',
  importId: crypto.randomUUID(),
  confirmados: true,
  tienda: { nombre: name, tipo: 'restaurante', direccion: '' },
  apariencia: {},
  servicio: {},
  productos: products,
  extrasGlobales: [],
});
const item = (nombre, precio, other = {}) => ({ nombre, precio, extras: [], ...other });

test('alta flexible: nombre basta; cero es provisional, categoría y descripción opcionales', () => {
  const rows = [
    item('Agua', '2.50', { verificar: true }),
    item('Sopa', ''),
    item('Postre', '0'),
    item('USD', '12.30', { precioOriginal: '$12.30' }),
    item('Duda', '', { precioConflicto: true }),
  ];
  assert.deepEqual(
    estadosAlta(rows).map(({ valid, price }) => [valid, price]),
    [
      [true, 250],
      [true, 0],
      [true, 0],
      [true, 0],
      [false, 0],
    ],
  );
  assert.deepEqual(validarPublicacion(draft('Vacía', [])), []);
  assert.deepEqual(validarPublicacion(draft('Solo nombres', rows)), []);
});

test('migración real preserva productos, fotos, extras, carritos, traducciones e historial con claves foráneas activas', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  const files = readdirSync(new URL('../drizzle/', import.meta.url))
    .filter((n) => n.endsWith('.sql'))
    .sort();
  for (const n of files.filter((n) => !n.startsWith('0066')))
    db.exec(readFileSync(new URL('../drizzle/' + n, import.meta.url), 'utf8'));
  const product = db.prepare('SELECT id,store_slug FROM store_products LIMIT 1').get();
  db.prepare("UPDATE store_products SET photo=?,photo_type='image/png' WHERE id=?").run(
    photo,
    product.id,
  );
  db.prepare(
    "INSERT INTO store_product_extras(product_id,id,name,price_cents) VALUES (?,'test-extra','Test extra',0)",
  ).run(product.id);
  db.prepare(
    "INSERT INTO customer_sessions(token_hash,google_subject,remembered,idle,absolute) VALUES ('session-test','customer-test',0,9999999999999,9999999999999)",
  ).run();
  db.prepare(
    "INSERT INTO customer_cart_items(session_hash,store_slug,product_id,units,name_at_add,variant) VALUES ('session-test',?,?,1,'Test','[]')",
  ).run(product.store_slug, product.id);
  db.prepare(
    "INSERT INTO store_catalog_translations(store_slug,entity_kind,entity_id,language,data) VALUES (?,'product',?,'en','{}')",
  ).run(product.store_slug, product.id);
  db.prepare(
    "INSERT INTO customer_orders(id,store_slug,customer_subject,created_at,total_cents) VALUES ('old-order',?,'customer-test',1,350)",
  ).run(product.store_slug);
  db.prepare(
    "INSERT INTO customer_order_lines(order_id,product_id,name,unit_cents,units) VALUES ('old-order',?,'Previous dish',350,1)",
  ).run(product.id);
  const tables = [
    'store_products',
    'store_product_extras',
    'customer_cart_items',
    'customer_availability_versions',
    'customer_availability_events',
    'store_catalog_translations',
    'customer_orders',
    'customer_order_lines',
    'store_product_categories',
  ];
  const snapshot = {};
  for (const n of tables) snapshot[n] = db.prepare('SELECT * FROM ' + n + ' ORDER BY 1,2').all();
  db.exec(
    'BEGIN;\n' +
      readFileSync(
        new URL('../drizzle/0066_provisional_product_prices.sql', import.meta.url),
        'utf8',
      ) +
      '\nCOMMIT;',
  );
  for (const n of tables) {
    const rows = db
      .prepare('SELECT * FROM ' + n + ' ORDER BY 1,2')
      .all()
      .map((row) => {
        if (n === 'store_products') delete row.import_price_evidence;
        return row;
      });
    assert.deepEqual(rows, snapshot[n], n);
  }
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.throws(
    () =>
      db
        .prepare('UPDATE store_products SET price_cents=0,sale_units=1,stock_units=1 WHERE id=?')
        .run(product.id),
    /CHECK constraint/,
  );
  db.prepare('UPDATE store_products SET price_cents=0,sale_units=0,stock_units=3 WHERE id=?').run(
    product.id,
  );
  assert.throws(
    () => db.prepare('UPDATE store_products SET sale_units=1 WHERE id=?').run(product.id),
    /CHECK constraint/,
  );
  db.close();
});

test('alta sin productos y catálogo provisional: precio positivo obligatorio para vender, incluso por llamada directa', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  async function login(customer = false) {
    const first = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
    const res = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(first.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
      1000000,
      async () => ({
        subject: customer ? 'provisional-customer' : 'provisional-owner',
        email: customer ? 'test-provisional@example.com' : owner,
      }),
    );
    return { Cookie: res.headers.getSetCookie().at(-1).split(';')[0], Origin: origin };
  }
  try {
    raw.exec(
      readFileSync(
        new URL('../drizzle/0062_menu_template_visual_remaining.sql', import.meta.url),
        'utf8',
      ),
    );
    const merchant = await login();
    const customer = await login(true);
    const post = (path, body, headers = merchant) =>
      request(path, { method: 'POST', headers, body });
    const publish = (dto) =>
      post(route + '/publicar', JSON.stringify(dto), {
        ...merchant,
        'Content-Type': 'application/json',
      });
    const empty = await publish(draft('Tienda vacía prueba', []));
    assert.equal(empty.status, 201, await empty.clone().text());
    assert.match(
      await (await request('/comprar/tienda-vacia-prueba', { headers: customer })).text(),
      /Tienda vacía prueba/,
    );
    const named = await publish(
      draft('Tienda sin precio prueba', [
        item('Agua', '2.50', { verificar: true }),
        item('Sopa', ''),
        item('Postre', '0'),
        item('Importado', '12', { precioOriginal: '$12' }),
        item('Dudoso', '', {
          precioConflicto: true,
          preciosCandidatos: [
            { precio: '3', fuente: 'web' },
            { precio: '5', fuente: 'carta' },
          ],
        }),
      ]),
    );
    assert.equal(named.status, 201, await named.clone().text());
    const slug = 'tienda-sin-precio-prueba';
    const rows = raw
      .prepare(
        'SELECT id,name,price_cents,stock_units,sale_units,catalog_category,description,catalog_visible FROM store_products WHERE store_slug=? ORDER BY name',
      )
      .all(slug);
    assert.deepEqual(
      rows.map((x) => [
        x.name,
        x.price_cents,
        x.stock_units,
        x.sale_units,
        x.catalog_category,
        x.description,
        x.catalog_visible,
      ]),
      [
        ['Agua', 250, 0, 0, 'Sin categoría', '', 1],
        ['Importado', 0, 0, 0, 'Sin categoría', '', 1],
        ['Postre', 0, 0, 0, 'Sin categoría', '', 1],
        ['Sopa', 0, 0, 0, 'Sin categoría', '', 1],
      ],
    );
    const soup = rows.find((x) => x.name === 'Sopa');
    assert.equal(
      raw
        .prepare('SELECT count(*) n FROM store_onboarding_pending_products WHERE store_slug=?')
        .get(slug).n,
      1,
    );
    const url = '/tiendas/' + slug + '/productos/' + soup.id;
    const clientPath = '/comprar/' + slug + '/productos/' + soup.id;
    const page = await request('/comprar/' + slug, { headers: customer });
    assert.match(await page.text(), /Precio pendiente/);
    const stock = await post(url + '/stock', new URLSearchParams({ quantity: '5' }));
    assert.equal(stock.status, 303, await stock.clone().text());
    const sale = await post(url + '/poner-a-la-venta', new URLSearchParams({ quantity: '1' }));
    assert.equal(sale.status, 409, await sale.clone().text());
    assert.match(await sale.text(), /precio mayor que cero/);
    const form = (price, saleUnits) =>
      productForm({
        name: 'Sopa',
        category: 'Sin categoría',
        description: '',
        ingredients: '',
        quantity: '',
        unit: '',
        price,
        stockUnits: '5',
        saleUnits,
        previousStock: '5',
        previousSale: '0',
      });
    const rejectedEdit = await post(url + '/editar', form('0', '1'));
    assert.equal(rejectedEdit.status, 422);
    assert.match(await rejectedEdit.text(), /precio mayor que cero/);
    const allowedEdit = await post(url + '/editar', form('0', '0'));
    assert.equal(allowedEdit.status, 303, await allowedEdit.clone().text());
    const levels = (v) =>
      post(
        url + '/ajustar-existencias',
        new URLSearchParams({
          stockUnits: '5',
          saleUnits: '1',
          previousStock: '5',
          previousSale: '0',
          previousPrice: '0,00',
          price: v,
        }),
      );
    const failed = await levels('0');
    assert.match(failed.headers.get('Location'), /precio-provisional/);
    const direct = await post(clientPath + '/anadir', new URLSearchParams({ quantity: '1' }), {
      ...customer,
      Accept: 'application/json',
    });
    assert.equal(direct.status, 409);
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(soup.id).sale_units,
      0,
    );
    const success = await levels('3,50');
    assert.match(success.headers.get('Location'), /guardadas/);
    assert.deepEqual(
      {
        ...raw
          .prepare('SELECT price_cents,sale_units,stock_units FROM store_products WHERE id=?')
          .get(soup.id),
      },
      { price_cents: 350, sale_units: 1, stock_units: 5 },
    );
    assert.throws(
      () => raw.prepare('UPDATE store_products SET price_cents=0 WHERE id=?').run(soup.id),
      /CHECK constraint/,
    );
  } finally {
    raw.close();
  }
});
