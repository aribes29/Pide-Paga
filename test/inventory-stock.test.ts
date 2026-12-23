import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InventoryStock, maxStockUnits } from '../src/domain/inventory-stock.ts';
import { parseStockLevels, parseStockUnits } from '../src/application/inventory.ts';

test('el dominio solo acepta enteros y unidades a la venta dentro del stock', () => {
  assert.deepEqual(InventoryStock.create(0, 0)?.toSnapshot(), { stock: 0, sale: 0 });
  assert.deepEqual(InventoryStock.create(maxStockUnits, maxStockUnits)?.toSnapshot(), {
    stock: maxStockUnits,
    sale: maxStockUnits,
  });

  for (const [stock, sale] of [
    [-1, 0],
    [1, -1],
    [1, 2],
    [1.5, 1],
    [1, 0.5],
    [Infinity, 1],
    [1, NaN],
    [maxStockUnits + 1, 0],
    [maxStockUnits, maxStockUnits + 1],
  ]) {
    assert.equal(InventoryStock.create(stock, sale), undefined);
  }

  assert.throws(() => Reflect.construct(InventoryStock, [2, 3]), RangeError);
});

test('la instancia encapsula las cantidades y las copias no alteran su estado', () => {
  const inventory = InventoryStock.create(4, 3);

  assert.ok(inventory);
  assert.equal(Reflect.set(inventory, 'stock', 0), false);
  assert.equal(Reflect.set(inventory, 'sale', 10), false);
  assert.equal(inventory.stock, 4);
  assert.equal(inventory.sale, 3);

  const snapshot = inventory.toSnapshot();
  assert.equal(Object.getPrototypeOf(snapshot), Object.prototype);
  Object.assign(snapshot, { stock: 99, sale: 98 });
  assert.deepEqual(inventory.toSnapshot(), { stock: 4, sale: 3 });
});

test('las cantidades de ajuste son números enteros positivos con límite de stock', () => {
  assert.ok(InventoryStock.isValidAdjustment(1));
  assert.ok(InventoryStock.isValidAdjustment(maxStockUnits));
  for (const quantity of [0, -1, 1.5, Infinity, NaN, maxStockUnits + 1]) {
    assert.equal(InventoryStock.isValidAdjustment(quantity), false);
  }

  assert.equal(parseStockUnits(new URLSearchParams('quantity=00012')), 12);
});

test('el contrato de niveles de formulario conserva el formato y rechaza duplicados', () => {
  const parse = (input: string) => parseStockLevels(new URLSearchParams(input));

  assert.deepEqual(parse('stockUnits=0004&saleUnits=0003'), { stock: 4, sale: 3 });
  assert.deepEqual(parse('stockUnits=0&saleUnits=0'), { stock: 0, sale: 0 });
  assert.equal(parse('stockUnits=3&saleUnits=4'), undefined);
  assert.equal(parse('stockUnits=4&saleUnits=3&saleUnits=2'), undefined);

  for (const value of ['', '-1', '1.5', '1e1', '1000000', '%201', '1%20']) {
    assert.equal(parse('stockUnits=' + value + '&saleUnits=0'), undefined);
  }

  const form = new FormData();
  form.set('stockUnits', new Blob(['5']), 'stock.txt');
  form.set('saleUnits', '1');
  assert.equal(parseStockLevels(form), undefined);
});

test('alta vacía y control de concurrencia anterior mantienen los contratos actuales', () => {
  const empty = new URLSearchParams();
  assert.equal(parseStockLevels(empty), undefined);
  assert.deepEqual(parseStockLevels(empty, { allowEmpty: true }), { stock: 0, sale: 0 });
  assert.deepEqual(
    parseStockLevels(new URLSearchParams('stockUnits=4&saleUnits='), { allowEmpty: true }),
    { stock: 4, sale: 0 },
  );
  assert.equal(
    parseStockLevels(new URLSearchParams('stockUnits=&saleUnits=1'), { allowEmpty: true }),
    undefined,
  );
  assert.equal(
    parseStockLevels(new URLSearchParams('stockUnits=&stockUnits=&saleUnits='), {
      allowEmpty: true,
    }),
    undefined,
  );

  const previous = new URLSearchParams('stockUnits=1&saleUnits=0&previousStock=4&previousSale=3');
  assert.deepEqual(parseStockLevels(previous, { previous: true }), { stock: 4, sale: 3 });
  assert.equal(
    parseStockLevels(new URLSearchParams('previousStock=4&previousSale=5'), { previous: true }),
    undefined,
  );
});
