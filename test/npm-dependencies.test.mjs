import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addedDependencies,
  entries,
  evaluate,
  inspectVersion,
  lockVersions,
  sourceOK,
} from '../scripts/check-npm-dependencies.mjs';
const delay = async () => {};
const hash = 'sha512-' + Buffer.alloc(64, 1).toString('base64');
const row = (name = 'ejemplo', version = '1.2.3') => ({
  name,
  version,
  integrity: hash,
  resolved:
    'https://registry.npmjs.org/' + name + '/-/' + name.split('/').at(-1) + '-' + version + '.tgz',
});
const lock = (...items) => ({
  lockfileVersion: 3,
  packages: {
    '': {},
    ...Object.fromEntries(
      items.map((item, i) => ['node_modules/parent' + i + '/node_modules/' + item.name, item]),
    ),
  },
});
const ok = (item = row(), extra = {}) =>
  new Response(
    JSON.stringify({
      name: item.name,
      version: item.version,
      dist: { integrity: item.integrity, tarball: item.resolved },
      ...extra,
    }),
  );
const mockStatuses = (items) => {
  const list = items.slice();
  return async () => {
    const item = list.shift();
    if (item instanceof Error) throw item;
    return typeof item === 'number' ? new Response(null, { status: item }) : item;
  };
};

test('conserva versiones transitivas, distingue cambios de origen y deduplica las ramas', () => {
  const base = lock(row(), row('@scope/plugin', '2.1.0'));
  assert.equal(entries(base).length, 2);
  assert.deepEqual(addedDependencies(base, base), []);
  assert.equal(
    addedDependencies(base, lock({ ...row(), resolved: 'https://externo.example/a.tgz' })).length,
    1,
  );
  const versions = lockVersions({ develop: base, staging: base, main: lock(row()) });
  assert.equal(versions.length, 2);
  assert.deepEqual([...versions[0].branches], ['develop', 'staging', 'main']);
  assert.equal(sourceOK({ ...row(), resolved: 'https://registry.npmjs.org.ejemplo/a.tgz' }), false);
  assert.equal(sourceOK({ ...row(), integrity: 'sha1-abcd' }), false);
  assert.throws(
    () =>
      entries({
        lockfileVersion: 3,
        packages: { '': {}, 'node_modules/alias': { resolved: 'file:foo' } },
      }),
    /Entrada no válida/,
  );
});

test('dos respuestas de ausencia confirman retirada; un error temporal o un 404 aislado no', async () => {
  for (const [states, status] of [
    [[404, 410], 'missing'],
    [[404, ok()], 'available'],
    [[404, 429, 503], 'unknown'],
    [[429, new Error('timeout'), 503], 'unknown'],
    [[429, 404, 404], 'missing'],
    [[404, new Response('{}')], 'unknown'],
  ])
    assert.equal(
      (await inspectVersion(row(), { fetcher: mockStatuses(states), sleep: delay })).state,
      status,
    );
});

test('verificación diaria usa una consulta por versión disponible y alerta con las ramas afectadas', async () => {
  const demo = row('@scope/demo');
  const groups = lockVersions({ develop: lock(demo), staging: lock(demo), main: lock(demo) });
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(url, 'https://registry.npmjs.org/%40scope%2Fdemo/1.2.3');
    assert.equal(options.redirect, 'error');
    return ok(demo, { deprecated: 'No imprimir este texto' });
  };
  const notices = await evaluate(groups, { fetcher, sleep: delay });
  assert.equal(calls, 1);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].level, 'warning');
  assert.match(notices[0].scope, /develop, main, staging/);
  assert.doesNotMatch(notices[0].text, /No imprimir este texto/);
});

test('PR avisa si la publicación es reciente y bloquea huellas que no coinciden', async () => {
  const demo = row();
  const recent = new Response(JSON.stringify({ time: { '1.2.3': '2026-01-03T05:00:00Z' } }));
  const options = { mode: 'pr', sleep: delay, now: Date.parse('2026-01-04T05:00:00Z') };
  const groups = lockVersions({ develop: lock(demo) });
  const first = await evaluate(groups, { ...options, fetcher: mockStatuses([ok(demo), recent]) });
  assert.deepEqual(
    first.map((n) => n.level),
    ['warning'],
  );
  assert.match(first[0].text, /72 horas/);
  const changed = await evaluate(groups, {
    fetcher: mockStatuses([
      ok({ ...demo, integrity: 'sha512-' + Buffer.alloc(64, 2).toString('base64') }),
    ]),
    sleep: delay,
  });
  assert.deepEqual(
    changed.map((n) => n.level),
    ['error'],
  );
  assert.match(changed[0].text, /huella no coincide/);
});

test('origen inesperado se bloquea sin hacer peticiones a la URL del lockfile', async () => {
  const groups = lockVersions({
    develop: lock({ ...row(), resolved: 'https://externo.example/a.tgz' }),
  });
  let attempts = 0;
  const results = await evaluate(groups, {
    fetcher: async () => {
      attempts++;
      throw Error('No debe conectarse');
    },
  });
  assert.equal(attempts, 0);
  assert.equal(results[0].level, 'error');
});
