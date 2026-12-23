import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, owner, origin } from './shop-fixture.mjs';

async function login(request, customer = false, subject = 'catalog-owner') {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const r = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email: customer ? 'client@example.com' : owner }),
  );
  assert.equal(r.status, 303);
  return r.headers.getSetCookie().at(-1).split(';')[0];
}
function translationForm(fields, values) {
  return new URLSearchParams({
    source: JSON.stringify(fields),
    reviewed: '1',
    ...values,
  }).toString();
}
test('merchant translates catalogue fields only; stale source, cross-origin and other stores cannot write', async () => {
  const { request, raw } = setup();
  try {
    const id = crypto.randomUUID();
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'noctiva','Producto marca','Texto original','Leche original',450,1,3,3,1)",
      )
      .run(id);
    raw.exec(
      "INSERT INTO store_extras(store_slug,id,name,label,price_cents) VALUES('noctiva','_test','Semilla','Semilla',20)",
    );
    raw
      .prepare(
        "INSERT INTO store_product_extras(product_id,id,name,price_cents) VALUES(?,'legacy','Salsa',10)",
      )
      .run(id);
    const signed = await login(request);
    const customer = await login(request, true, 'catalog-client');
    const base = '/tiendas/noctiva/productos/' + id;
    const page = await request(base, { headers: { Cookie: signed } });
    assert.match(await page.text(), /traducciones/);
    const route = base + '/traducciones?idioma=en';
    const original = {
      name: 'Producto marca',
      description: 'Texto original',
      ingredients: 'Leche original',
    };
    let r = await request(route, { headers: { Cookie: signed } });
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Leche original/);
    const body = translationForm(original, {
      name: 'Brand product',
      description: 'New description',
      ingredients: 'Original milk',
    });
    const headers = {
      Cookie: signed,
      Origin: origin,
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    for (const bad of [
      { ...headers, Origin: 'https://other.invalid' },
      { ...headers, Cookie: customer },
    ]) {
      r = await request(route, { method: 'POST', headers: bad, body });
      assert.ok([401, 403].includes(r.status));
    }
    assert.equal(raw.prepare('SELECT count(*) n FROM store_catalog_translations').get().n, 0);
    r = await request(route, { method: 'POST', headers, body });
    assert.equal(r.status, 303);
    const stored = raw.prepare('SELECT * FROM store_products WHERE id=?').get(id);
    assert.equal(stored.name, original.name);
    assert.equal(stored.ingredients, original.ingredients);
    assert.equal(stored.price_cents, 450);
    const extra = '/tiendas/noctiva/extras/_test/traducciones?idioma=en';
    r = await request(extra, {
      method: 'POST',
      headers,
      body: translationForm({ name: 'Semilla', label: 'Semilla' }, { name: 'Seed', label: 'Seed' }),
    });
    assert.equal(r.status, 303);
    r = await request(base + '/traducciones?idioma=en&extra=legacy', {
      method: 'POST',
      headers,
      body: translationForm({ name: 'Salsa' }, { name: 'Sauce' }),
    });
    assert.equal(r.status, 303);
    const detail = '/comprar/noctiva/productos/' + id;
    r = await request(detail, { headers: { Cookie: customer } });
    let content = await r.text();
    assert.match(content, /Original milk/);
    assert.match(content, /Brand product/);
    assert.match(content, /New description/);
    assert.match(content, /Seed/);
    assert.match(content, /Sauce/);
    raw.prepare("UPDATE store_products SET ingredients='Nuevo ingrediente' WHERE id=?").run(id);
    r = await request(route, { method: 'POST', headers, body });
    assert.equal(r.status, 409);
    content = await (await request(detail, { headers: { Cookie: customer } })).text();
    assert.match(content, /Nuevo ingrediente/);
    assert.doesNotMatch(content, /Original milk/);
    assert.match(content, /Brand product/);
    raw.exec('DROP TABLE store_catalog_translations');
    r = await request(detail, { headers: { Cookie: customer } });
    assert.equal(r.status, 200);
    assert.doesNotMatch(await r.text(), /Brand product/);
  } finally {
    raw.close();
  }
});
