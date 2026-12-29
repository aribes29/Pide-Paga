import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

async function login(request, customer = false) {
  const r = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const state = new URL(r.headers.get('Location')).searchParams.get('state');
  const result = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: r.headers.getSetCookie()[0].split(';')[0] } },
    1000000,
    async () => ({
      subject: customer ? 'preview-customer' : 'preview-owner',
      email: customer ? 'preview-customer@example.com' : owner,
    }),
  );
  return result.headers.getSetCookie().at(-1).split(';')[0];
}
test('preview master selected by category matches new shop snapshot, stale version rejects, retry stays idempotent', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const Cookie = await login(request);
    const headers = { Cookie, Origin: origin, 'Content-Type': 'application/json' };
    const mode = () =>
      request('/mis-tiendas/nueva/importar/modo', { headers }).then((r) => r.json());
    const layout = {
      blocks: { catalog: { desktop: { x: 4, y: 12, layer: 3 }, mobile: { x: 2, y: 6, layer: 1 } } },
      subtitle: 'Texto maestro',
      catalogTitle: 'Carta maestra',
    };
    raw
      .prepare('UPDATE design_templates SET version=2,published_json=? WHERE id=?')
      .run(JSON.stringify(layout), 'noctiva');
    const current = (await mode()).templates.noctiva;
    assert.equal(current.version, 2);
    assert.deepEqual(current.layout, layout);
    const data = {
      progressive: true,
      orderMode: 'catalog',
      confirmados: true,
      importId: crypto.randomUUID(),
      plantilla: 'brasa',
      tienda: { nombre: 'Gelateria Master', tipo: 'heladeria' },
      apariencia: {},
      templatePreview: { id: current.id, version: current.version },
      productos: [
        {
          nombre: 'Crema',
          categoria: 'Helados',
          precio: '2,00',
          precioConfirmado: true,
          verificar: false,
          extras: [],
        },
      ],
      extrasGlobales: [],
    };
    let now = 1_000_000;
    const post = (body) =>
      request(
        '/mis-tiendas/nueva/importar/publicar',
        {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        },
        (now += 60_001),
      );
    assert.equal(
      (await post({ ...data, templatePreview: { id: 'brasa', version: 1 } })).status,
      422,
    );
    for (const patch of [
      { templateChoice: 'brasa' },
      { templateChoice: 'general' },
      { templateChoice: ['noctiva'] },
      { templateChoice: 'noctiva', templatePreview: undefined },
      { templateChoice: 'noctiva', progressive: false },
    ])
      assert.equal((await post({ ...data, ...patch })).status, 422);
    data.templateChoice = 'noctiva';
    raw.prepare('UPDATE design_templates SET version=3 WHERE id=?').run('noctiva');
    const stale = await post(data);
    assert.equal(stale.status, 422);
    assert.match((await stale.json()).error, /La plantilla ha cambiado/);
    assert.equal(
      raw.prepare("SELECT count(*) AS n FROM stores WHERE slug='gelateria-master'").get().n,
      0,
    );
    const latest = (await mode()).templates.noctiva;
    const reviewed = { ...data, templatePreview: { id: latest.id, version: latest.version } };
    const created = await post(reviewed);
    assert.equal(created.status, 201, await created.clone().text());
    const saved = raw
      .prepare(
        "SELECT template_id,template_version,published_json FROM store_designs WHERE store_slug='gelateria-master'",
      )
      .get();
    assert.equal(saved.template_id, 'noctiva');
    assert.equal(saved.template_version, latest.version);
    assert.deepEqual(JSON.parse(saved.published_json), latest.layout);
    assert.equal(
      raw.prepare("SELECT template FROM store_menu_imports WHERE slug='gelateria-master'").get()
        .template,
      'noctiva',
    );
    raw.prepare('UPDATE design_templates SET version=4 WHERE id=?').run('noctiva');
    assert.equal((await post(reviewed)).status, 201);
    const client = await login(request, true);
    const card = await request('/comprar/gelateria-master', { headers: { Cookie: client } });
    assert.equal(card.status, 200);
    assert.match(await card.text(), /Carta maestra/);
    const css = await request('/comprar/gelateria-master/marca/tema.css', {
      headers: { Cookie: client },
    });
    assert.match(await css.text(), /translate\(4%,12px\)/);
  } finally {
    raw.close();
  }
});

test('General has its own business category and published snapshot; no fabricated food or tables', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const Cookie = await login(request);
    const headers = { Cookie, Origin: origin, 'Content-Type': 'application/json' };
    const layout = {
      blocks: { catalog: { desktop: { x: 4, y: 12, layer: 3 }, mobile: { x: 2, y: 6, layer: 1 } } },
      subtitle: 'Papelería creativa',
      catalogTitle: 'Nuestros artículos',
      menuStyle: { palette: 'sage' },
    };
    raw
      .prepare("UPDATE design_templates SET version=8,published_json=? WHERE id='general'")
      .run(JSON.stringify(layout));
    const data = {
      progressive: true,
      orderMode: 'catalog',
      confirmados: true,
      importId: crypto.randomUUID(),
      plantilla: 'general',
      tienda: { nombre: 'Papelería Ficticia', tipo: 'otro' },
      apariencia: {},
      templateChoice: 'general',
      templatePreview: { id: 'general', version: 8 },
      productos: [
        {
          nombre: 'Cuaderno azul',
          categoria: 'Papelería',
          precio: '4,50',
          precioConfirmado: true,
          verificar: false,
          extras: [],
        },
        {
          nombre: 'Bolígrafo',
          categoria: 'Escritura',
          precio: '1,20',
          precioConfirmado: true,
          verificar: false,
          extras: [],
        },
      ],
      extrasGlobales: [],
    };
    let now = 1_000_000;
    const post = (body, extra = {}) =>
      request(
        '/mis-tiendas/nueva/importar/publicar',
        { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(body) },
        (now += 60_001),
      );
    assert.equal((await post(data, { Origin: 'https://other.invalid' })).status, 403);
    assert.equal(
      (await post({ ...data, tienda: { ...data.tienda, tipo: 'restaurante' } })).status,
      422,
    );
    assert.equal((await post({ ...data, templateChoice: 'restaurant' })).status, 422);
    assert.equal(
      (await post({ ...data, templatePreview: { id: 'general', version: 7 } })).status,
      422,
    );
    assert.equal(
      raw.prepare("SELECT count(*) n FROM stores WHERE slug='papeleria-ficticia'").get().n,
      0,
    );
    const created = await post(data);
    assert.equal(created.status, 201, await created.clone().text());
    assert.equal(
      raw
        .prepare(
          "SELECT directory_category FROM store_operating_settings WHERE store_slug='papeleria-ficticia'",
        )
        .get().directory_category,
      'Otros comercios',
    );
    const saved = raw
      .prepare(
        "SELECT template_id,template_version,published_json FROM store_designs WHERE store_slug='papeleria-ficticia'",
      )
      .get();
    assert.equal(saved.template_id, 'general');
    assert.equal(saved.template_version, 8);
    assert.deepEqual(JSON.parse(saved.published_json), layout);
    assert.equal(
      raw
        .prepare("SELECT count(*) n FROM store_products WHERE store_slug='papeleria-ficticia'")
        .get().n,
      2,
    );
    const client = await login(request, true);
    const card = await request('/comprar/papeleria-ficticia', { headers: { Cookie: client } });
    const body = await card.text();
    assert.match(body, /template-general/);
    assert.match(body, /Nuestros artículos/);
    assert.match(body, /Cuaderno azul/);
    assert.match(body, /Bolígrafo/);
    assert.doesNotMatch(body, /class="client-hero-art template-art"/);
    const directory = await request('/comprar', { headers: { Cookie: client } });
    assert.match(await directory.text(), /data-category="Otros comercios"/);
    const settings = await request(
      '/tiendas/papeleria-ficticia?vista=ajustes',
      { headers: { Cookie } },
      now,
    );
    assert.match(await settings.text(), /<option value="Otros comercios" selected/);
    const mesas = await request('/tiendas/papeleria-ficticia/mesas/disponible', {
      headers: { Cookie },
    });
    assert.equal(mesas.status, 404);
    raw.prepare("UPDATE design_templates SET version=9 WHERE id='general'").run();
    assert.equal((await post(data)).status, 201);
    assert.equal(
      raw
        .prepare("SELECT template_version FROM store_designs WHERE store_slug='papeleria-ficticia'")
        .get().template_version,
      8,
    );
  } finally {
    raw.close();
  }
});
