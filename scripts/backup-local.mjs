import { DatabaseSync, backup } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, mkdir, readdir, realpath, lstat, writeFile, rm } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(join(dirname(fileURLToPath(import.meta.url)), '..'));
if (process.argv.slice(2).join(' ') !== '--local-sin-cifrar') {
  throw new Error(
    'Uso: node scripts/backup-local.mjs --local-sin-cifrar (no usar con datos de producción)',
  );
}
async function safeDir(...parts) {
  let expected = root;
  for (const part of parts) {
    expected = join(expected, part);
    if (
      (await lstat(expected)).isSymbolicLink() ||
      resolve(await realpath(expected)) !== resolve(expected)
    ) {
      throw new Error('Se rechazan rutas redirigidas: ' + part);
    }
  }
  return expected;
}
const state = await safeDir('.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');
const candidates = (await readdir(state, { withFileTypes: true })).filter(
  (e) => e.isFile() && /^[a-f0-9]{64}\.sqlite$/.test(e.name),
);
if (candidates.length !== 1)
  throw new Error('Se esperaba una única base local D1; no se copiará una base ambigua.');
const sourcePath = join(state, candidates[0].name);
if (resolve(await realpath(sourcePath)) !== resolve(sourcePath))
  throw new Error('Base local redirigida.');
await mkdir(join(root, 'backup'), { recursive: true });
const out = await safeDir('backup');
const started = new Date();
const bundle = await mkdtemp(
  join(out, 'local-' + started.toISOString().replaceAll(':', '-') + '-'),
);
const snapshot = join(bundle, 'pide-paga-local.sqlite');
const restored = join(bundle, '.verificacion.sqlite');
const metrics = (db) => {
  const integrity = db.prepare('PRAGMA integrity_check').all();
  if (integrity.length !== 1 || Object.values(integrity[0])[0] !== 'ok')
    throw new Error('Falló la integridad SQLite.');
  if (db.prepare('PRAGMA foreign_key_check').get())
    throw new Error('Se detectaron referencias no válidas.');
  const tables = ['stores', 'store_products', 'store_extras', 'delivery_points', 'customer_orders'];
  const numbers = Object.fromEntries(
    tables.map((t) => [t, db.prepare('SELECT count(*) AS n FROM ' + t).get().n]),
  );
  for (const t of ['store_products', 'store_extras']) {
    numbers[t + '_fotos'] = db
      .prepare(
        'SELECT count(*) AS n FROM ' + t + " WHERE typeof(photo) = 'blob' AND length(photo)>0",
      )
      .get().n;
  }
  return numbers;
};
async function readOnly(path, action) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return await action(db);
  } finally {
    db.close();
  }
}
async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
try {
  await readOnly(sourcePath, (db) => backup(db, snapshot));
  const baseline = await readOnly(snapshot, async (db) => {
    const counts = metrics(db);
    await backup(db, restored);
    return counts;
  });
  const result = await readOnly(restored, metrics);
  if (JSON.stringify(baseline) !== JSON.stringify(result))
    throw new Error('La restauración no coincide.');
  const report = {
    entorno: 'Local, Miniflare D1',
    fecha: started.toISOString(),
    cifrado: false,
    archivo: 'pide-paga-local.sqlite',
    sha256: await sha256(snapshot),
    integridad: 'ok',
    restauracion: 'verificada en una base separada',
    recuentos: result,
  };
  await writeFile(join(bundle, 'manifiesto.json'), JSON.stringify(report, null, 2) + '\n', {
    flag: 'wx',
  });
  console.log(JSON.stringify({ carpeta: bundle, ...report }, null, 2));
} catch (error) {
  await writeFile(
    join(bundle, 'NO-VERIFICADO.txt'),
    'Copia no verificada; no usar como respaldo.\n',
    { flag: 'wx' },
  );
  throw error;
} finally {
  for (const suffix of ['', '-wal', '-shm', '-journal'])
    await rm(restored + suffix, { force: true });
}
