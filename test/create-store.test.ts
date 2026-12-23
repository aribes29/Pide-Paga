import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newStore } from '../src/application/create-store.ts';

test('normaliza el nombre para la URL, sin perder acentos en la portada', () => {
  assert.deepEqual(newStore('  Café   del Sol  '), { name: 'Café del Sol', slug: 'cafe-del-sol' });
  for (const name of [' ', '🚀', 'x'.repeat(81), 'A\u0000B']) assert.equal(newStore(name), null);
});
