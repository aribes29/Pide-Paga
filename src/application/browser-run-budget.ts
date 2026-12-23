/** Times are UTC epoch milliseconds; rates are shared by all merchants using one Cloudflare account. */
export const BROWSER_RUN_DAY_MS = 86_400_000;
export const BROWSER_RUN_RESERVE_MS = 60_000;
export const BROWSER_RUN_DAILY_CAP_MS = 540_000;
export const BROWSER_RUN_COOLDOWN_MS = 10_000;

export type BrowserRunReservation =
  | { ok: true; reservationId: string }
  | { ok: false; reason: 'quota' | 'cooldown' | 'day-boundary' | 'blocked'; retryAt: number };

export interface BrowserRunBudget {
  reserve(accountId: string, now: number): Promise<BrowserRunReservation>;
  /** Only account for a definitively successful response and a verified provider usage value. */
  settle(reservationId: string, usedMs: number): Promise<void>;
  /** A provider 429 conservatively freezes this Cloudflare account through the current UTC day. */
  block(accountId: string, now: number): Promise<void>;
}
export function browserRunDay(now: number) {
  if (!Number.isSafeInteger(now) || now < 0 || now > Number.MAX_SAFE_INTEGER - BROWSER_RUN_DAY_MS)
    throw Error('Invalid quota clock');
  return now - (now % BROWSER_RUN_DAY_MS);
}
export function checkedBrowserRunAccount(accountId: string) {
  if (typeof accountId !== 'string' || !/^[a-f0-9]{32}$/i.test(accountId))
    throw Error('Invalid Cloudflare account');
  return accountId.toLowerCase();
}
