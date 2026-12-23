type ImageKind = 'logo' | 'cabecera' | 'producto';
export const validProductImageId = (id: unknown): id is string =>
  typeof id === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
const ttl = 30 * 60_000;
const privateSuffixes =
  /(?:^|\.)(?:localhost|local|localdomain|internal|lan|home|corp|test|invalid|example|onion|arpa)$/i;
export const validImageKind = (value: unknown): value is ImageKind =>
  value === 'logo' || value === 'cabecera' || value === 'producto';

export function candidateUrl(raw: unknown): URL {
  if (typeof raw !== 'string' || raw.length > 2000 || /[\s\u0000-\u001f]/u.test(raw.trim()))
    throw Error('URL no admitida');
  const url = new URL(raw.trim()),
    host = url.hostname.toLowerCase();
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.hash ||
    url.username ||
    url.password ||
    host.startsWith('[') ||
    host.endsWith('.') ||
    !host.includes('.') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    privateSuffixes.test(host) ||
    host.split('.').some((s) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))
  )
    throw Error('URL no admitida');
  return url;
}
export function ownCandidate(raw: unknown, source: unknown) {
  const image = candidateUrl(raw),
    page = candidateUrl(source);
  if (image.hostname.replace(/^www\./u, '') !== page.hostname.replace(/^www\./u, ''))
    throw Error('Imagen fuera de la web propia');
  return { image, page };
}
const enc = new TextEncoder();
const payload = (
  subject: string,
  kind: ImageKind,
  source: string,
  url: string,
  expiry: number,
  product?: unknown,
) =>
  enc.encode(
    JSON.stringify(
      kind === 'producto'
        ? ['onboarding-image-product-v1', subject, kind, source, url, expiry, product]
        : ['onboarding-image-v1', subject, kind, source, url, expiry],
    ),
  );
const key = (secret: string) =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');

export async function authorizeCandidate(
  secret: string,
  subject: string,
  kind: ImageKind,
  source: string,
  url: string,
  now: number,
  product?: unknown,
) {
  if (kind === 'producto' ? !validProductImageId(product) : product !== undefined)
    throw Error('Producto no valido');
  const { image, page } = ownCandidate(url, source);
  const expiry = now + ttl;
  if (!Number.isSafeInteger(expiry)) throw Error('Fecha no valida');
  const signature = await crypto.subtle.sign(
    'HMAC',
    await key(secret),
    payload(subject, kind, page.href, image.href, expiry, product),
  );
  return expiry + '.' + hex(signature);
}

export async function verifyCandidate(
  secret: string,
  subject: string,
  kind: ImageKind,
  source: string,
  url: string,
  token: unknown,
  now: number,
  product?: unknown,
) {
  if (kind === 'producto' ? !validProductImageId(product) : product !== undefined) return false;
  if (typeof token !== 'string') return false;
  const match = /^(\d{1,16})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return false;
  const expiry = Number(match[1]);
  if (!Number.isSafeInteger(expiry) || expiry <= now || expiry > now + ttl) return false;
  const { image, page } = ownCandidate(url, source);
  const signature = Uint8Array.from(match[2].match(/../g)!, (x) => parseInt(x, 16));
  return crypto.subtle.verify(
    'HMAC',
    await key(secret),
    signature,
    payload(subject, kind, page.href, image.href, expiry, product),
  );
}

// Reject massive decoded images before the browser ever receives their bytes.
export function safeImageDimensions(buffer: ArrayBuffer, mime: string): boolean {
  const b = new Uint8Array(buffer),
    dv = new DataView(buffer);
  let width = 0,
    height = 0;
  if (mime === 'image/png' && b.length >= 24) {
    width = dv.getUint32(16);
    height = dv.getUint32(20);
  } else if (mime === 'image/jpeg') {
    const sof = new Set([
      0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
    ]);
    let i = 2;
    while (i + 3 < b.length) {
      if (b[i++] !== 255) return false;
      while (i < b.length && b[i] === 255) i++;
      if (i >= b.length) return false;
      const marker = b[i++];
      if (marker === 0xda || marker === 0xd9) return false;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (i + 1 >= b.length) return false;
      const length = dv.getUint16(i);
      if (length < 2 || i + length > b.length) return false;
      if (sof.has(marker)) {
        if (length < 8) return false;
        height = dv.getUint16(i + 3);
        width = dv.getUint16(i + 5);
        break;
      }
      i += length;
    }
  } else if (mime === 'image/webp' && b.length >= 25) {
    const type = String.fromCharCode(...b.slice(12, 16));
    if (type === 'VP8X' && b.length >= 30) {
      width = 1 + b[24] + (b[25] << 8) + (b[26] << 16);
      height = 1 + b[27] + (b[28] << 8) + (b[29] << 16);
    } else if (type === 'VP8L' && b[20] === 0x2f) {
      width = 1 + b[21] + ((b[22] & 0x3f) << 8);
      height = 1 + (b[22] >> 6) + (b[23] << 2) + ((b[24] & 0x0f) << 10);
    } else if (
      type === 'VP8 ' &&
      b.length >= 30 &&
      b[23] === 0x9d &&
      b[24] === 1 &&
      b[25] === 0x2a
    ) {
      width = dv.getUint16(26, true) & 0x3fff;
      height = dv.getUint16(28, true) & 0x3fff;
    }
  }
  return width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 16_000_000;
}
