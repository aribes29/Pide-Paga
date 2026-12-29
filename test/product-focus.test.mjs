import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner, productForm } from './shop-fixture.mjs';

test('alta de producto: primer error en orden de formulario y borrador conservado para ambas plantillas', async () => {
  const { request, raw } = setup();
  raw.exec(
    "INSERT INTO stores(slug,name) VALUES ('producto-demo','Tienda genérica'); INSERT INTO store_memberships VALUES ('producto-demo','focus-owner','owner'); INSERT INTO store_product_categories(store_slug,name) VALUES ('producto-demo','Bebidas'),('producto-demo','Postres'),('noctiva','Dulces')",
  );
  const start = await request('/auth/google');
  const login = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject: 'focus-owner', email: owner }),
  );
  const Cookie = login.headers.getSetCookie().at(-1).split(';')[0];
  const photo = new File(['incorrecta'], 'foto.png', { type: 'image/png' });
  try {
    for (const shop of ['noctiva', 'producto-demo']) {
      const path = '/tiendas/' + shop + '/productos/nuevo';
      const category = shop === 'noctiva' ? 'Fermentos lácticos' : 'Bebidas';
      const base = {
        name: 'Producto prueba',
        description: 'Descripción de prueba',
        ingredients: 'Ingredientes',
        category,
        shortName: 'Corto',
        badgeColor: '#123456',
        quantity: '250',
        unit: 'g',
        price: '3,50',
        stockUnits: '4',
        saleUnits: '2',
        photo: '',
      };
      const post = (overrides, enhanced = true) =>
        request(path, {
          method: 'POST',
          headers: { Cookie, Origin: origin, ...(enhanced ? { Accept: 'application/json' } : {}) },
          body: productForm({ ...base, ...overrides }),
        });
      const cases = [
        ['name', { name: ' ', category: '', description: '', price: '', stockUnits: '-1' }],
        ['name', { name: 'x'.repeat(121) }],
        ['shortName', { shortName: 'x'.repeat(25) }],
        ['badgeColor', { badgeColor: '<script>alert(1)</script>' }],
        ['category', { category: '', description: '', stockUnits: '-1' }],
        ['category', { category: 'No existe' }],
        ['description', { description: ' ', price: '', stockUnits: '-1' }],
        ['description', { description: 'd'.repeat(1001) }],
        ['ingredients', { ingredients: 'i'.repeat(1001) }],
        ['quantity', { quantity: '0' }],
        ['quantity', { quantity: '-1' }],
        ['quantity', { quantity: '1,0001' }],
        ['quantity', { quantity: '1,5', unit: 'ud' }],
        ['unit', { quantity: '2', unit: 'xx' }],
        ['price', { price: '', stockUnits: '-1' }],
        ['price', { price: '-1' }],
        ['price', { price: '0' }],
        ['price', { price: '1,001' }],
        ['stockUnits', { stockUnits: '-1', saleUnits: '-1' }],
        ['stockUnits', { stockUnits: '1.5' }],
        ['saleUnits', { saleUnits: '-1' }],
        ['saleUnits', { saleUnits: '5' }],
        ['photo', { photo }],
        ['photo', { photo: new File([], 'vacia.png', { type: 'image/png' }) }],
        [shop === 'noctiva' ? 'stockUnits' : 'photo', { photo, stockUnits: '-1' }],
      ];
      for (const [field, overrides] of cases) {
        const result = await post(overrides);
        assert.equal(result.status, 422, field);
        const payload = await result.json();
        assert.equal(payload.field, field, JSON.stringify(payload));
        assert.ok(payload.error);
        assert.deepEqual(Object.keys(payload).sort(), ['error', 'field']);
      }
      const invalid = await post({ price: 'no válido', name: 'Borrador <seguro>' }, false);
      const html = await invalid.text();
      assert.equal(invalid.status, 422);
      assert.match(
        html,
        /id="price"[^>]+value="no válido"[^>]+data-product-error-focus[^>]+autofocus/,
      );
      assert.match(html, /name="name"[^>]+value="Borrador &lt;seguro&gt;"/);
      assert.match(html, new RegExp('value="' + category + '" selected'));
      assert.match(html, /name="stockUnits"[^>]+value="4"/);
      const tooLarge = await post({
        photo: new File([new Uint8Array(1_600_000)], 'grande.png', { type: 'image/png' }),
      });
      assert.equal(tooLarge.status, 413);
      assert.equal((await tooLarge.json()).field, 'photo');
      const forbidden = await request(path, {
        method: 'POST',
        headers: { Cookie, Origin: 'https://otro.invalid', Accept: 'application/json' },
        body: productForm(base),
      });
      assert.equal(forbidden.status, 403);
      assert.equal('field' in (await forbidden.json()), false);
    }
    assert.equal(raw.prepare('SELECT count(*) AS n FROM store_products').get().n, 0);
  } finally {
    raw.close();
  }
});
