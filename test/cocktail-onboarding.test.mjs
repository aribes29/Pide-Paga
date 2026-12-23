import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

test('alta desde carta de bar: perfil propio preserva esquema, datos e inventario', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  const route = '/mis-tiendas/nueva/importar';
  try {
    async function login(customer = false) {
      const first = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const response = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        {
          headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] },
        },
        1_000_000,
        async () => ({
          subject: customer ? 'cocktail-customer' : 'cocktail-merchant',
          email: customer ? 'customer@example.com' : owner,
        }),
      );
      return response.headers.getSetCookie().at(-1).split(';')[0];
    }
    const headers = { Cookie: await login(), Origin: origin };
    const customer = { Cookie: await login(true) };
    const upload = new FormData();
    upload.set(
      'texto',
      'Nombre: Local de prueba\nTipo: Bar / coctelería\n# Sin alcohol\nBebida de prueba - 4,00 €',
    );
    const extraction = await request(route + '/analizar', {
      method: 'POST',
      headers,
      body: upload,
    });
    assert.equal(extraction.status, 200);
    const draft = await extraction.json();
    assert.equal(draft.tienda.tipo, 'cocteleria');
    assert.equal(
      raw.prepare("SELECT count(*) n FROM stores WHERE slug='local-de-prueba'").get().n,
      0,
    );
    const body = { ...draft, importId: crypto.randomUUID(), confirmados: true, apariencia: {} };
    const created = await request(route + '/publicar', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const profile = raw
      .prepare("SELECT template,color FROM store_menu_imports WHERE slug='local-de-prueba'")
      .get();
    assert.equal(profile.template, 'general');
    assert.equal(profile.color, '#124E51');
    const settings = raw
      .prepare(
        "SELECT directory_category FROM store_operating_settings WHERE store_slug='local-de-prueba'",
      )
      .get();
    assert.equal(settings.directory_category, 'Bar / coctelería');
    const products = raw
      .prepare(
        "SELECT name,sale_units,catalog_category FROM store_products WHERE store_slug='local-de-prueba'",
      )
      .all();
    assert.equal(products.length, 1);
    assert.equal(products[0].name, 'Bebida de prueba');
    assert.equal(products[0].catalog_category, 'Sin alcohol');
    assert.equal(products[0].sale_units, 0);
    const customerView = await request('/comprar/local-de-prueba', { headers: customer });
    assert.equal(customerView.status, 200);
    assert.match(await customerView.text(), /data-i18n="BAR \/ COCTELERÍA"/);
    const styles = await request('/comprar/local-de-prueba/marca/tema.css', { headers: customer });
    assert.equal(styles.status, 200);
    assert.match(await styles.text(), /#124E51/);
    const manage = await request('/tiendas/local-de-prueba?vista=ajustes', { headers });
    assert.equal(manage.status, 200);
    assert.match(await manage.text(), /Plantilla: BAR \/ COCTELERÍA/);
  } finally {
    raw.close();
  }
});
