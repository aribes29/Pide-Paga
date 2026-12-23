import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStockUnits } from '../src/application/inventory.ts';

test('la cantidad de stock requiere un único entero positivo dentro del límite', () => {
  const units = (value: string) => parseStockUnits(new URLSearchParams({ quantity: value }));
  assert.equal(units('1'), 1);
  assert.equal(units('00012'), 12);
  assert.equal(units('999999'), 999999);
  for (const value of ['', '0', '-1', '1.5', '1e2', ' 1', '1000000'])
    assert.equal(units(value), undefined, value);
  assert.equal(parseStockUnits(new URLSearchParams('quantity=1&quantity=2')), undefined);
  assert.equal(parseStockUnits(new URLSearchParams()), undefined);
});
