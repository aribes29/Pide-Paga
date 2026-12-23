import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CartVariant } from '../src/domain/cart-variant.ts';
import {
  CartChanges,
  parseCartChange,
  type CartChangePorts,
} from '../src/application/cart-changes.ts';
import { parseStockUnits } from '../src/application/inventory.ts';

test('la variante identifica la misma selección independientemente del orden y no modifica la entrada', () => {
  const extras = ['z', 'a', 'extra_2'];
  const variant = CartVariant.fromSelection(extras);
  assert.ok(variant);
  assert.equal(variant.key, '["a","extra_2","z"]');
  assert.deepEqual(variant.extras, ['a', 'extra_2', 'z']);
  assert.deepEqual(extras, ['z', 'a', 'extra_2']);
  extras.push('b');
  assert.equal(variant.key, '["a","extra_2","z"]');
  assert.equal(CartVariant.fromSelection([])?.key, '[]');
  assert.equal(CartVariant.fromSelection(['a', 'a']), null);
  assert.equal(CartVariant.fromSelection(['a', 'B']), null);
  assert.equal(CartVariant.fromSelection(['a'.repeat(33)]), null);
  assert.equal(CartVariant.fromSelection(Array.from({ length: 9 }, (_, i) => String(i))), null);
  assert.ok(CartVariant.fromSelection(Array.from({ length: 8 }, (_, i) => String(i))));
});

test('la clave de una línea debe ser JSON canónico exacto, no se normaliza al recibirla', () => {
  for (const bad of [
    '',
    'null',
    '{}',
    '["b","a"]',
    '["a","a"]',
    '[ "a" ]',
    '["A"]',
    '[1]',
    '["\\u0061"]',
    'x'.repeat(301),
  ])
    assert.equal(CartVariant.fromKey(bad), null, bad);
  assert.deepEqual(CartVariant.fromKey('["a","b"]')?.extras, ['a', 'b']);
  assert.equal(CartVariant.fromKey('[]')?.key, '[]');
});

test('los campos de ajuste y restauración mantienen formatos distintos de una nueva cantidad', () => {
  assert.equal(parseCartChange(new URLSearchParams(), 'quitar')?.variant.key, '[]');
  assert.equal(parseCartChange(new URLSearchParams('variant=[]&variant=[]'), 'quitar'), undefined);
  assert.equal(parseCartChange(new URLSearchParams('variant=["b","a"]'), 'quitar'), undefined);
  assert.equal(parseCartChange(new URLSearchParams('actual=01&paso=1'), 'ajustar'), undefined);
  assert.equal(
    parseCartChange(new URLSearchParams('actual=1&paso=1&paso=1'), 'ajustar'),
    undefined,
  );
  assert.equal(parseCartChange(new URLSearchParams('actual=1&paso=2'), 'ajustar'), undefined);
  assert.equal(
    parseCartChange(new URLSearchParams('actual=1000000&paso=-1'), 'ajustar'),
    undefined,
  );
  assert.equal(parseCartChange(new URLSearchParams('cantidad=0'), 'deshacer'), undefined);
  assert.equal(parseCartChange(new URLSearchParams('cantidad=01'), 'deshacer'), undefined);
  assert.equal(
    parseCartChange(new URLSearchParams('cantidad=1&cantidad=1'), 'deshacer'),
    undefined,
  );
  const adjust = parseCartChange(new URLSearchParams('actual=999999&paso=-1'), 'ajustar');
  assert.equal(adjust?.action, 'ajustar');
  if (adjust?.action === 'ajustar') {
    assert.equal(adjust.expected, 999999);
    assert.equal(adjust.step, -1);
  }
  assert.equal(
    parseCartChange(new URLSearchParams('cantidad=999999'), 'deshacer')?.action,
    'deshacer',
  );
  assert.equal(parseStockUnits(new URLSearchParams('quantity=01')), 1);
});

const scope = {
  session: 'fixture-session',
  slug: 'noctiva',
  id: 'fixture-product',
  now: 1_000_000,
};
const extras = [
  { id: 'a', label: 'Extra A' },
  { id: 'b', label: 'Extra B' },
];

function fixture(found = true) {
  const calls: unknown[][] = [];
  const ports: CartChangePorts<(typeof extras)[number]> = {
    async extras(slug, id) {
      calls.push(['extras', slug, id]);
      return extras;
    },
    async add(scope, units, chosen, onlyIfAbsent) {
      calls.push(['add', scope, units, chosen, onlyIfAbsent]);
      return found ? { units } : null;
    },
    async remove(scope, variant) {
      calls.push(['remove', scope, variant]);
      return found ? { product_id: scope.id, units: 2 } : null;
    },
    async adjust(scope, variant, expected, step) {
      calls.push(['adjust', scope, variant, expected, step]);
      return found ? { units: expected + step } : null;
    },
  };
  return { calls, changes: new CartChanges(ports) };
}

test('el caso de uso de añadir conserva la precedencia de cantidad/extras y consulta para volver a mostrar', async () => {
  const f = fixture();
  assert.deepEqual(await f.changes.add(scope, undefined, ['missing'], true), {
    status: 'invalid-quantity',
    extraOptions: extras,
    added: null,
  });
  assert.deepEqual(await f.changes.add(scope, 1, ['missing'], true), {
    status: 'invalid-extras',
    extraOptions: extras,
    added: null,
  });
  assert.deepEqual(await f.changes.add(scope, 1, ['a', 'a'], false), {
    status: 'invalid-extras',
    extraOptions: extras,
    added: null,
  });
  assert.deepEqual(
    f.calls,
    Array.from({ length: 3 }, () => ['extras', scope.slug, scope.id]),
  );
  assert.deepEqual(await f.changes.add(scope, 1, ['b', 'a'], false), {
    status: 'added',
    extraOptions: extras,
    added: { units: 1 },
  });
  assert.deepEqual(f.calls.slice(-2), [
    ['extras', scope.slug, scope.id],
    ['add', scope, 1, ['b', 'a'], undefined],
  ]);
  assert.deepEqual(await f.changes.add(scope, 1, [], true), {
    status: 'added',
    extraOptions: [],
    added: { units: 1 },
  });
  assert.deepEqual(f.calls.slice(-1), [['add', scope, 1, [], undefined]]);
  const rejected = fixture(false);
  assert.deepEqual(await rejected.changes.add(scope, 1, ['a'], false), {
    status: 'unavailable',
    extraOptions: extras,
    added: null,
  });
});

test('retirar, ajustar y deshacer conservan una única escritura, con deshacer solo si la línea está ausente', async () => {
  const f = fixture();
  const removed = parseCartChange(new URLSearchParams({ variant: '["a","b"]' }), 'quitar');
  const restore = parseCartChange(
    new URLSearchParams({ variant: '["a","b"]', cantidad: '2' }),
    'deshacer',
  );
  const adjust = parseCartChange(
    new URLSearchParams({ variant: '["a","b"]', actual: '2', paso: '-1' }),
    'ajustar',
  );
  assert.ok(removed && restore && adjust);
  assert.deepEqual(await f.changes.change(scope, removed), {
    action: 'quitar',
    removed: { product_id: scope.id, units: 2 },
  });
  assert.deepEqual(await f.changes.change(scope, restore), {
    action: 'deshacer',
    changed: { units: 2 },
  });
  assert.deepEqual(await f.changes.change(scope, adjust), {
    action: 'ajustar',
    changed: { units: 1 },
  });
  assert.deepEqual(f.calls, [
    ['remove', scope, '["a","b"]'],
    ['add', scope, 2, ['a', 'b'], true],
    ['adjust', scope, '["a","b"]', 2, -1],
  ]);
  const denied = fixture(false);
  assert.deepEqual(await denied.changes.change(scope, restore), {
    action: 'deshacer',
    changed: null,
  });
  assert.deepEqual(denied.calls, [['add', scope, 2, ['a', 'b'], true]]);
});
