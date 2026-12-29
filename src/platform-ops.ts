import type { Database } from './d1.js';
import type { RequestObservation } from './request-log.js';
import type { PlatformTheme } from './platform-theme.js';
import { validSessionPolicy, type SessionPolicy } from './platform-session-policy.js';
import { serialisePalette } from './platform-theme.js';

const hourMs = 3600000;
const buckets = [50, 100, 250, 500, 1000, 2000, 5000, 10000, 30000];
const adminActor = `SELECT COALESCE(e.email,a.google_subject) AS actor
  FROM merchant_account_sessions a JOIN store_creators c ON c.google_subject=a.google_subject
  LEFT JOIN noctiva_verified_merchant_emails e ON e.subject=a.google_subject
  WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND c.enabled=1 AND c.platform_admin=1`;
export async function collectPlatformRequest(
  db: Database,
  event: RequestObservation,
  now = Date.now(),
) {
  const hour = Math.floor(now / hourMs);
  const bucket = buckets.find((limit) => event.durationMs <= limit) ?? 30001;
  try {
    const statement = db
      .prepare(
        `INSERT INTO platform_request_hourly(hour,route,status,bucket,hits) VALUES(?,?,?,?,1)
      ON CONFLICT(hour,route,status,bucket) DO UPDATE SET hits=hits+1`,
      )
      .bind(hour, event.route, event.status, bucket);
    if (Math.random() < 0.01) {
      await db.batch([
        statement,
        db.prepare('DELETE FROM platform_request_hourly WHERE hour<?').bind(hour - 168),
        db.prepare('DELETE FROM platform_audit WHERE happened_at<?').bind(now - 90 * 24 * hourMs),
        db.prepare('DELETE FROM platform_owner_invites WHERE expires_at<=?').bind(now),
        db.prepare('DELETE FROM platform_rate_limits WHERE expires_at<=?').bind(now),
      ]);
    } else await db.batch([statement]);
  } catch {
    /* Observability does not block requests, including during migrations. */
  }
}
export type HealthRow = { route: string; hits: number; errors: number; p50: number; p95: number };
export type SecurityRow = { route: string; status: number; hits: number };
export type AuditRow = {
  happened_at: number;
  actor: string;
  action: string;
  target: string;
  result: string;
};
type BucketRow = { route: string; bucket: number; hits: number; errors: number };
export type OwnerInvite = { slug: string; name: string; email: string; expires_at: number };
export type OwnerRow = { slug: string; email: string | null };
export async function storedOrderFee(db: Database) {
  return (
    (
      await db
        .prepare('SELECT per_order_fee_cents FROM platform_settings WHERE id=1')
        .bind()
        .first<{ per_order_fee_cents: number }>()
    )?.per_order_fee_cents ?? null
  );
}
export async function saveOrderFee(db: Database, hash: string, now: number, fee: number) {
  const identity = [hash, now, now] as const;
  await db.batch([
    db
      .prepare(
        `INSERT INTO platform_settings(id,per_order_fee_cents)
     SELECT 1,? WHERE EXISTS(${adminActor}) ON CONFLICT(id) DO UPDATE SET per_order_fee_cents=excluded.per_order_fee_cents`,
      )
      .bind(fee, ...identity),
    db
      .prepare(
        `INSERT INTO platform_audit(happened_at,actor,action,target,result)
      SELECT ?,admin.actor,'Tarifa de referencia actualizada','Plataforma','Aplicado' FROM (${adminActor}) admin WHERE changes()>0`,
      )
      .bind(now, ...identity),
  ]);
}
export async function saveApiBudget(
  db: Database,
  hash: string,
  now: number,
  cents: number,
): Promise<boolean> {
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > 99999999) return false;
  const identity = [hash, now, now] as const;
  const batch = await db.batch([
    db
      .prepare(
        `UPDATE platform_api_budget SET monthly_cents=? WHERE id=1 AND EXISTS(${adminActor}) RETURNING monthly_cents`,
      )
      .bind(cents, ...identity),
    db
      .prepare(
        `INSERT INTO platform_audit(happened_at,actor,action,target,result)
     SELECT ?,admin.actor,'Presupuesto de API actualizado','Plataforma',? FROM (${adminActor}) admin WHERE changes()>0`,
      )
      .bind(now, (cents / 100).toFixed(2) + ' EUR', ...identity),
  ]);
  const changed = Array.isArray(batch) ? batch[0] : undefined;
  const rows = Array.isArray(changed) ? changed : changed?.results;
  return Array.isArray(rows) && rows.length === 1;
}
// Check existing radii inside the same write as the administrator's update.
export async function saveDeliveryRadiusLimit(
  db: Database,
  hash: string,
  now: number,
  km: number,
): Promise<boolean> {
  const identity = [hash, now, now] as const;
  const batch = await db.batch([
    db
      .prepare(
        `INSERT INTO platform_delivery_policy(id,max_km)
    SELECT 1,? WHERE EXISTS(${adminActor})
    AND NOT EXISTS(SELECT 1 FROM store_operating_settings WHERE radius_km>?)
    ON CONFLICT(id) DO UPDATE SET max_km=excluded.max_km RETURNING max_km`,
      )
      .bind(km, ...identity, km),
    db
      .prepare(
        `INSERT INTO platform_audit(happened_at,actor,action,target,result)
      SELECT ?,admin.actor,'Límite de reparto actualizado','Plataforma',? FROM (${adminActor}) admin WHERE changes()>0`,
      )
      .bind(now, km + ' km', ...identity),
  ]);
  const changed = Array.isArray(batch) ? batch[0] : undefined;
  const rows = Array.isArray(changed) ? changed : changed?.results;
  return Array.isArray(rows) && rows.length === 1;
}
export async function platformReport(db: Database, now: number) {
  const firstHour = Math.floor(now / hourMs) - 23;
  const [performance, security, audit, owners, pending] = await Promise.all([
    db
      .prepare(
        `SELECT route,bucket,SUM(hits) AS hits,SUM(CASE WHEN status>=500 THEN hits ELSE 0 END) AS errors
      FROM platform_request_hourly WHERE hour>=? GROUP BY route,bucket ORDER BY route,bucket`,
      )
      .bind(firstHour)
      .all<BucketRow>(),
    db
      .prepare(
        `SELECT route,status,SUM(hits) AS hits FROM platform_request_hourly
      WHERE hour>=? AND status IN (401,403,429) GROUP BY route,status ORDER BY hits DESC,route,status LIMIT 30`,
      )
      .bind(firstHour)
      .all<SecurityRow>(),
    db
      .prepare(
        `SELECT happened_at,actor,action,target,result FROM platform_audit WHERE happened_at>=?
      ORDER BY happened_at DESC,id DESC LIMIT 50`,
      )
      .bind(now - 90 * 24 * hourMs)
      .all<AuditRow>(),
    db
      .prepare(
        `SELECT m.store_slug AS slug,e.email FROM store_memberships m
      LEFT JOIN noctiva_verified_merchant_emails e ON e.subject=m.google_subject
      WHERE m.access_role='owner' AND m.store_slug<>'pide-paga'`,
      )
      .bind()
      .all<OwnerRow>(),
    db
      .prepare(
        `SELECT i.store_slug AS slug,s.name,i.email,i.expires_at FROM platform_owner_invites i JOIN stores s ON s.slug=i.store_slug
      WHERE i.accepted_subject IS NULL AND i.expires_at>?`,
      )
      .bind(now)
      .all<OwnerInvite>(),
  ]);
  const grouped = new Map<string, BucketRow[]>();
  for (const row of performance.results) {
    const group = grouped.get(row.route) ?? [];
    group.push(row);
    grouped.set(row.route, group);
  }
  const health: HealthRow[] = [];
  for (const [route, group] of grouped) {
    const hits = group.reduce((sum, row) => sum + row.hits, 0);
    const percentile = (fraction: number) => {
      let place = Math.ceil(hits * fraction);
      return group.find((row) => (place -= row.hits) <= 0)?.bucket ?? 0;
    };
    health.push({
      route,
      hits,
      errors: group.reduce((sum, row) => sum + row.errors, 0),
      p50: percentile(0.5),
      p95: percentile(0.95),
    });
  }
  return {
    health: health.sort((a, b) => b.hits - a.hits),
    security: security.results,
    audit: audit.results,
    owners: owners.results,
    pending: pending.results,
  };
}
export function invitationsFor(db: Database, hash: string, now: number) {
  return db
    .prepare(
      `SELECT i.store_slug AS slug,s.name,i.email,i.expires_at FROM platform_owner_invites i
    JOIN stores s ON s.slug=i.store_slug JOIN noctiva_verified_merchant_emails e ON e.email=i.email
    JOIN merchant_account_sessions a ON a.google_subject=e.subject
    WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND i.expires_at>? AND i.accepted_subject IS NULL AND s.platform_trashed_at IS NULL
    AND i.former_subject IS (SELECT google_subject FROM store_memberships WHERE store_slug=i.store_slug AND access_role='owner')
    ORDER BY s.name`,
    )
    .bind(hash, now, now, now)
    .all<OwnerInvite>();
}
export async function acceptOwner(db: Database, slug: string, hash: string, now: number) {
  return !!(await db
    .prepare(
      `UPDATE platform_owner_invites SET accepted_subject=(
      SELECT google_subject FROM merchant_account_sessions WHERE token_hash=?),accepted_at=?
    WHERE store_slug=? AND store_slug<>'pide-paga' AND expires_at>? AND accepted_subject IS NULL
    AND EXISTS(SELECT 1 FROM stores WHERE slug=platform_owner_invites.store_slug AND platform_trashed_at IS NULL)
    AND former_subject IS (SELECT google_subject FROM store_memberships WHERE store_slug=platform_owner_invites.store_slug AND access_role='owner')
    AND EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN noctiva_verified_merchant_emails e ON e.subject=a.google_subject
      WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND e.email=platform_owner_invites.email) RETURNING store_slug`,
    )
    .bind(hash, now, slug, now, hash, now, now)
    .first());
}
export async function updatePlatform(
  db: Database,
  hash: string,
  now: number,
  action: 'theme' | 'invite' | 'cancel',
  slug: string,
  email: string,
  palette?: PlatformTheme,
) {
  const identity = [hash, now, now] as const;
  const audit = (what: string, target: string) =>
    db
      .prepare(
        `INSERT INTO platform_audit(happened_at,actor,action,target,result)
    SELECT ?,admin.actor,?,?,'Aplicado' FROM (${adminActor}) admin WHERE changes()>0`,
      )
      .bind(now, what, target, ...identity);
  if (action === 'theme' && palette) {
    await db.batch([
      db
        .prepare(
          `INSERT INTO platform_theme(singleton,palette)
      SELECT 1,? WHERE EXISTS(${adminActor}) ON CONFLICT(singleton) DO UPDATE SET palette=excluded.palette`,
        )
        .bind(serialisePalette(palette), ...identity),
      audit('Apariencia guardada', 'Plataforma'),
    ]);
  } else if (action === 'invite') {
    await db.batch([
      db
        .prepare(
          `INSERT INTO platform_owner_invites(store_slug,email,former_subject,expires_at)
      SELECT s.slug,?,(SELECT google_subject FROM store_memberships WHERE store_slug=s.slug AND access_role='owner'),?
      FROM stores s WHERE s.slug=? AND s.slug<>'pide-paga' AND s.platform_trashed_at IS NULL AND EXISTS(${adminActor})
      ON CONFLICT(store_slug) DO UPDATE SET email=excluded.email,former_subject=excluded.former_subject,expires_at=excluded.expires_at`,
        )
        .bind(email, now + 7 * 24 * hourMs, slug, ...identity),
      audit('Invitación de encargado creada', slug),
    ]);
  } else if (action === 'cancel') {
    await db.batch([
      db
        .prepare(`DELETE FROM platform_owner_invites WHERE store_slug=? AND EXISTS(${adminActor})`)
        .bind(slug, ...identity),
      audit('Invitación de encargado retirada', slug),
    ]);
  }
}

export async function saveSessionPolicy(
  db: Database,
  hash: string,
  now: number,
  policy: SessionPolicy,
): Promise<boolean> {
  if (!validSessionPolicy(policy)) return false;
  const identity = [hash, now, now] as const;
  const batch = await db.batch([
    db
      .prepare(
        `INSERT INTO platform_session_policies(kind,idle_minutes,absolute_minutes,poll_seconds)
      SELECT ?,?,?,? WHERE EXISTS(${adminActor})
      ON CONFLICT(kind) DO UPDATE SET idle_minutes=excluded.idle_minutes,absolute_minutes=excluded.absolute_minutes,poll_seconds=excluded.poll_seconds
      RETURNING kind`,
      )
      .bind(
        policy.kind,
        policy.idle_minutes,
        policy.absolute_minutes,
        policy.poll_seconds,
        ...identity,
      ),
    db
      .prepare(
        `INSERT INTO platform_audit(happened_at,actor,action,target,result)
      SELECT ?,admin.actor,'Política de sesión actualizada',?,? FROM (${adminActor}) admin WHERE changes()>0`,
      )
      .bind(
        now,
        policy.kind,
        `${policy.idle_minutes} / ${policy.absolute_minutes} min; ${policy.poll_seconds} s`,
        ...identity,
      ),
  ]);
  const changed = Array.isArray(batch) ? batch[0] : undefined;
  const rows = Array.isArray(changed) ? changed : changed?.results;
  return Array.isArray(rows) && rows.length === 1;
}
