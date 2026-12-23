import qrcode from 'qrcode-generator';

const QUIET_ZONE = 4;
const MAX_URL_LENGTH = 512;

function encode(url: string) {
  if (
    typeof url !== 'string' ||
    url.length > MAX_URL_LENGTH ||
    /[\s\u0000-\u001f\u007f]/u.test(url)
  ) {
    throw new Error('Dirección QR no válida.');
  }
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'https:' ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    !/^https:\/\//iu.test(url) ||
    /[^\u0021-\u007e]/u.test(parsed.href) ||
    parsed.href.length > MAX_URL_LENGTH
  ) {
    throw new Error('Dirección QR no válida.');
  }
  // URLs produced by the parser are ASCII; encode the canonical URL byte for byte.
  const qr = qrcode(0, 'M');
  qr.addData(parsed.href, 'Byte');
  qr.make();
  return qr;
}

/** Printable standalone vector download. Only numeric geometry enters the SVG. */
export function qrSvg(url: string): string {
  const qr = encode(url);
  const count = qr.getModuleCount();
  const size = count + QUIET_ZONE * 2;
  const path: string[] = [];
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; ) {
      if (!qr.isDark(y, x)) {
        x++;
        continue;
      }
      const start = x++;
      while (x < count && qr.isDark(y, x)) x++;
      const width = x - start;
      path.push(`M${start + QUIET_ZONE} ${y + QUIET_ZONE}h${width}v1h-${width}z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 8}" height="${size * 8}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Código QR" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path fill="#000" d="${path.join('')}"/></svg>`;
}

function pngChunk(type: 'IHDR' | 'IDAT' | 'IEND', data: Uint8Array) {
  const block = new Uint8Array(data.length + 12);
  const fields = new DataView(block.buffer);
  fields.setUint32(0, data.length);
  block.set(new TextEncoder().encode(type), 4);
  block.set(data, 8);
  let crc = 0xffffffff;
  for (const byte of block.subarray(4, -4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  fields.setUint32(block.length - 4, crc ^ 0xffffffff);
  return block;
}

/** Opaque black-and-white raster for the poster and browser print compositor. */
export async function qrPng(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const qr = encode(url);
  const scale = 8;
  const modules = qr.getModuleCount();
  const width = (modules + 2 * QUIET_ZONE) * scale;
  const stride = 1 + width; // filter byte followed by opaque, 8-bit grayscale pixels
  const pixels = new Uint8Array(stride * width);
  const row = new Uint8Array(stride);
  for (let y = 0; y < width / scale; y++) {
    row.fill(255, 1);
    const moduleY = y - QUIET_ZONE;
    if (moduleY >= 0 && moduleY < modules) {
      for (let x = 0; x < modules; x++) {
        const col = 1 + (x + QUIET_ZONE) * scale;
        if (qr.isDark(moduleY, x)) row.fill(0, col, col + scale);
      }
    }
    for (let copy = 0; copy < scale; copy++) pixels.set(row, (y * scale + copy) * stride);
  }
  const header = new Uint8Array(13);
  const fields = new DataView(header.buffer);
  fields.setUint32(0, width);
  fields.setUint32(4, width);
  header[8] = 8; // grayscale, no alpha, no interlacing
  const compressed = new Blob([pixels]).stream().pipeThrough(new CompressionStream('deflate'));
  const data = new Uint8Array(await new Response(compressed).arrayBuffer());
  const png = new Blob([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk('IHDR', header),
    pngChunk('IDAT', data),
    pngChunk('IEND', new Uint8Array()),
  ]);
  return new Uint8Array(await png.arrayBuffer());
}
