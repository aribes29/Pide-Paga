import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authorizeCandidate,
  verifyCandidate,
  safeImageDimensions,
  ownCandidate,
} from '../src/onboarding/web-identity.ts';
import { photo } from './shop-fixture.mjs';

const key = 'a'.repeat(64),
  page = 'https://merchant.example.org/menu',
  logo = 'https://merchant.example.org/logo.png';
test('capability is valid only for the exact account, role, source, image and lifetime', async () => {
  const token = await authorizeCandidate(key, 'owner', 'logo', page, logo, 1000);
  assert.equal(await verifyCandidate(key, 'owner', 'logo', page, logo, token, 1001), true);
  assert.equal(await verifyCandidate(key, 'other', 'logo', page, logo, token, 1001), false);
  assert.equal(await verifyCandidate(key, 'owner', 'cabecera', page, logo, token, 1001), false);
  assert.equal(
    await verifyCandidate(key, 'owner', 'logo', page + '/other', logo, token, 1001),
    false,
  );
  assert.equal(
    await verifyCandidate(key, 'owner', 'logo', page, logo + '?other', token, 1001),
    false,
  );
  assert.equal(
    await verifyCandidate(key, 'owner', 'logo', page, logo, token, 1000 + 30 * 60_000),
    false,
  );
  assert.throws(() => ownCandidate('https://other.example.org/logo.png', page));
  assert.throws(() => ownCandidate('https://127.0.0.1/logo.png', 'https://127.0.0.1/menu'));
});
test('product image token is inseparable from exact product identity', async () => {
  const product = crypto.randomUUID(),
    other = crypto.randomUUID();
  await assert.rejects(authorizeCandidate(key, 'owner', 'producto', page, logo, 1000));
  const token = await authorizeCandidate(key, 'owner', 'producto', page, logo, 1000, product);
  assert.equal(
    await verifyCandidate(key, 'owner', 'producto', page, logo, token, 1001, product),
    true,
  );
  assert.equal(
    await verifyCandidate(key, 'owner', 'producto', page, logo, token, 1001, other),
    false,
  );
  assert.equal(await verifyCandidate(key, 'owner', 'producto', page, logo, token, 1001), false);
  assert.equal(await verifyCandidate(key, 'owner', 'logo', page, logo, token, 1001), false);
});
test('image dimensions reject oversized and malformed rasters before browser decode', () => {
  const png = Uint8Array.from(photo);
  assert.equal(safeImageDimensions(png.buffer, 'image/png'), true);
  new DataView(png.buffer).setUint32(16, 100_000);
  assert.equal(safeImageDimensions(png.buffer, 'image/png'), false);
  assert.equal(safeImageDimensions(new ArrayBuffer(4), 'image/jpeg'), false);
  assert.equal(safeImageDimensions(new ArrayBuffer(4), 'image/webp'), false);
});
