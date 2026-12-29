import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner, productForm } from './shop-fixture.mjs';

async function login(request, email, subject, customer = false) {
  const started = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const state = new URL(started.headers.get('Location')).searchParams.get('state');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: started.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  return { Cookie: response.headers.getSetCookie().at(-1).split(';')[0], Origin: origin };
}

test('alta v2 combina catálogo de consulta, pendientes privados y plantilla versionada', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const merchant = await login(request, owner, 'integration-merchant');
    const customer = await login(request, 'customer@example.com', 'integration-customer', true);
    raw
      .prepare('UPDATE design_templates SET version=3,published_json=? WHERE id=?')
      .run(
        JSON.stringify({ blocks: {}, subtitle: '', catalogTitle: 'Selección de hoy' }),
        'noctiva',
      );
    const dto = {
      progressive: true,
      orderMode: 'catalog',
      importId: crypto.randomUUID(),
      confirmados: true,
      tienda: { nombre: 'Helado prueba integrada', tipo: 'heladeria', direccion: 'Calle Test 1' },
      plantilla: 'noctiva',
      apariencia: { color: '#563756' },
      productos: [
        {
          nombre: 'Vainilla verificada',
          categoria: 'Tarrinas',
          precio: '3,50',
          descripcion: 'Descripción',
          precioConfirmado: true,
          extras: [],
        },
        {
          nombre: 'Fresa pendiente privada',
          categoria: 'Tarrinas',
          precio: '',
          descripcion: 'Pendiente',
          precioConflicto: true,
          verificar: true,
          extras: [],
          preciosCandidatos: [
            { precio: '4,50', fuente: 'web pública' },
            { precio: '5,50', fuente: 'carta aportada' },
          ],
        },
      ],
      extrasGlobales: [],
    };
    const created = await request('/mis-tiendas/nueva/importar/publicar', {
      method: 'POST',
      headers: { ...merchant, 'Content-Type': 'application/json' },
      body: JSON.stringify(dto),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const slug = 'helado-prueba-integrada';
    assert.equal(
      raw.prepare('SELECT order_mode FROM stores WHERE slug=?').get(slug).order_mode,
      'catalog',
    );
    const template = raw
      .prepare('SELECT template_id,template_version FROM store_designs WHERE store_slug=?')
      .get(slug);
    assert.deepEqual({ ...template }, { template_id: 'noctiva', template_version: 3 });
    const item = raw
      .prepare('SELECT id,catalog_visible,sale_units FROM store_products WHERE store_slug=?')
      .get(slug);
    assert.equal(item.catalog_visible, 1);
    assert.equal(item.sale_units, 0);
    const pending = raw
      .prepare('SELECT id,payload_json FROM store_onboarding_pending_products WHERE store_slug=?')
      .get(slug);
    assert.equal(JSON.parse(pending.payload_json).preciosCandidatos.length, 2);
    const publicPage = await request('/comprar/' + slug, { headers: customer });
    assert.equal(publicPage.status, 200);
    const content = await publicPage.text();
    assert.match(content, /Vainilla verificada/);
    assert.match(content, /Carta disponible para consulta/);
    assert.match(content, /Selección de hoy/);
    assert.doesNotMatch(content, /Fresa pendiente privada|data-live-buy|data-live-sold/);
    assert.equal(
      (
        await request('/comprar/' + slug + '/productos/' + item.id + '/anadir', {
          method: 'POST',
          headers: customer,
          body: new URLSearchParams({ quantity: '1' }),
        })
      ).status,
      409,
    );
    assert.equal(
      raw.prepare('SELECT COUNT(*) AS n FROM customer_orders WHERE store_slug=?').get(slug).n,
      0,
    );
    const merchantBase = '/tiendas/' + slug;
    const pendingPage = await request(merchantBase + '/productos/pendientes', {
      headers: merchant,
    });
    assert.equal(pendingPage.status, 200);
    assert.match(await pendingPage.text(), /Fresa pendiente privada/);
    const postMerchant = (path, values) =>
      request(path, {
        method: 'POST',
        headers: merchant,
        body: new URLSearchParams(values),
      });
    const correction = await postMerchant(merchantBase + '/productos/pendientes', {
      id: pending.id,
      name: 'Fresa confirmada',
      description: 'Descripción',
      ingredients: '',
      category: 'Tarrinas',
      price: '5,50',
      confirm: 'on',
    });
    assert.equal(correction.status, 303, await correction.clone().text());
    assert.equal(
      raw
        .prepare('SELECT count(*) n FROM store_onboarding_pending_products WHERE store_slug=?')
        .get(slug).n,
      0,
    );
    const corrected = raw
      .prepare('SELECT id,price_cents FROM store_products WHERE store_slug=? AND name=?')
      .get(slug, 'Fresa confirmada');
    assert.equal(corrected.price_cents, 550);
    assert.match(
      await (await request('/comprar/' + slug, { headers: customer })).text(),
      /Fresa confirmada/,
    );
    assert.equal(
      (await postMerchant(merchantBase + '/modalidad-pedidos', { action: 'mode', mode: 'partial' }))
        .status,
      303,
    );
    assert.equal(
      (
        await postMerchant(merchantBase + '/modalidad-pedidos', {
          action: 'product',
          product: corrected.id,
          digital: '1',
        })
      ).status,
      303,
    );
    raw
      .prepare('UPDATE store_products SET stock_units=2,sale_units=2 WHERE id=?')
      .run(corrected.id);
    const mixed = await (await request('/comprar/' + slug, { headers: customer })).text();
    assert.match(mixed, /Pedir al camarero/);
    assert.match(mixed, /data-live-buy/);
    assert.equal(
      (
        await request('/comprar/' + slug + '/productos/' + corrected.id + '/anadir', {
          method: 'POST',
          headers: customer,
          body: new URLSearchParams({ quantity: '1' }),
        })
      ).status,
      303,
    );
    const manual = await request(merchantBase + '/productos/nuevo', {
      method: 'POST',
      headers: merchant,
      body: productForm({
        name: 'Chocolate añadido',
        category: 'Tarrinas',
        stockUnits: '2',
        saleUnits: '2',
      }),
    });
    assert.equal(manual.status, 303, await manual.clone().text());
    assert.equal(
      raw
        .prepare('SELECT digital_orderable FROM store_products WHERE store_slug=? AND name=?')
        .get(slug, 'Chocolate añadido').digital_orderable,
      0,
    );
    // Publishing a master update must not change this store's existing layout.
    raw
      .prepare('UPDATE design_templates SET version=4,published_json=? WHERE id=?')
      .run(JSON.stringify({ blocks: {}, subtitle: '', catalogTitle: 'Otra plantilla' }), 'noctiva');
    assert.match(
      await (await request('/comprar/' + slug, { headers: customer })).text(),
      /Selección de hoy/,
    );
  } finally {
    raw.close();
  }
});
