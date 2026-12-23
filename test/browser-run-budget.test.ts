import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { D1BrowserRunBudget } from '../src/adapters/d1-browser-run-budget.ts';
import { BROWSER_RUN_DAY_MS as day } from '../src/application/browser-run-budget.ts';
const account = 'a'.repeat(32),
  other = 'b'.repeat(32),
  start = day * 20000 + 10000;
function setup() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(
    readFileSync(new URL('../drizzle/0049_browser_run_budget.sql', import.meta.url), 'utf8'),
  );
  const db = {
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return { first: async () => raw.prepare(sql).get(...args) ?? null };
        },
      };
    },
    batch: async () => {
      throw Error('not supported');
    },
  } as any;
  return { raw, budget: new D1BrowserRunBudget(db) };
}
test('Cloudflare account quota is atomic, shared and globally serialized across concurrent callers', async () => {
  const { raw, budget } = setup();
  try {
    const requests = await Promise.all(
      Array.from({ length: 20 }, () => budget.reserve(account, start)),
    );
    assert.equal(requests.filter((x) => x.ok).length, 1);
    assert.ok(
      requests
        .filter((x) => !x.ok)
        .every((x) => x.reason === 'cooldown' && x.retryAt === start + 60000),
    );
    assert.deepEqual(await budget.reserve(account, start + 10000), {
      ok: false,
      reason: 'cooldown',
      retryAt: start + 60000,
    });
    assert.ok((await budget.reserve(other, start)).ok);
    const accepted = requests.find((x) => x.ok)!;
    await budget.settle(accepted.reservationId, 1234);
    assert.deepEqual(await budget.reserve(account, start + 9999), {
      ok: false,
      reason: 'cooldown',
      retryAt: start + 10000,
    });
    assert.ok((await budget.reserve(account, start + 10000)).ok);
    assert.equal(
      raw
        .prepare('SELECT charged_ms FROM browser_run_reservations WHERE reservation_id=?')
        .get(accepted.reservationId)?.charged_ms,
      1234,
    );
  } finally {
    raw.close();
  }
});
test('uncertain attempts reserve full allowance; 9 reservations reach 540 seconds', async () => {
  const { raw, budget } = setup();
  try {
    for (let i = 0; i < 9; i++) assert.ok((await budget.reserve(account, start + i * 60000)).ok);
    const denied = await budget.reserve(account, start + 9 * 60000);
    assert.deepEqual(denied, { ok: false, reason: 'quota', retryAt: day * 20001 });
    assert.ok((await budget.reserve(account, day * 20001)).ok);
    assert.equal(
      raw
        .prepare('SELECT SUM(charged_ms) as n FROM browser_run_reservations WHERE day_start=?')
        .get(day * 20000)?.n,
      540000,
    );
  } finally {
    raw.close();
  }
});
test('settling is one-shot and only valid usage reduces a reservation', async () => {
  const { raw, budget } = setup();
  try {
    const r = await budget.reserve(account, start);
    assert.ok(r.ok);
    for (const invalid of [-1, 60001, 1.5, NaN, Infinity])
      await budget.settle(r.reservationId, invalid);
    assert.equal(
      raw.prepare('SELECT charged_ms FROM browser_run_reservations').get()?.charged_ms,
      60000,
    );
    await budget.settle(r.reservationId, 0);
    await budget.settle(r.reservationId, 2000);
    assert.equal(
      raw.prepare('SELECT charged_ms FROM browser_run_reservations').get()?.charged_ms,
      1000,
    );
    assert.ok((await budget.reserve(account, start + 10000)).ok);
  } finally {
    raw.close();
  }
});
test('429 freeze is per Cloudflare account, repeat-safe, resets at UTC midnight; no request across day boundary', async () => {
  const { raw, budget } = setup();
  try {
    const end = day * 20001;
    await budget.block(account, start);
    await budget.block(account, start + 1000);
    assert.deepEqual(await budget.reserve(account, start + 2000), {
      ok: false,
      reason: 'blocked',
      retryAt: end,
    });
    assert.ok((await budget.reserve(other, start + 2000)).ok);
    assert.deepEqual(await budget.reserve(account, end - 60000), {
      ok: false,
      reason: 'day-boundary',
      retryAt: end,
    });
    assert.ok((await budget.reserve(account, end)).ok);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM browser_run_daily_blocks').get()?.n, 1);
  } finally {
    raw.close();
  }
});
