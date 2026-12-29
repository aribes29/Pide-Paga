import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerTexto, ejemplo } from '../src/onboarding/texto.mjs';
import { combinar, estadosPublicacion } from '../src/onboarding/catalogo.mjs';

test('carta pegada natural: nombre y dos categorías con precios decimales sin moneda', () => {
  const reading = leerTexto(
    'Comercio: Tita luisa\nEntrantes\nPan con queso 3.5\nPostres\nFlan 6.5',
    'Texto pegado',
  );
  assert.equal(reading.tienda.nombre, 'Tita luisa');
  assert.deepEqual(
    reading.productos.map((p) => [p.nombre, p.categoria, p.precio, p.precioOriginal, p.verificar]),
    [
      ['Pan con queso', 'Entrantes', '3.5', '3.5', true],
      ['Flan', 'Postres', '6.5', '6.5', true],
    ],
  );
  assert.deepEqual(reading.dudas, []);
  assert.ok(estadosPublicacion(combinar([reading]).productos).every((p) => !p.valid));
});
test('compatible con carta estructurada, extras y descripciones', () => {
  const r = leerTexto(ejemplo, 'Texto pegado');
  assert.equal(r.tienda.nombre, 'Gelateria de la Plaça');
  assert.equal(r.productos.length, 4);
  assert.equal(r.productos[0].descripcion, 'Leche, nata y azúcar');
  assert.equal(r.productos[0].verificar, false);
  assert.equal(r.extrasGlobales[0].precio, '0,70');
});
test('los encabezados explícitos conservan categorías y los datos dudosos no inventan platos', () => {
  const r = leerTexto(
    'Tienda: Prueba\nCategoría: Especialidades\nAgua 2,50 €\nBebida USD 8.50\nHorario desconocido\nSin importe\nFlan 6',
    'Texto pegado',
  );
  assert.deepEqual(
    r.productos.map((p) => [p.nombre, p.precio, p.categoria, p.verificar]),
    [['Agua', '2,50', 'Especialidades', false]],
  );
  assert.equal(r.dudas.length, 4);
});
test('no convierte importes negativos, rangos ni extras de moneda desconocida en precios definitivos', () => {
  const r = leerTexto(
    'Entrantes\nSopa -3.50\nPlato 3.50 - 4.50\nExtra: Salsa 0.5\nAgua 2,00 €',
    'Texto pegado',
  );
  assert.deepEqual(
    r.productos.map((p) => p.nombre),
    ['Agua'],
  );
  assert.deepEqual(r.extrasGlobales, []);
  assert.equal(r.dudas.length, 3);
});

test('respeta saltos de línea de texto pegado desde otros sistemas', () => {
  for (const newline of ['\r\n', '\r', '\u2028', '\u2029']) {
    const input = [
      'Comercio: Tita luisa',
      'Entrantes',
      'Pan con queso 3.5',
      'Postres',
      'Flan 6.5',
    ].join(newline);
    const result = leerTexto(input, 'Texto pegado');
    assert.equal(result.tienda.nombre, 'Tita luisa');
    assert.deepEqual(
      result.productos.map((p) => [p.nombre, p.categoria, p.precio]),
      [
        ['Pan con queso', 'Entrantes', '3.5'],
        ['Flan', 'Postres', '6.5'],
      ],
    );
  }
});

test('los encabezados del chef se reconocen explícitamente entre categorías, no se hereda la anterior', () => {
  for (const heading of [
    "Chef's Special",
    'Chef’s Special',
    'CHEFS SPECIALS',
    'Especialidades del chef',
  ]) {
    const input = [
      'Entrantes',
      'Pan 3.5',
      heading,
      'Salmón 16.00',
      'Risotto 13.00',
      'Solomillo 18.00',
      'Principales',
      'Pasta 12.00',
      'Bebidas',
      'Agua 2.00',
    ].join('\n');
    const result = leerTexto(input, 'Texto pegado');
    assert.deepEqual(
      result.productos.map((p) => p.categoria),
      ['Entrantes', heading, heading, heading, 'Principales', 'Bebidas'],
    );
    assert.ok(result.productos.every((p) => p.verificar));
  }
});
