import type { Database } from './d1.js';

export type UserMode = 'customer' | 'merchant';
export function normalEmail(value: string) {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
}
export async function registerPlatformIdentity(
  db: Database,
  subject: string,
  email: string,
  mode: UserMode,
  now: number,
) {
  return !!(await db
    .prepare(
      `INSERT INTO platform_identities(google_subject,email,customer_login_at,merchant_login_at)
    SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM platform_user_blocks WHERE email=?)
      AND NOT EXISTS(SELECT 1 FROM platform_blocked_subjects WHERE google_subject=?)
    ON CONFLICT(google_subject) DO UPDATE SET email=excluded.email,
      customer_login_at=COALESCE(excluded.customer_login_at,platform_identities.customer_login_at),
      merchant_login_at=COALESCE(excluded.merchant_login_at,platform_identities.merchant_login_at)
    RETURNING google_subject`,
    )
    .bind(
      subject,
      email,
      mode === 'customer' ? now : null,
      mode === 'merchant' ? now : null,
      email,
      subject,
    )
    .first());
}
export async function sessionAlive(db: Database, hash: string, mode: UserMode, now: number) {
  const sql =
    mode === 'customer'
      ? 'SELECT 1 FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?'
      : 'SELECT 1 FROM merchant_account_sessions WHERE token_hash=? AND idle>? AND absolute>?';
  return !!(await db.prepare(sql).bind(hash, now, now).first());
}
export async function recordPlatformUse(
  db: Database,
  hash: string,
  mode: UserMode,
  route: string,
  now: number,
) {
  const bucket = Math.floor(now / 300_000);
  const statement =
    mode === 'customer'
      ? db
          .prepare(
            `INSERT OR IGNORE INTO platform_user_activity(google_subject,bucket,mode,route,seen_at)
        SELECT s.google_subject,?,'customer',?,? FROM customer_sessions s JOIN platform_identities i ON i.google_subject=s.google_subject
        WHERE s.token_hash=? AND s.idle>? AND s.absolute>?`,
          )
          .bind(bucket, route, now, hash, now, now)
      : db
          .prepare(
            `INSERT OR IGNORE INTO platform_user_activity(google_subject,bucket,mode,route,seen_at)
        SELECT s.google_subject,?,'merchant',?,? FROM merchant_account_sessions s JOIN platform_identities i ON i.google_subject=s.google_subject
        WHERE s.token_hash=? AND s.idle>? AND s.absolute>?`,
          )
          .bind(bucket, route, now, hash, now, now);
  try {
    await db.batch(
      Math.random() < 0.01
        ? [
            statement,
            db
              .prepare('DELETE FROM platform_user_activity WHERE seen_at<?')
              .bind(now - 30 * 86_400_000),
          ]
        : [statement],
    );
  } catch {
    /* Activity is supplementary and does not affect a request. */
  }
}
type RoleRow = { role: string; store: string | null };
type ActivityRow = { seen_at: number; mode: UserMode; route: string };
export type PlatformUser = {
  email: string;
  known: boolean;
  protected: boolean;
  blockedAt: number | null;
  clientSessions: number;
  merchantSessions: number;
  customerLogin: number | null;
  merchantLogin: number | null;
  roles: RoleRow[];
  activity: ActivityRow[];
};
export async function lookupPlatformUser(
  db: Database,
  email: string,
  now: number,
): Promise<PlatformUser> {
  const accounts = db
    .prepare(
      `SELECT COUNT(*) AS n,MAX(customer_login_at) AS customer_login,MAX(merchant_login_at) AS merchant_login,
      COUNT(*) FILTER(WHERE c.platform_admin=1 AND c.enabled=1) AS admins,
      MAX(r.blocked_at) AS subject_block
    FROM platform_identities i LEFT JOIN store_creators c ON c.google_subject=i.google_subject
    LEFT JOIN platform_blocked_subjects r ON r.google_subject=i.google_subject WHERE i.email=?`,
    )
    .bind(email)
    .first<{
      n: number;
      customer_login: number | null;
      merchant_login: number | null;
      admins: number;
      subject_block: number | null;
    }>();
  const blocked = db
    .prepare('SELECT blocked_at FROM platform_user_blocks WHERE email=?')
    .bind(email)
    .first<{ blocked_at: number }>();
  const roles = db
    .prepare(
      `WITH subjects AS (SELECT google_subject FROM platform_identities WHERE email=?1)
    SELECT 'Encargado' AS role,s.name AS store FROM store_memberships m JOIN stores s ON s.slug=m.store_slug
      WHERE m.google_subject IN subjects AND m.access_role='owner'
    UNION SELECT 'Empleado',s.name FROM store_memberships m JOIN stores s ON s.slug=m.store_slug
      WHERE m.google_subject IN subjects AND m.access_role='staff'
    UNION SELECT 'Invitado',s.name FROM managed_store_access a JOIN stores s ON s.slug=a.store_slug WHERE email=?1 AND google_subject IS NULL
    UNION SELECT 'Invitado',s.name FROM platform_owner_invites i JOIN stores s ON s.slug=i.store_slug WHERE email=?1 AND expires_at>?2
    UNION SELECT 'Invitado', 'NOCTIVA' FROM noctiva_team_people WHERE email=?1 AND status='pending' AND expires_at>?2
    ORDER BY role,store`,
    )
    .bind(email, now)
    .all<RoleRow>();
  const sessions = db
    .prepare(
      `SELECT
    (SELECT COUNT(*) FROM customer_sessions WHERE idle>?2 AND absolute>?2 AND google_subject IN(SELECT google_subject FROM platform_identities WHERE email=?1)) AS customer,
    (SELECT COUNT(*) FROM merchant_account_sessions WHERE idle>?2 AND absolute>?2 AND google_subject IN(SELECT google_subject FROM platform_identities WHERE email=?1)) AS merchant`,
    )
    .bind(email, now)
    .first<{ customer: number; merchant: number }>();
  const activity = db
    .prepare(
      `SELECT seen_at,mode,route FROM platform_user_activity
    WHERE google_subject IN(SELECT google_subject FROM platform_identities WHERE email=?) AND seen_at>=? ORDER BY seen_at DESC LIMIT 25`,
    )
    .bind(email, now - 30 * 86_400_000)
    .all<ActivityRow>();
  const [a, b, r, s, t] = await Promise.all([accounts, blocked, roles, sessions, activity]);
  const items = r.results;
  if ((a?.customer_login ?? null) !== null || s?.customer)
    items.unshift({ role: 'Cliente', store: null });
  const protectedAccount = !!a?.admins;
  if (protectedAccount) items.unshift({ role: 'Administrador de plataforma', store: null });
  return {
    email,
    known: !!a?.n || !!b || items.length > 0,
    protected: protectedAccount,
    blockedAt: b?.blocked_at ?? a?.subject_block ?? null,
    clientSessions: s?.customer ?? 0,
    merchantSessions: s?.merchant ?? 0,
    customerLogin: a?.customer_login ?? null,
    merchantLogin: a?.merchant_login ?? null,
    roles: items,
    activity: t.results,
  };
}
export async function revokePlatformUser(db: Database, email: string, hash: string, now: number) {
  return !!(await db
    .prepare(
      `INSERT INTO platform_user_blocks(email,blocked_at,actor)
    SELECT ?1,?2,COALESCE(i.email,a.google_subject)
    FROM merchant_account_sessions a JOIN store_creators c ON c.google_subject=a.google_subject
    LEFT JOIN platform_identities i ON i.google_subject=a.google_subject
    WHERE a.token_hash=?3 AND a.idle>?2 AND a.absolute>?2 AND c.enabled=1 AND c.platform_admin=1
      AND NOT EXISTS(SELECT 1 FROM platform_identities target JOIN store_creators p ON p.google_subject=target.google_subject
        WHERE target.email=?1 AND p.enabled=1 AND p.platform_admin=1)
      AND (EXISTS(SELECT 1 FROM platform_identities WHERE email=?1)
        OR EXISTS(SELECT 1 FROM managed_store_access WHERE email=?1 AND google_subject IS NULL)
        OR EXISTS(SELECT 1 FROM platform_owner_invites WHERE email=?1 AND expires_at>?2)
        OR EXISTS(SELECT 1 FROM noctiva_team_people WHERE email=?1 AND status='pending' AND expires_at>?2))
    ON CONFLICT(email) DO NOTHING RETURNING email`,
    )
    .bind(email, now, hash)
    .first());
}
