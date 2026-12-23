import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const registry = 'https://registry.npmjs.org';
const branches = ['develop', 'staging', 'main'];
const day = 86_400_000;
const own = (record, key) => Object.hasOwn(record ?? {}, key);
const namePattern = /^(?:@[a-z0-9._~-]+\/)?[a-z0-9][a-z0-9._~-]*$/;
const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const digest = /^sha512-[A-Za-z0-9+/]{86}==$/;

export function entries(lock) {
  if (
    lock?.lockfileVersion !== 3 ||
    !lock.packages ||
    Array.isArray(lock.packages) ||
    typeof lock.packages !== 'object' ||
    !own(lock.packages, '')
  ) {
    throw Error('Se esperaba un package-lock.json v3 completo.');
  }
  return Object.entries(lock.packages)
    .filter(([path]) => path !== '')
    .map(([path, value]) => {
      const inferred = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)$/.exec(path)?.[1];
      const name = value?.name ?? inferred,
        version = value?.version;
      if (
        typeof name !== 'string' ||
        name.length > 214 ||
        !namePattern.test(name) ||
        typeof version !== 'string' ||
        version.length > 80 ||
        !versionPattern.test(version)
      )
        throw Error(
          'Entrada no válida en el lockfile: se requiere un paquete npm con versión exacta.',
        );
      return { name, version, resolved: value.resolved, integrity: value.integrity };
    });
}
export const identity = ({ name, version }) => name + '@' + version;
const binding = (row) => JSON.stringify([identity(row), row.resolved, row.integrity]);
export function addedDependencies(before, after) {
  const prior = new Set(entries(before).map(binding));
  return [
    ...new Map(
      entries(after)
        .filter((row) => !prior.has(binding(row)))
        .map((row) => [binding(row), row]),
    ).values(),
  ];
}
export function lockVersions(locks) {
  const grouped = new Map();
  for (const [branch, lock] of Object.entries(locks))
    for (const row of entries(lock)) {
      const id = identity(row);
      let entry = grouped.get(id);
      if (!entry)
        grouped.set(
          id,
          (entry = {
            name: row.name,
            version: row.version,
            sources: new Map(),
            branches: new Set(),
          }),
        );
      const key = binding(row);
      if (!entry.sources.has(key)) entry.sources.set(key, row);
      entry.branches.add(branch);
    }
  return [...grouped.values()];
}
export function sourceOK(row) {
  try {
    const url = new URL(row.resolved);
    return (
      url.origin === registry &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname.endsWith('.tgz') &&
      typeof row.integrity === 'string' &&
      digest.test(row.integrity)
    );
  } catch {
    return false;
  }
}
async function jsonLimited(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) throw Error('Sin cuerpo');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0,
    text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw Error('Respuesta demasiado grande');
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}
async function metadata(path, fetcher, maxBytes = 1_000_000) {
  try {
    const response = await fetcher(registry + path, {
      redirect: 'error',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404 || response.status === 410) {
      await response.body?.cancel();
      return { state: 'not-found' };
    }
    if (!response.ok) {
      await response.body?.cancel();
      return { state: 'unknown', reason: 'HTTP ' + response.status };
    }
    return { state: 'ok', data: await jsonLimited(response, maxBytes) };
  } catch {
    return { state: 'unknown', reason: 'error de red o respuesta inválida' };
  }
}
export async function inspectVersion(row, { fetcher = fetch, sleep = delay } = {}) {
  const endpoint = '/' + encodeURIComponent(row.name) + '/' + encodeURIComponent(row.version);
  let missing = 0,
    reason = 'respuesta no concluyente';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(800 * attempt);
    const result = await metadata(endpoint, fetcher);
    if (result.state === 'not-found') {
      if (++missing === 2) return { state: 'missing' };
    } else if (result.state === 'ok') {
      const d = result.data;
      if (
        d?.name === row.name &&
        d.version === row.version &&
        typeof d.dist?.integrity === 'string' &&
        typeof d.dist?.tarball === 'string'
      ) {
        return {
          state: 'available',
          integrity: d.dist.integrity,
          tarball: d.dist.tarball,
          deprecated: typeof d.deprecated === 'string' && d.deprecated.length > 0,
        };
      }
      return { state: 'unknown', reason: 'metadatos incompletos o incoherentes' };
    } else reason = result.reason;
  }
  return { state: 'unknown', reason };
}
export function integrityMatches(row, official) {
  return (
    row.integrity === official.integrity &&
    new URL(row.resolved).href === new URL(official.tarball).href
  );
}
async function age(row, { fetcher = fetch, now = Date.now() } = {}) {
  const result = await metadata('/' + encodeURIComponent(row.name), fetcher, 20_000_000);
  if (result.state !== 'ok') return null;
  const times = result.data?.time;
  const when =
    own(times, row.version) && typeof times[row.version] === 'string'
      ? Date.parse(times[row.version])
      : NaN;
  return Number.isFinite(when) && now >= when ? Math.floor((now - when) / day) : null;
}
async function limited(items, callback) {
  const output = [];
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(items.length, 4) }, async () => {
      for (;;) {
        const next = index++;
        if (next >= items.length) return;
        output[next] = await callback(items[next]);
      }
    }),
  );
  return output.flat();
}
const matches = (row, record) => {
  try {
    return integrityMatches(row, record);
  } catch {
    return false;
  }
};
const notice = (level, id, text, scope = '') => ({ level, id, text, scope });
export async function evaluate(groups, { mode = 'daily', ...deps } = {}) {
  return limited(groups, async (group) => {
    const id = identity(group),
      scope = [...group.branches].sort().join(', ');
    const rows = [...group.sources.values()],
      messages = [];
    const good = rows.filter(sourceOK);
    if (good.length !== rows.length)
      messages.push(notice('error', id, 'Origen no autorizado o falta integridad SHA-512.', scope));
    if (!good.length) return messages;
    const record = await inspectVersion(group, deps);
    if (record.state === 'missing')
      return [
        ...messages,
        notice('error', id, 'Versión no disponible: npm respondió 404/410 dos veces.', scope),
      ];
    if (record.state === 'unknown')
      return [
        ...messages,
        notice(
          'error',
          id,
          'No verificado (no equivale a retirada): ' + record.reason + '.',
          scope,
        ),
      ];
    if (good.some((row) => !matches(row, record)))
      messages.push(
        notice('error', id, 'El archivo o la huella no coincide con los metadatos de npm.', scope),
      );
    if (record.deprecated)
      messages.push(
        notice('warning', id, 'Versión marcada como obsoleta por npm; sigue disponible.', scope),
      );
    if (mode === 'pr') {
      const days = await age(group, deps);
      if (days === null)
        messages.push(
          notice('warning', id, 'No se pudo determinar la fecha de publicación.', scope),
        );
      else if (days < 3)
        messages.push(
          notice(
            'warning',
            id,
            'Publicada hace menos de 72 horas. Revisar antes de fusionar.',
            scope,
          ),
        );
    }
    return messages;
  });
}
function readLock(ref) {
  return JSON.parse(
    execFileSync('git', ['show', ref + ':package-lock.json'], {
      encoding: 'utf8',
      maxBuffer: 4_000_000,
    }),
  );
}
function compare(base, head) {
  const groups = new Map();
  for (const row of addedDependencies(readLock(base), readLock(head))) {
    const id = identity(row);
    if (!groups.has(id)) groups.set(id, { ...row, branches: new Set(['PR']), sources: new Map() });
    groups.get(id).sources.set(binding(row), row);
  }
  return [...groups.values()];
}
const format = ({ id, scope, text }) => id + ' (' + scope + '): ' + text;
async function main() {
  const mode = process.argv[2];
  let groups;
  if (mode === 'pr') {
    const [base, head] = process.argv.slice(3, 5);
    if (!/^[a-f0-9]{40}$/.test(base ?? '') || !/^[a-f0-9]{40}$/.test(head ?? ''))
      throw Error('SHA de comparación inválido.');
    groups = compare(base, head);
  } else if (mode === 'daily') {
    groups = lockVersions(
      Object.fromEntries(
        branches.map((branch) => [branch, readLock('refs/remotes/origin/' + branch)]),
      ),
    );
  } else throw Error('Indica pr o daily.');
  const messages = await evaluate(groups, { mode });
  const header = 'Versiones comprobadas: ' + groups.length + '.';
  console.log(header);
  for (const message of messages) console.log('::' + message.level + '::' + format(message));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      '## Registro npm\n\n' +
        header +
        '\n\n' +
        (messages.length
          ? messages
              .map((m) => '- ' + (m.level === 'error' ? '**Bloqueo** ' : '**Aviso** ') + format(m))
              .join('\n')
          : 'Sin hallazgos.') +
        '\n',
    );
  }
  if (messages.some((m) => m.level === 'error')) process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(() => {
    console.error('No se pudo leer o comprobar el lockfile de todas las referencias previstas.');
    process.exitCode = 1;
  });
}
