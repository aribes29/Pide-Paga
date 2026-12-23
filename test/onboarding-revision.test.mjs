import test from 'node:test';
import assert from 'node:assert/strict';
import { incidenciasProductos } from '../src/onboarding/revision.mjs';
test('revision marks invalid prices, duplicates and records to check', () => {
  const rows = [
    { nombre: 'Cafe', categoria: 'Bebidas', precio: '2,75', verificar: true },
    { nombre: 'Caf\u00e9', categoria: 'bebidas', precio: '0' },
    { nombre: 'Agua', categoria: 'Bebidas', precio: '2,01' },
    { nombre: '', categoria: 'Postres', precio: '10' },
  ];
  assert.deepEqual(incidenciasProductos(rows), [
    { sinPrecio: false, duplicado: true, revisar: true },
    { sinPrecio: true, duplicado: true, revisar: false },
    { sinPrecio: false, duplicado: false, revisar: false },
    { sinPrecio: true, duplicado: false, revisar: false },
  ]);
});
