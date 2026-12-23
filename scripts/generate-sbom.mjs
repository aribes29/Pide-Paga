import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const run = (bin, args) => spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
const git = (...args) => {
  const r = run('git', args);
  return r.status === 0 ? r.stdout.trim() : null;
};
const head = git('rev-parse', '--verify', 'HEAD');
const clean = head && git('status', '--porcelain', '--untracked-files=normal') === '';
const commit = clean && /^[a-f0-9]{40,64}$/.test(head) ? head : null;
const tag = commit ? git('tag', '--points-at', commit, '--sort=-version:refname') : null;
const ref = process.env.GITHUB_REF;
const exactTag =
  commit && ref?.startsWith('refs/tags/') && git('rev-parse', ref + '^{commit}') === commit
    ? ref.slice(10)
    : null;
const tagName = exactTag ?? tag?.split('\n')[0] ?? null;
const validTag = tagName && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,69}$/.test(tagName) ? tagName : null;
const release = commit ? (validTag ?? 'commit-' + commit.slice(0, 12)) : 'Compilación local';
if (process.argv.includes('--release') && !commit)
  throw Error('El inventario de release requiere un commit limpio y verificable.');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const lockSha256 = hash(readFileSync('package-lock.json'));
const id = commit ? hash(commit + ':' + release + ':' + lockSha256) : 'actual';
const windowsNpm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const runner =
  process.env.npm_execpath && existsSync(process.env.npm_execpath)
    ? process.env.npm_execpath
    : process.platform === 'win32' && existsSync(windowsNpm)
      ? windowsNpm
      : null;
if (process.platform === 'win32' && !runner) throw Error('No se ha encontrado npm-cli.js.');
const sbom = (scope) => {
  const args = [
    'sbom',
    '--sbom-format=cyclonedx',
    '--package-lock-only',
    '--include=optional',
    '--include=peer',
    scope === 'runtime' ? '--omit=dev' : '--include=dev',
  ];
  const result = runner ? run(process.execPath, [runner, ...args]) : run('npm', args);
  if (result.status !== 0)
    throw Error(
      'npm sbom (' +
        scope +
        '): ' +
        (result.stderr ?? result.error ?? '').toString().slice(0, 2000),
    );
  const bom = JSON.parse(result.stdout);
  if (bom.bomFormat !== 'CycloneDX' || !Array.isArray(bom.components) || !bom.metadata?.component)
    throw Error('SBOM CycloneDX incompleto');
  bom.metadata.properties = [
    ...(bom.metadata.properties ?? []),
    { name: 'pide-paga:release', value: release },
    { name: 'pide-paga:git-commit', value: commit ?? 'unverified' },
    { name: 'pide-paga:package-lock-sha256', value: lockSha256 },
    { name: 'pide-paga:scope', value: scope },
  ];
  delete bom.serialNumber;
  delete bom.metadata.timestamp;
  const json = JSON.stringify(bom, null, 2) + '\n';
  if (Buffer.byteLength(json) > 850000) throw Error('SBOM superior al límite por documento');
  return { json, count: bom.components.length, sha256: hash(json) };
};
const runtime = sbom('runtime'),
  complete = sbom('complete');
const identity = { id, release, commit, lockSha256, generatedAt: new Date().toISOString() };
const metadata = {
  ...identity,
  runtime: { count: runtime.count, sha256: runtime.sha256 },
  complete: { count: complete.count, sha256: complete.sha256 },
};
if (process.argv.includes('--release')) {
  mkdirSync('sbom-artifacts', { recursive: true });
  writeFileSync('sbom-artifacts/release.json', JSON.stringify(metadata, null, 2) + '\n');
  writeFileSync('sbom-artifacts/dependencies-runtime.cdx.json', runtime.json);
  writeFileSync('sbom-artifacts/dependencies-complete.cdx.json', complete.json);
}
writeFileSync(
  'src/platform-sbom-generated.ts',
  'export const compiledSbom = ' + JSON.stringify({ ...identity, runtime, complete }) + ';\n',
);
console.log(
  'SBOM ' + release + ': ' + runtime.count + ' de ejecución; ' + complete.count + ' en total.',
);
