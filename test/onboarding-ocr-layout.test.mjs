import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractCandidates } from '../src/onboarding/ocr-candidates.mjs';
import {
  interpretarImagen,
  regionesDescripcion,
  regionesCategoria,
  categoriaEnRecorte,
} from '../src/onboarding/ocr-interpretar.mjs';

const word = (text, x, y, width = 40, height = 12) => ({ text, x, y, width, height });
const line = (...words) => ({ text: words.map((w) => w.text).join(' '), words });

test('graphic menu OCR separates a split heading and ignores far-right decoration, not a second amount', () => {
  const geometry = {
    ancho: 600,
    alto: 400,
    lineas: [
      line(word('CHEF’S', 20, 10, 75, 25)),
      line(word('Special', 21, 33, 45, 17)),
      line(word('Salmon', 20, 70, 50), word('$16', 140, 70, 24), word('f', 210, 72, 3, 2)),
      line(word('Rice', 20, 105, 30), word('$13', 140, 105, 24), word('XL', 165, 105, 10)),
      line(word('Steak', 20, 130, 45), word('$18', 140, 130, 24), word('$20', 210, 130, 24)),
      line(word('APPETIZERS', 20, 175, 95, 20)),
      line(word('Bread', 20, 205, 40), word('$5', 140, 205, 20)),
    ],
  };
  const { productos } = interpretarImagen(geometry, 'menu.jpg');
  assert.deepEqual(
    productos.map((p) => [p.nombre, p.precioOriginal, p.categoria, p.verificar]),
    [
      ['Salmon', '$16', "Chef's Special", true],
      ['Bread', '$5', 'Appetizers', true],
    ],
  );
  assert.ok(productos[0].posiciones[0].w * geometry.ancho < 200);
});

test('small-description regions respect row, heading, column and actual price baseline', () => {
  const geometry = {
    ancho: 600,
    alto: 300,
    lineas: [
      line(word('DESSERTS', 20, 10, 100, 20)),
      line(word('Cake', 20, 40, 45, 28), word('€6', 140, 43, 20, 13)),
      line(word('Fruit', 20, 90, 45, 12), word('€4', 140, 90, 20, 12)),
      line(word('Beverages', 20, 130, 90, 20)),
      line(word('Juice', 20, 160, 40, 12), word('€3', 140, 160, 20, 12)),
    ],
  };
  const { productos } = interpretarImagen(geometry, 'menu.jpg');
  const regions = regionesDescripcion(geometry, productos);
  assert.equal(regions.length, 3);
  assert.equal(regions[0].index, 0);
  assert.equal(regions[0].y, 57);
  assert.ok(regions[0].y + regions[0].height < 90);
  assert.ok(regions[1].y + regions[1].height < 130);
  assert.ok(
    regions.every((r) => r.x >= 0 && r.x + r.width < 200 && r.y + r.height <= geometry.alto),
  );
  assert.ok(productos.every((p) => !p.descripcion && p.verificar));
});

test('cropped heading accepts split glyphs only from the known category vocabulary, rejects ambiguity', () => {
  const chef = line(word('CHEF', 20, 10, 75, 25), word('S', 98, 12, 13, 22));
  const spec = line(word('Specia', 21, 33, 45, 17), word('L', 68, 35, 10, 15));
  assert.equal(categoriaEnRecorte([chef, spec]), "Chef's Special");
  assert.equal(
    categoriaEnRecorte([line(word("CHEF'S Specia L", 20, 10, 120, 23))]),
    "Chef's Special",
  );
  assert.equal(categoriaEnRecorte([chef, spec, line(word('DESSERTS', 20, 75, 110, 24))]), null);
  assert.equal(
    categoriaEnRecorte([
      line(word('CHEERS', 20, 10, 100, 24)),
      line(word('Mystery', 20, 35, 80, 20)),
    ]),
    null,
  );
  assert.equal(categoriaEnRecorte([]), null);
});

test('missing categories only regroup adjacent same-column rows; never cross another heading', () => {
  const anchors = (x, y, categoria = '') => ({
    categoria,
    posiciones: [{ x: x / 600, y: y / 400, w: 150 / 600, h: 12 / 400 }],
  });
  const productos = [
    anchors(20, 100),
    anchors(20, 160),
    anchors(20, 220),
    anchors(320, 130),
    anchors(20, 300, 'Beverages'),
  ];
  let regions = regionesCategoria({ ancho: 600, alto: 400, lineas: [] }, productos);
  assert.deepEqual(
    regions.map((r) => r.indices),
    [[0, 1, 2], [3]],
  );
  assert.ok(regions[0].y + regions[0].height < 100);
  assert.ok(regions[1].x > 200);
  regions = regionesCategoria(
    { ancho: 600, alto: 400, lineas: [line(word('Otra sección', 20, 185, 120, 22))] },
    productos,
  );
  assert.deepEqual(
    regions.map((r) => r.indices),
    [[0, 1], [3], [2]],
  );
});

const readOCR = (lines, text = lines.map((row) => row.text).join('\n')) =>
  extractCandidates(lines, text, 600, 400, 'menu.png');

test('OCR omits only raw doubts about geometrically associated names, prices and descriptions', () => {
  const reading = readOCR([
    line(word('Sopa', 20, 35), word('€5', 140, 35, 20)),
    line(word('Verduras de temporada', 20, 49, 100, 10)),
    line(word('Pasta', 20, 100), word('€8', 140, 100, 20)),
    line(word('Tarta', 20, 140)),
    line(word('€6', 140, 140, 20)),
    line(word('Chocolate negro', 20, 154, 90, 10)),
    line(word('Nombre: Tienda Demo', 320, 140, 120)),
    line(word('Dato desconocido', 320, 160, 100)),
    line(word('Recogida: quizás', 320, 180, 120)),
    line(word('Lunes: 10:00–12:00', 320, 200, 130)),
    line(word('Lunes: 14:00–18:00', 320, 220, 130)),
  ]);
  assert.deepEqual(
    reading.productos.map((p) => [p.nombre, p.precioOriginal, p.descripcion]),
    [
      ['Sopa', '€5', 'Verduras de temporada'],
      ['Pasta', '€8', ''],
      ['Tarta', '€6', 'Chocolate negro'],
    ],
  );
  assert.equal(reading.tienda.nombre, 'Tienda Demo');
  assert.equal(reading.servicio.recogida, null);
  assert.deepEqual(reading.horarioConflictos, [0]);
  assert.ok(reading.dudas.some((d) => d.startsWith('Horario contradictorio para Lunes')));
  assert.ok(reading.dudas.includes('Dato desconocido'));
  assert.ok(reading.dudas.includes('Recogida: quizás'));
  assert.ok(reading.dudas.some((d) => d.startsWith('Revisa los nombres y los precios de ')));
  for (const resolved of ['Verduras de temporada', 'Tarta', '€6', 'Chocolate negro'])
    assert.ok(!reading.dudas.includes(resolved), resolved);
  assert.ok(reading.productos.every((p) => p.verificar && p.origenImagen));
});

test('OCR retains a duplicate unassociated line and doubt if geometry or text counts differ', () => {
  const consumed = [
    line(word('Sopa', 20, 35), word('€5', 140, 35, 20)),
    line(word('Verduras de temporada', 20, 49, 100, 10)),
  ];
  const repeated = line(word('Verduras de temporada', 320, 160, 100, 10));
  assert.ok(readOCR([...consumed, repeated]).dudas.includes(repeated.text));
  assert.ok(
    readOCR(consumed, 'Sopa €5\nVerduras de temporada\nVerduras de temporada').dudas.includes(
      repeated.text,
    ),
  );
  assert.ok(
    readOCR([...consumed, repeated], 'Sopa €5\nVerduras de temporada').dudas.includes(
      repeated.text,
    ),
  );
});

test('OCR never hides malformed price or labelled metadata doubts even if geometry associates them', () => {
  const reading = readOCR([
    line(word('Sopa', 20, 35), word('-5 €', 140, 35, 24)),
    line(word('Parking: privado', 20, 49, 100, 10)),
    line(word('Pasta 5–6 €', 20, 100, 120)),
    line(word('Tarta', 20, 150), word('€3', 140, 150, 20), word('f', 210, 152, 3, 2)),
  ]);
  assert.ok(
    reading.productos.some((p) => p.nombre === 'Sopa' && p.descripcion === 'Parking: privado'),
  );
  for (const unresolved of ['Sopa -5 €', 'Parking: privado', 'Pasta 5–6 €', 'Tarta €3 f'])
    assert.ok(reading.dudas.includes(unresolved), unresolved);
});

test('OCR consumes each part of a split heading and description, preserving joined text', () => {
  const reading = readOCR([
    line(word('CHEF’S', 20, 10, 75, 25)),
    line(word('Special', 21, 33, 45, 17)),
    line(word('Sopa', 20, 70), word('€5', 140, 70, 20)),
    line(word('Verduras de tempo-', 20, 84, 100, 10)),
    line(word('rada', 20, 96, 40, 10)),
  ]);
  assert.equal(reading.productos[0].categoria, "Chef's Special");
  assert.equal(reading.productos[0].descripcion, 'Verduras de temporada');
  for (const resolved of ['CHEF’S', 'Special', 'Verduras de tempo-', 'rada'])
    assert.ok(!reading.dudas.includes(resolved), resolved);
});

test('OCR suppression before the doubt cap preserves later unresolved text', () => {
  const lines = Array.from({ length: 61 }, (_, i) => [
    line(word('Sopa', 20, i * 40 + 10), word('€5', 140, i * 40 + 10, 20)),
    line(word('Verduras de temporada', 20, i * 40 + 24, 100, 10)),
  ]).flat();
  lines.push(line(word('Dato desconocido', 320, 10, 120)));
  const reading = extractCandidates(
    lines,
    lines.map((row) => row.text).join('\n'),
    600,
    3000,
    'menu.png',
  );
  assert.equal(reading.productos.length, 61);
  assert.ok(reading.dudas.includes('Dato desconocido'));
  assert.ok(!reading.dudas.includes('Verduras de temporada'));
});
