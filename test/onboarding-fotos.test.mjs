import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localizarFotos,
  combinarRecortes,
  sugerenciasParaFoto,
} from '../src/onboarding/fotos-carta.mjs';

test('El detector separa dos zonas fotográficas del fondo incluso con un detalle decorativo', () => {
  const width = 300;
  const height = 460;
  const data = new Uint8ClampedArray(width * height * 4).fill(244);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i + 3] = 255;
      if (x >= 165 && x <= 250 && ((y >= 70 && y <= 158) || (y >= 285 && y <= 360))) {
        const tono = (x * 73 + y * 31) % 161;
        data.set([242, tono, (tono + 59) % 131, 255], i);
      }
      if (x >= 10 && x <= 85 && y >= 220 && y <= 310) data.set([20, 85, 42, 255], i);
    }
  }
  const zonas = localizarFotos({ width, height, data });
  assert.equal(zonas.length, 2);
  assert.ok(zonas.every((zona) => zona.x > 0.48));
  assert.ok(zonas[0].y < 0.25 && zonas[1].y > 0.51);
});

test('Agrupa el detalle repetido de otra foto y conserva fotos distintas de una sola página', () => {
  const foto = (fuente, v, parcial, superficie) => ({
    fuente,
    huella: Array(300).fill(v),
    parcial,
    superficie,
    y: 0,
    aspecto: 1.1,
    referencias: [{ fuente }],
  });
  const salida = combinarRecortes([
    foto('detalle.jpg', 115, true, 200),
    foto('carta.jpg', 90, false, 300),
    foto('carta.jpg', 95, false, 250),
  ]);
  assert.equal(salida.length, 2);
  assert.equal(salida[0].fuente, 'carta.jpg');
  const repetida = salida.find((x) => x.referencias.length === 2);
  assert.deepEqual(
    repetida.referencias.map((x) => x.fuente),
    ['carta.jpg', 'detalle.jpg'],
  );
});

test('Ordena primero un nombre junto a la foto y deja fuera platos de otras páginas o secciones', () => {
  const fuente = 'carta.jpg';
  const foto = { fuente, x: 0.6, y: 0.5, w: 0.25, h: 0.15, pies: ['Limonada natural'] };
  const plato = (nombre, y, origen = fuente) => ({
    nombre,
    posiciones: [{ fuente: origen, x: 0.31, y, w: 0.27, h: 0.02 }],
  });
  const resultado = sugerenciasParaFoto(foto, [
    plato('Mojito', 0.57),
    plato('Ensalada', 0.15),
    plato('Otro plato', 0.56, 'otra.jpg'),
    plato('Limonada natural', 0.64),
  ]);
  assert.deepEqual(
    resultado.map((x) => [x.producto.nombre, x.indicio]),
    [
      ['Limonada natural', 'pie'],
      ['Mojito', 'posición'],
    ],
  );
});
