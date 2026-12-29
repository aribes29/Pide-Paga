import type { Database } from './d1.js';
import { slowDown } from './rate-language.js';

export const ratePolicies = {
  'google-login': { burst: 8, interval: 37_500 },
  checkout: { burst: 8, interval: 7_500 },
  'delivery-geocode': { burst: 5, interval: 24_000 },
  'directory-location': { burst: 5, interval: 60_000 },
  'onboarding-draft': { burst: 20, interval: 5_000 },
  'menu-import': { burst: 4, interval: 75_000 },
  'design-improvement': { burst: 5, interval: 60000 },
  'menu-publish': { burst: 5, interval: 60_000 },
  'team-link-owner': { burst: 10, interval: 60_000 },
  'team-link-recipient': { burst: 10, interval: 30_000 },
} as const;
export type RateAction = keyof typeof ratePolicies;
export type RateScope = { kind: 'account' | 'browser'; id: string };
export type RateResult =
  | { allowed: true }
  | { allowed: false; status: 429 | 503; seconds: number; message: string };
async function digest(scope: RateScope) {
  const bytes = new TextEncoder().encode('pide-paga-rate-v1:' + scope.kind + ':' + scope.id);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
export async function consumeBudget(
  db: Database,
  action: RateAction,
  scope: RateScope,
  now: number,
): Promise<RateResult> {
  const { burst, interval } = ratePolicies[action],
    allowance = (burst - 1) * interval;
  try {
    const key = await digest(scope);
    const accepted = await db
      .prepare(
        `INSERT INTO platform_rate_limits(action,key_digest,next_at,expires_at) VALUES(?,?,?,?)
      ON CONFLICT(action,key_digest) DO UPDATE SET next_at=MAX(platform_rate_limits.next_at,?)+?,expires_at=excluded.expires_at
      WHERE platform_rate_limits.next_at<=? RETURNING next_at`,
      )
      .bind(action, key, now + interval, now + 1_200_000, now, interval, now + allowance)
      .first<{ next_at: number }>();
    if (accepted) return { allowed: true };
    const row = await db
      .prepare('SELECT next_at FROM platform_rate_limits WHERE action=? AND key_digest=?')
      .bind(action, key)
      .first<{ next_at: number }>();
    const seconds = Math.max(
      1,
      Math.ceil(((row?.next_at ?? now + interval) - now - allowance) / 1000),
    );
    return { allowed: false, status: 429, seconds, message: slowDown(seconds) };
  } catch {
    return {
      allowed: false,
      status: 503,
      seconds: 10,
      message: 'No se pudo comprobar el límite temporal. Vuelve a intentarlo en unos segundos.',
    };
  }
}
export const retryHeaders = (limit: Extract<RateResult, { allowed: false }>) => ({
  'Retry-After': String(limit.seconds),
});
export function accountForSession(
  db: Database,
  token: string,
  mode: 'merchant' | 'customer',
  now: number,
) {
  return mode === 'merchant'
    ? db
        .prepare(
          'SELECT google_subject FROM merchant_account_sessions WHERE token_hash=? AND idle>? AND absolute>?',
        )
        .bind(token, now, now)
        .first<{ google_subject: string }>()
    : db
        .prepare(
          'SELECT google_subject FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?',
        )
        .bind(token, now, now)
        .first<{ google_subject: string }>();
}
