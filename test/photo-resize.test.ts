import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPhoto, preparePhoto } from '../src/photo-resize.ts';

test('ajusta el lado mayor sin recortar ni ampliar la foto', () => {
  assert.deepEqual(fitPhoto(4000, 3000, 1600), [1600, 1200]);
  assert.deepEqual(fitPhoto(3000, 4000, 1600), [1200, 1600]);
  assert.deepEqual(fitPhoto(800, 600, 1600), [800, 600]);
});

test('una foto pequeña se conserva y un formato no permitido se rechaza', async () => {
  const small = new File(['fixture'], 'foto.jpg', { type: 'image/jpeg' });
  assert.equal(await preparePhoto(small), small);
  await assert.rejects(
    preparePhoto(new File(['fixture'], 'foto.svg', { type: 'image/svg+xml' })),
    /JPEG, PNG o WebP/,
  );
});
