import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateProduct } from '../src/application/product.ts';
import { productForm } from './shop-fixture.mjs';

test('interpreta coma decimal y guarda cantidades y precios con enteros', async () => {
  const result = await validateProduct(
    productForm({ quantity: '0,250', unit: 'kg', price: '3,50' }),
  );
  assert.ok('product' in result);
  assert.equal(result.product.quantityMilli, 250);
  assert.equal(result.product.priceCents, 350);
});
test('rechaza unidades fraccionarias, cantidades vacías y campos repetidos', async () => {
  assert.ok('error' in (await validateProduct(productForm({ quantity: '1,25', unit: 'ud' }))));
  assert.ok('error' in (await validateProduct(productForm({ quantity: '0' }))));
  const form = productForm();
  form.append('name', 'Duplicado');
  assert.ok('error' in (await validateProduct(form)));
});
