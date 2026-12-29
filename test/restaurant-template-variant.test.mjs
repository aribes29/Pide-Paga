import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, owner, origin } from './shop-fixture.mjs';

test('safe V2 migration preserves masters, snapshots and both types of improvement requests', () => {
  const { raw } = setup(true, false);
  try {
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES('before-v2','Before'); INSERT INTO store_operating_settings(store_slug,directory_category) VALUES('before-v2','Restaurantes')",
    );
    raw.exec("UPDATE design_templates SET version=4,draft_revision=8 WHERE id='restaurant'");
    raw.exec("UPDATE store_designs SET draft_revision=7 WHERE store_slug='before-v2'");
    raw.exec(`INSERT INTO design_improvement_requests VALUES('request-master',NULL,'restaurant','element-test','button','Button','Text','review',1,2);
      INSERT INTO design_improvement_requests VALUES('request-store','before-v2',NULL,'element-test','button','Button','Text','pending',3,4)`);
    const tables = ['design_templates', 'store_designs', 'design_improvement_requests'];
    const snapshots = tables.map((t) => raw.prepare('SELECT * FROM ' + t + ' ORDER BY 1').all());
    raw.exec(
      readFileSync(
        new URL('../drizzle/0067_restaurant_template_variant.sql', import.meta.url),
        'utf8',
      ),
    );
    for (const [i, t] of tables.entries())
      assert.deepEqual(
        raw
          .prepare(
            'SELECT * FROM ' + t + (i === 0 ? " WHERE id<>'restaurantv2'" : '') + ' ORDER BY 1',
          )
          .all(),
        snapshots[i],
      );
    assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(
      raw.prepare("SELECT version FROM design_templates WHERE id='restaurantv2'").get().version,
      1,
    );
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES('after-v2','After'); INSERT INTO store_operating_settings(store_slug,directory_category) VALUES('after-v2','Restaurantes')",
    );
    assert.equal(
      raw.prepare("SELECT template_id FROM store_designs WHERE store_slug='after-v2'").get()
        .template_id,
      'restaurant',
    );
  } finally {
    raw.close();
  }
});
test('V2 is a separate master; mismatched category or stale version cannot create a shop', async () => {
  const { raw, request, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const start = await request('/auth/google');
    const login = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(start.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
      1000000,
      async () => ({ subject: 'restaurant-variant-test', email: owner }),
    );
    const Cookie = login.headers.getSetCookie().at(-1).split(';')[0];
    const headers = { Cookie, Origin: origin, 'Content-Type': 'application/json' };
    const mode = await (await request('/mis-tiendas/nueva/importar/modo', { headers })).json();
    assert.equal(mode.templates.restaurantv2.version, 1);
    const editor = await request('/mis-tiendas/plantillas/restaurantv2', { headers });
    assert.equal(editor.status, 200);
    assert.match(await editor.text(), /template-restaurantv2/);
    const data = {
      progressive: true,
      orderMode: 'catalog',
      importId: crypto.randomUUID(),
      confirmados: true,
      tienda: { nombre: 'Restaurante editorial', tipo: 'restaurante' },
      apariencia: {},
      templateChoice: 'restaurantv2',
      templatePreview: { id: 'restaurantv2', version: 1 },
      productos: [],
      extrasGlobales: [],
    };
    let now = 1000000;
    const post = (body) =>
      request(
        '/mis-tiendas/nueva/importar/publicar',
        { method: 'POST', headers, body: JSON.stringify(body) },
        (now += 60001),
      );
    assert.equal(
      (await post({ ...data, tienda: { ...data.tienda, tipo: 'cafeteria' } })).status,
      422,
    );
    assert.equal(
      (await post({ ...data, templatePreview: { id: 'restaurant', version: 1 } })).status,
      422,
    );
    assert.equal(
      (await post({ ...data, templatePreview: { id: 'restaurantv2', version: 99 } })).status,
      422,
    );
    assert.equal((await post(data)).status, 201);
    const snapshot = raw
      .prepare(
        "SELECT template_id,template_version,published_json FROM store_designs WHERE store_slug='restaurante-editorial'",
      )
      .get();
    assert.equal(snapshot.template_id, 'restaurantv2');
    assert.equal(snapshot.template_version, 1);
    assert.deepEqual(JSON.parse(snapshot.published_json), mode.templates.restaurantv2.layout);
    raw.exec("UPDATE design_templates SET version=2 WHERE id='restaurantv2'");
    assert.equal(
      raw
        .prepare(
          "SELECT template_version FROM store_designs WHERE store_slug='restaurante-editorial'",
        )
        .get().template_version,
      1,
    );
    assert.equal((await post(data)).status, 201);
  } finally {
    raw.close();
  }
});
