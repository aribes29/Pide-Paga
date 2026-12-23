import assert from 'node:assert/strict';
import test from 'node:test';
import jsQR from 'jsqr';
import { inflateSync } from 'node:zlib';
import { qrPng, qrSvg } from '../src/qr.ts';

/** Rasterize the emitted row geometry to test the SVG path and decoding together. */
function readCode(svg, scale = 6) {
  const size = Number(svg.match(/viewBox="0 0 (\d+) \1"/)?.[1]);
  assert.ok(size > 0);
  assert.ok(svg.includes(`<rect width="${size}" height="${size}" fill="#fff"/>`));
  const path = svg.match(/<path fill="#000" d="([^"]+)"\/>/)?.[1];
  assert.ok(path);
  const runs = /M(\d+) (\d+)h(\d+)v1h-\3z/g;
  assert.equal(path.replace(runs, ''), '');
  const width = size * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (const [, xx, yy, length] of path.matchAll(runs)) {
    const x = Number(xx),
      y = Number(yy),
      count = Number(length);
    assert.ok(x >= 4 && y >= 4 && x + count <= size - 4 && y < size - 4, 'four-module quiet zone');
    for (let row = y * scale; row < (y + 1) * scale; row++) {
      for (let column = x * scale; column < (x + count) * scale; column++) {
        const offset = (row * width + column) * 4;
        pixels.fill(0, offset, offset + 3);
      }
    }
  }
  return jsQR(pixels, width, width, { inversionAttempts: 'dontInvert' })?.data;
}

test('el QR imprimible se decodifica de forma independiente al enlace completo de la mesa', () => {
  const url = 'https://pide-paga.example/cliente/tiendas/brasa-barrio/mesa/M1?ref=tarde';
  assert.equal(readCode(qrSvg(url)), url);
});

test('la URL internacional se canoniza y texto no confiable no aparece en el SVG', () => {
  const url = 'https://brásas.example/menú?note="><script>';
  const svg = qrSvg(url);
  assert.equal(readCode(svg), new URL(url).href);
  assert.ok(!svg.includes('<script>') && !svg.includes('https://br'));
});

test('solo acepta destinos HTTPS sin credenciales y acota el tamaño', () => {
  for (const url of [
    'http://example.test/mesa/1',
    'javascript:alert(1)',
    '/mesa/1',
    'https:example.test/mesa',
    'https://user:pass@example.test',
    ' https://example.test/',
    'https://example.test/\nmesa',
    'https://example.test/' + 'a'.repeat(513),
  ])
    assert.throws(() => qrSvg(url));
});

test('el PNG de impresión es opaco, blanco y negro, y conserva el destino', async () => {
  const url =
    'https://pide-paga.example/comprar/noctiva?punto=8018ce19-4b79-4c0c-819d-047549e81dad';
  const png = Buffer.from(await qrPng(url));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  const width = png.readUInt32BE(16);
  assert.equal(png.readUInt32BE(20), width);
  assert.deepEqual([...png.subarray(24, 29)], [8, 0, 0, 0, 0]); // opaque grayscale
  assert.equal(png.toString('ascii', 37, 41), 'IDAT');
  const raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  assert.equal(raw.length, width * (width + 1));
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < width; y++) {
    assert.equal(raw[y * (width + 1)], 0);
    for (let x = 0; x < width; x++) {
      const color = raw[y * (width + 1) + x + 1];
      assert.ok(color === 0 || color === 255);
      if (Math.min(x, y, width - 1 - x, width - 1 - y) < 32) assert.equal(color, 255);
      const offset = (y * width + x) * 4;
      rgba.fill(color, offset, offset + 3);
    }
  }
  assert.equal(jsQR(rgba, width, width, { inversionAttempts: 'dontInvert' })?.data, url);
});
