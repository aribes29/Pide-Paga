import type { Database } from '../d1.ts';
import {
  type BrowserRunBudget,
  type BrowserRunReservation,
  BROWSER_RUN_DAY_MS,
  BROWSER_RUN_RESERVE_MS,
  BROWSER_RUN_DAILY_CAP_MS,
  BROWSER_RUN_COOLDOWN_MS,
  browserRunDay,
  checkedBrowserRunAccount,
} from '../application/browser-run-budget.ts';

/** SQLite/D1 makes the conditional INSERT one atomic write, including checks across merchants. */
export class D1BrowserRunBudget implements BrowserRunBudget {
  readonly #db: Database;
  constructor(db: Database) {
    this.#db = db;
  }

  async reserve(accountId: string, now: number): Promise<BrowserRunReservation> {
    const account = checkedBrowserRunAccount(accountId);
    const day = browserRunDay(now);
    const nextDay = day + BROWSER_RUN_DAY_MS;
    if (now >= nextDay - BROWSER_RUN_RESERVE_MS)
      return { ok: false, reason: 'day-boundary', retryAt: nextDay };

    const id = crypto.randomUUID();
    const accepted = await this.#db
      .prepare(
        `INSERT INTO browser_run_reservations(reservation_id,account_id,day_start,started_at,charged_ms)
        SELECT ?,?,?,?,?
        WHERE NOT EXISTS (SELECT 1 FROM browser_run_daily_blocks WHERE account_id=? AND day_start=?)
          AND (SELECT COALESCE(SUM(charged_ms),0) FROM browser_run_reservations WHERE account_id=? AND day_start=?)<=?
          AND NOT EXISTS (SELECT 1 FROM browser_run_reservations WHERE account_id=? AND day_start=?
            AND (started_at>? OR (settled=0 AND started_at>?)))
        RETURNING reservation_id`,
      )
      .bind(
        id,
        account,
        day,
        now,
        BROWSER_RUN_RESERVE_MS,
        account,
        day,
        account,
        day,
        BROWSER_RUN_DAILY_CAP_MS - BROWSER_RUN_RESERVE_MS,
        account,
        day,
        now - BROWSER_RUN_COOLDOWN_MS,
        now - BROWSER_RUN_RESERVE_MS,
      )
      .first<{ reservation_id: string }>();
    if (accepted?.reservation_id === id) return { ok: true, reservationId: id };

    // Diagnostics are intentionally read-only; a racing release is never treated as permission.
    const blocked = await this.#db
      .prepare('SELECT day_start FROM browser_run_daily_blocks WHERE account_id=? AND day_start=?')
      .bind(account, day)
      .first<{ day_start: number }>();
    if (blocked) return { ok: false, reason: 'blocked', retryAt: nextDay };
    const ledger = await this.#db
      .prepare(
        `SELECT COALESCE(SUM(charged_ms),0) AS total,COALESCE(MAX(started_at+?),0) AS next_start,
        COALESCE(MAX(CASE WHEN settled=0 THEN started_at+? ELSE 0 END),0) AS next_idle
        FROM browser_run_reservations WHERE account_id=? AND day_start=?`,
      )
      .bind(BROWSER_RUN_COOLDOWN_MS, BROWSER_RUN_RESERVE_MS, account, day)
      .first<{ total: number; next_start: number; next_idle: number }>();
    if (!ledger || ledger.total + BROWSER_RUN_RESERVE_MS > BROWSER_RUN_DAILY_CAP_MS)
      return { ok: false, reason: 'quota', retryAt: nextDay };
    return {
      ok: false,
      reason: 'cooldown',
      retryAt: Math.max(now + 1, ledger.next_start, ledger.next_idle),
    };
  }
  async settle(reservationId: string, usedMs: number): Promise<void> {
    if (
      typeof reservationId !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(reservationId) ||
      !Number.isSafeInteger(usedMs) ||
      usedMs < 0 ||
      usedMs > BROWSER_RUN_RESERVE_MS
    )
      return;
    // At least one second is retained; missing, invalid or uncertain usage never releases money/time.
    await this.#db
      .prepare(
        `UPDATE browser_run_reservations SET charged_ms=?,settled=1
      WHERE reservation_id=? AND settled=0 AND charged_ms=? RETURNING reservation_id`,
      )
      .bind(Math.max(1000, usedMs), reservationId, BROWSER_RUN_RESERVE_MS)
      .first<{ reservation_id: string }>();
  }
  async block(accountId: string, now: number): Promise<void> {
    const account = checkedBrowserRunAccount(accountId),
      day = browserRunDay(now);
    await this.#db
      .prepare(
        `INSERT INTO browser_run_daily_blocks(account_id,day_start) VALUES(?,?)
      ON CONFLICT(account_id,day_start) DO NOTHING RETURNING day_start`,
      )
      .bind(account, day)
      .first<{ day_start: number }>();
  }
}
