import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setup, origin, owner } from './shop-fixture.mjs';

const path = '/mis-tiendas/pide-paga';
const hash = (x) => createHash('sha256').update(x).digest('hex');
test('SBOM privado actual e histórico, ámbitos separados y huella verificable', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin-sbom@example.com';
  async function login(subject, email) {
    const first = await request('/auth/google');
    const flow = first.headers.getSetCookie().at(0).split(';')[0];
    const state = new URL(first.headers.get('Location')).searchParams.get('state');
    const done = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: flow } },
      1_000_000,
      async () => ({ subject, email }),
    );
    return { Cookie: done.headers.getSetCookie().at(-1).split(';')[0] };
  }
  try {
    const admin = await login('sbom-admin', 'admin-sbom@example.com');
    const merchant = await login('sbom-owner', owner);
    const active = path + '?sbom=actual&alcance=runtime';
    assert.equal((await request(active)).status, 303);
    assert.equal((await request(active, { headers: merchant })).status, 403);
    const opts = { headers: admin };
    const runtime = await request(active, opts);
    const complete = await request(path + '?sbom=actual&alcance=complete', opts);
    assert.equal(runtime.status, 200);
    assert.equal(complete.status, 200);
    assert.match(runtime.headers.get('Content-Type'), /^application\/vnd\.cyclonedx\+json/);
    assert.match(runtime.headers.get('Content-Disposition'), /^attachment;/);
    assert.equal(runtime.headers.get('Cache-Control'), 'no-store');
    const body = await runtime.text();
    assert.equal(runtime.headers.get('X-SBOM-SHA256'), hash(body));
    const production = JSON.parse(body),
      all = await complete.json();
    assert.equal(production.bomFormat, 'CycloneDX');
    assert.equal(
      production.metadata.properties.find((p) => p.name === 'pide-paga:package-lock-sha256').value,
      hash(readFileSync('package-lock.json')),
    );
    assert.ok(production.components.some((p) => p.name === 'jose'));
    assert.equal(
      production.components.some((p) => p.name === 'typescript'),
      false,
    );
    assert.ok(all.components.some((p) => p.name === 'typescript'));
    assert.ok(all.components.length > production.components.length);
    assert.equal((await request(active + '&sbom=' + 'b'.repeat(64), opts)).status, 422);
    assert.equal(
      (await request(path + '?sbom=' + 'b'.repeat(64) + '&alcance=runtime', opts)).status,
      404,
    );
    const id = 'a'.repeat(64),
      historical = { ...production, components: production.components.slice(0, 1) };
    const archived = JSON.stringify(historical);
    raw
      .prepare('INSERT INTO platform_release_sbom VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(
        id,
        'v0.9.9-prueba',
        'b'.repeat(40),
        'c'.repeat(64),
        '2026-01-03T10:00:00Z',
        1,
        1,
        hash(archived),
        hash(archived),
        archived,
        archived,
      );
    const panel = await (await request(path + '?sbom-pagina=1', opts)).text();
    assert.match(panel, /Inventario de dependencias \(SBOM\)/);
    assert.match(panel, /v0\.9\.9-prueba/);
    assert.match(panel, /id="seccion-2" open/);
    const old = await request(path + '?sbom=' + id + '&alcance=complete', opts);
    assert.equal(await old.text(), archived);
    assert.equal(old.headers.get('X-SBOM-SHA256'), hash(archived));
    assert.equal(
      (await request(path + '?sbom=' + id + '&alcance=complete', { headers: merchant })).status,
      403,
    );
  } finally {
    raw.close();
  }
});
