import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as worker from '../dist/server/index.js';

test('Worker entry point exports only handlers and callable named exports', () => {
  assert.equal(typeof worker.default.fetch, 'function');
  for (const [name, value] of Object.entries(worker)) {
    if (name !== 'default') assert.equal(typeof value, 'function', name);
  }
});
