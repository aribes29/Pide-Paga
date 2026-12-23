import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { photo } from './shop-fixture.mjs';
test('la migración preserva los datos y la foto de un producto anterior', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON;');
  const apply = (name) =>
    db.exec(readFileSync(new URL('../drizzle/' + name + '.sql', import.meta.url), 'utf8'));
  apply('0001_noctiva_auth');
  apply('0003_store_products');
  db.prepare(
    "INSERT INTO store_products VALUES ('old','noctiva','Original','Descripción','Leche',250000,'g',350,?,'image/png',1)",
  ).run(photo);
  const before = db.prepare('SELECT * FROM store_products').get();
  apply('0004_optional_product_fields');
  assert.deepEqual(db.prepare('SELECT * FROM store_products').get(), before);
  apply('0005_store_products_trash');
  const { deleted_at, ...after } = db.prepare('SELECT * FROM store_products').get();
  assert.equal(deleted_at, null);
  assert.deepEqual(after, { ...before });
  apply('0006_store_product_stock');
  const {
    stock_units,
    deleted_at: afterTrash,
    ...product
  } = db.prepare('SELECT * FROM store_products').get();
  assert.equal(stock_units, 0);
  assert.equal(afterTrash, null);
  assert.deepEqual(product, { ...before });
  db.exec('UPDATE store_products SET stock_units = 8');
  apply('0007_store_product_sale_units');
  const {
    sale_units,
    stock_units: existingStock,
    deleted_at: existingTrash,
    ...afterSale
  } = db.prepare('SELECT * FROM store_products').get();
  assert.equal(sale_units, 0);
  assert.equal(existingStock, 8);
  assert.equal(existingTrash, null);
  assert.deepEqual(afterSale, { ...before });
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.close();
});
