import { test } from 'node:test';
import assert from 'node:assert/strict';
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
