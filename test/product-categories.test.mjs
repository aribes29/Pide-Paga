import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner, productForm } from './shop-fixture.mjs';

async function login(request, email, subject, customer = false) {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const login = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  return login.headers.getSetCookie().at(-1).split(';')[0];
}
test('categorías propias: alta, validación, renombrado, filtro y protección de papelera', async () => {
  const { raw, request } = setup();
  try {
    const cookie = await login(request, owner, 'category-owner');
    const headers = { Cookie: cookie, Origin: origin };
    const base = '/tiendas/noctiva',
      cat = base + '/categorias-productos';
    const post = (path, body) => request(path, { method: 'POST', headers, body });
    const management = (fields) => post(cat, new URLSearchParams(fields));
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES('otra','Otra tienda'); INSERT INTO store_product_categories(store_slug,name) VALUES('otra','Exclusiva')",
    );
    assert.equal((await request('/tiendas/otra/categorias-productos', { headers })).status, 404);
    assert.equal(
      (await post(base + '/productos/nuevo', productForm({ category: 'Exclusiva' }))).status,
      422,
    );
    assert.equal(
      (
        await request(cat, {
          method: 'POST',
          headers: { ...headers, Origin: 'https://otro.example' },
          body: new URLSearchParams({ action: 'create', name: 'No autorizado' }),
        })
      ).status,
      403,
    );
    assert.equal((await request(cat, { headers })).status, 200);
    assert.equal(
      (
        await request(cat, {
          method: 'POST',
          body: new URLSearchParams({ action: 'create', name: 'Otro' }),
        })
      ).status,
      401,
    );
    assert.equal((await management({ action: 'create', name: 'Bebidas' })).status, 303);
    assert.equal((await management({ action: 'create', name: 'bebidas' })).status, 409);
    assert.equal((await management({ action: 'create', name: 'Sin categoría' })).status, 422);
    assert.equal(
      (await post(base + '/productos/nuevo', productForm({ category: '' }))).status,
      422,
    );
    assert.equal(
      (await post(base + '/productos/nuevo', productForm({ category: 'Inventada' }))).status,
      422,
    );
    const created = await post(
      base + '/productos/nuevo',
      productForm({
        name: 'Bebida de prueba',
        category: 'Bebidas',
        stockUnits: '2',
        saleUnits: '2',
      }),
    );
    assert.equal(created.status, 303);
    const id = new URL(created.headers.get('Location'), origin).searchParams.get('guardado');
    const row = () =>
      raw.prepare('SELECT catalog_category FROM store_products WHERE id=?').get(id)
        .catalog_category;
    assert.equal(row(), 'Bebidas');
    assert.match(
      await (await request(base + '/productos/' + id, { headers })).text(),
      /<option value="Bebidas" selected>/,
    );
    assert.equal((await management({ action: 'delete', previous: 'Bebidas' })).status, 409);
    assert.equal(
      (await management({ action: 'rename', previous: 'Bebidas', name: 'Refrescos' })).status,
      303,
    );
    assert.equal(row(), 'Refrescos');
    const clientCookie = await login(
      request,
      'category-client@example.com',
      'category-client',
      true,
    );
    const client = await request('/comprar/noctiva?categoria=Refrescos', {
      headers: { Cookie: clientCookie },
    });
    assert.equal(client.status, 200);
    assert.match(await client.text(), /Refrescos/);
    assert.equal(
      (await post(base + '/productos/' + id + '/borrar', new URLSearchParams())).status,
      303,
    );
    assert.equal((await management({ action: 'delete', previous: 'Refrescos' })).status, 409);
    assert.equal(
      (await post(base + '/productos/' + id + '/recuperar', new URLSearchParams())).status,
      303,
    );
    assert.equal(
      (
        await post(
          base + '/productos/' + id + '/editar',
          productForm({ category: 'Fermentos lácticos', photo: '' }),
        )
      ).status,
      303,
    );
    assert.equal(row(), 'Fermentos lácticos');
    assert.equal((await management({ action: 'delete', previous: 'Refrescos' })).status, 303);
  } finally {
    raw.close();
  }
});
