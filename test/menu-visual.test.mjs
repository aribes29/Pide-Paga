import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, origin, owner } from './shop-fixture.mjs';
import { validateDesign } from '../src/domain/store-design.ts';
import { demoMenu } from '../src/demo-menu.ts';
const migration = readFileSync(
  new URL('../drizzle/0061_menu_template_visual.sql', import.meta.url),
  'utf8',
);
const remainingMigration = readFileSync(
  new URL('../drizzle/0062_menu_template_visual_remaining.sql', import.meta.url),
  'utf8',
);
const neutral = { blocks: {}, subtitle: '', catalogTitle: '' };
const activate = (raw) => raw.exec(migration);
const addShop = (raw, slug, category) => {
  raw.prepare('INSERT INTO stores(slug,name) VALUES (?,?)').run(slug, slug);
  raw
    .prepare('INSERT INTO store_operating_settings(store_slug,directory_category) VALUES (?,?)')
    .run(slug, category);
};
async function login(request, customer = false) {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const r = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1000000,
    async () => ({
      subject: customer ? 'visual-customer' : 'visual-admin',
      email: customer ? 'visual-customer@example.test' : owner,
    }),
  );
  return { Cookie: r.headers.getSetCookie().at(-1).split(';')[0], Origin: origin };
}
test('three published masters update independently; previous shops, layouts and drafts survive', () => {
  const { raw } = setup(true, false);
  try {
    addShop(raw, 'old-burger', 'Hamburgueserías');
    const before = raw.prepare('SELECT * FROM store_designs WHERE store_slug=?').get('old-burger');
    raw
      .prepare(
        "UPDATE design_templates SET draft_json=?,published_json=?,version=4,draft_revision=8 WHERE id='brasa'",
      )
      .run(
        JSON.stringify({ ...neutral, subtitle: 'Draft' }),
        JSON.stringify({ ...neutral, subtitle: 'Published' }),
      );
    activate(raw);
    assert.deepEqual(
      raw.prepare('SELECT * FROM store_designs WHERE store_slug=?').get('old-burger'),
      before,
    );
    const style = raw.prepare("SELECT * FROM design_templates WHERE id='brasa'").get();
    assert.equal(style.version, 5);
    assert.equal(style.draft_revision, 9);
    assert.deepEqual(JSON.parse(style.published_json), {
      ...neutral,
      subtitle: 'Published',
      menuStyle: { palette: 'sage' },
    });
    assert.deepEqual(JSON.parse(style.draft_json), {
      ...neutral,
      subtitle: 'Draft',
      menuStyle: { palette: 'sage' },
    });
    assert.deepEqual(
      raw
        .prepare(
          "SELECT id FROM design_templates WHERE json_type(published_json,'$.menuStyle') IS NOT NULL ORDER BY id",
        )
        .all()
        .map((row) => row.id),
      ['brasa', 'cafe', 'cocktail'],
    );
    activate(raw);
    assert.deepEqual(raw.prepare("SELECT * FROM design_templates WHERE id='brasa'").get(), style);
    addShop(raw, 'new-burger', 'Hamburgueserías');
    assert.equal(
      raw.prepare("SELECT template_version FROM store_designs WHERE store_slug='new-burger'").get()
        .template_version,
      5,
    );
  } finally {
    raw.close();
  }
});
test('menu editor configuration constrained, fictional examples escaped and non-ordering', () => {
  for (const style of [
    { palette: 'arbitrary' },
    { palette: 'sage', categories: [''] },
    { palette: 'olive', categories: ['x', 'x'] },
    { palette: 'sage', categories: ['x'.repeat(61)] },
    { palette: 'sage', categories: Array.from({ length: 9 }, (_, i) => String(i)) },
  ])
    assert.equal(validateDesign({ ...neutral, menuStyle: style }), null);
  for (const id of ['brasa', 'cafe', 'cocktail']) {
    const sample = demoMenu(id, { palette: 'sage', categories: ['<script>unsafe</script>'] });
    assert.match(sample, /&lt;script&gt;unsafe&lt;\/script&gt;/);
    assert.doesNotMatch(sample, /<script\b|<form\b|action=/i);
    assert.match(sample, /No se realizan pedidos reales/);
    assert.match(sample, /disabled class="demo-order-action"/);
    assert.match(sample, /data-i18n-variants=/);
    assert.ok((sample.match(/data-demo-product=/g) || []).length >= 4);
  }
});
test('master previews are protected, live catalog opts in by snapshot and uses real products only', async () => {
  const { raw, request, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    addShop(raw, 'old-burger', 'Hamburgueserías');
    activate(raw);
    addShop(raw, 'new-burger', 'Hamburgueserías');
    const insert = raw.prepare(
      "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible,digital_orderable,catalog_category) VALUES (?, 'new-burger',?, ?,350,1,?,?,1,1,?)",
    );
    insert.run('prod-visual-a', 'Producto real A', 'Tomate fresco', 2, 2, 'Comidas');
    insert.run('prod-visual-b', 'Producto real B', 'Cebolla', 0, 0, 'Bebidas');
    raw
      .prepare('UPDATE store_products SET name=?, description=? WHERE id=?')
      .run(
        'Producto real A CAFÉ A\u0301RBOL čaj',
        'Tomate fresco ÁCIDO Crème Noël şirin',
        'prod-visual-a',
      );
    const merchant = await login(request),
      customer = await login(request, true);
    for (const id of ['brasa', 'cafe', 'cocktail']) {
      const r = await request('/mis-tiendas/plantillas/' + id, { headers: merchant });
      assert.equal(r.status, 200);
      const html = await r.text();
      assert.match(html, /menu-style-v1/);
      assert.match(html, /data-menu-categories/);
      assert.match(html, /data-toolbox-toggle disabled/);
    }
    const before = await request('/comprar/old-burger', { headers: customer });
    assert.equal(before.status, 200);
    assert.doesNotMatch(await before.text(), /menu-style-v1|class="menu-search"/);
    const fresh = await request('/comprar/new-burger', { headers: customer });
    assert.equal(fresh.status, 200);
    const html = await fresh.text();
    assert.match(html, /class="customer-ui[^"]*menu-style-v1/);
    assert.match(html, /Producto real A/);
    assert.match(html, /Producto real B/);
    assert.match(html, /Agotado/);
    assert.doesNotMatch(html, /data-demo-product|No se realizan pedidos reales/);
    const filtered = await request('/comprar/new-burger?q=tomate', { headers: customer });
    const result = await filtered.text();
    assert.match(result, /Producto real A/);
    assert.doesNotMatch(result, /Producto real B/);
    assert.match(result, /q=tomate/);
    for (const q of [
      'café',
      'CAFE',
      'ácido',
      'ACIDO',
      'árbol',
      'creme',
      'noel',
      'NOËL',
      'čaj',
      'şirin',
    ]) {
      const match = await request('/comprar/new-burger?q=' + encodeURIComponent(q), {
        headers: customer,
      });
      assert.equal(match.status, 200);
      const markup = await match.text();
      assert.match(markup, /Producto real A/);
      assert.doesNotMatch(markup, /Producto real B/);
    }
    const css = await request('/comprar/new-burger/marca/tema.css', { headers: customer });
    assert.match(await css.text(), /menu-style-v1/);
  } finally {
    raw.close();
  }
});

test('remaining four master snapshots update without changing first three or old real shops', () => {
  const { raw } = setup(true, false);
  try {
    activate(raw);
    addShop(raw, 'old-fermento', 'Fermentos');
    raw
      .prepare(
        "UPDATE design_templates SET draft_json=?,published_json=?,version=4,draft_revision=8 WHERE id='noctiva'",
      )
      .run(
        JSON.stringify({ ...neutral, subtitle: 'Draft' }),
        JSON.stringify({ ...neutral, subtitle: 'Published' }),
      );
    const masters = raw
      .prepare("SELECT * FROM design_templates WHERE id IN ('brasa','cafe','cocktail') ORDER BY id")
      .all();
    const before = raw.prepare("SELECT * FROM store_designs WHERE store_slug='old-fermento'").get();
    raw.exec(remainingMigration);
    assert.deepEqual(
      raw
        .prepare(
          "SELECT * FROM design_templates WHERE id IN ('brasa','cafe','cocktail') ORDER BY id",
        )
        .all(),
      masters,
    );
    assert.deepEqual(
      raw.prepare("SELECT * FROM store_designs WHERE store_slug='old-fermento'").get(),
      before,
    );
    const noctiva = raw.prepare("SELECT * FROM design_templates WHERE id='noctiva'").get();
    assert.equal(noctiva.version, 5);
    assert.equal(noctiva.draft_revision, 9);
    assert.deepEqual(JSON.parse(noctiva.published_json), {
      ...neutral,
      subtitle: 'Published',
      menuStyle: { palette: 'sage' },
    });
    assert.deepEqual(JSON.parse(noctiva.draft_json), {
      ...neutral,
      subtitle: 'Draft',
      menuStyle: { palette: 'sage' },
    });
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) AS total FROM design_templates WHERE json_type(published_json,'$.menuStyle')='object'",
        )
        .get().total,
      7,
    );
    for (const [id, category] of [
      ['noctiva', 'Heladerías'],
      ['pastry', 'Pastelerías'],
      ['restaurant', 'Restaurantes'],
    ]) {
      addShop(raw, 'new-' + id, category);
      const newShop = raw
        .prepare('SELECT * FROM store_designs WHERE store_slug=?')
        .get('new-' + id);
      assert.equal(newShop.template_id, id);
      assert.equal(JSON.parse(newShop.published_json).menuStyle.palette, 'sage');
    }
    raw.exec(remainingMigration);
    assert.deepEqual(
      raw.prepare("SELECT * FROM design_templates WHERE id='noctiva'").get(),
      noctiva,
    );
  } finally {
    raw.close();
  }
});
test('four remaining masters use localized independent sample data, no operational assertions', () => {
  for (const id of ['general', 'noctiva', 'pastry', 'restaurant']) {
    const sample = demoMenu(id, { palette: 'sage' });
    assert.match(sample, /No se realizan pedidos reales/);
    assert.doesNotMatch(
      sample,
      /<script\b|<form\b|action=|Abierto ahora|Alérgenos:|Entrega en 15/i,
    );
    assert.ok((sample.match(/data-demo-product=/g) || []).length >= 5);
    assert.match(sample, /&quot;nl&quot;:/);
    assert.match(sample, /disabled class="demo-order-action"/);
  }
});
