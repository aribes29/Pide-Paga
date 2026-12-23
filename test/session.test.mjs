import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { route } from '../dist/server/index.js';
const origin = 'https://demo.test',
  day = 86400000;
function setup() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync('drizzle/0000_sessions.sql', 'utf8'));
  const prepare = (sql) => ({
    bind(...args) {
      const s = raw.prepare(sql);
      return { first: async () => s.get(...args) ?? null, run: () => s.run(...args) };
    },
  });
  const db = {
    prepare,
    batch: async (stmts) => {
      raw.exec('BEGIN');
      try {
        for (const s of stmts) s.run();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  const jar = new Map();
  let csrf;
  const call = async (
    path,
    { body, now = 1000000, overrideOrigin = origin, apply = true, cookies } = {},
  ) => {
    const headers = {
      Cookie: cookies ?? [...jar].map((x) => x.join('=')).join('; '),
      'Sec-Fetch-Site': 'same-origin',
    };
    if (body !== undefined)
      Object.assign(headers, {
        Origin: overrideOrigin,
        'X-CSRF-Token': csrf,
        'Content-Type': 'application/json',
      });
    const res = await route(
      new Request(origin + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      db,
      now,
    );
    if (!apply) return res;
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [key, value] = pair.split('=');
      if (value) jar.set(key, value);
      else jar.delete(key);
    }
    const msg = await res.clone().json();
    csrf = msg.csrfToken ?? csrf;
    return res;
  };
  return { call, jar };
}
test('consentimiento, consulta pasiva, renovación y retirada', async () => {
  const { call, jar } = setup();
  let r = await call('/api/session');
  assert.equal((await r.json()).session, null);
  assert.match(r.headers.getSetCookie()[0], /Secure; HttpOnly; SameSite=Lax$/);
  r = await call('/api/login', { body: { role: 'client', remember: true } });
  assert.equal((await r.json()).session.idleExpiresAt, 1000000 + 8 * day);
  assert.match(r.headers.getSetCookie()[0], /Max-Age=691200/);
  const old = jar.get('__Host-noctiva-session');
  r = await call('/api/session', { now: 1000000 + day });
  assert.equal((await r.json()).session.idleExpiresAt, 1000000 + 8 * day);
  r = await call('/api/activity', { body: {}, now: 1000000 + day });
  assert.equal((await r.json()).session.idleExpiresAt, 1000000 + 9 * day);
  assert.notEqual(jar.get('__Host-noctiva-session'), old);
  r = await call('/api/session', { cookies: '__Host-noctiva-session=' + old, apply: false });
  assert.equal((await r.json()).session, null);
  r = await call('/api/forget', { body: {}, now: 1000000 + day });
  assert.equal((await r.json()).session.remembered, false);
  assert.doesNotMatch(r.headers.getSetCookie()[0], /Max-Age/);
  r = await call('/api/logout', { body: {} });
  assert.equal((await r.json()).session, null);
  assert.match(r.headers.getSetCookie()[0], /Max-Age=0/);
});
test('la demo no admite sesiones de tienda y rechaza otros orígenes', async () => {
  const { call } = setup();
  await call('/api/session');
  let r = await call('/api/login', { body: { role: 'store', remember: true } });
  assert.equal(r.status, 400);
  r = await call('/api/login', {
    body: { role: 'client', remember: false },
    overrideOrigin: 'https://otro.test',
  });
  assert.equal(r.status, 403);
  r = await call('/api/login', { body: { role: 'client', remember: false } });
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.headers.getSetCookie()[0], /Max-Age/);
});
