import type { Database } from '../d1.js';

export type DeliveryPointKind = 'table' | 'pickup';
export type DeliveryPoint = Readonly<{
  id: string;
  store_slug: string;
  kind: DeliveryPointKind;
  code: string;
  name: string | null;
  address: string | null;
  active: number;
}>;
export type NewDeliveryPoint = Omit<DeliveryPoint, 'active' | 'store_slug'>;
type Scope = Readonly<{ slug: string; tokenHash: string; now: number }>;
const fields = 'id,store_slug,kind,code,name,address,active';
const owner = `EXISTS (SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
  WHERE m.store_slug=? AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?)`;
const auth = (scope: Scope) => [scope.slug, scope.tokenHash, scope.now, scope.now] as const;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const codePattern = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;
const initialCodePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
function label(value: string | null, max: number) {
  if (value === null) return null;
  const normalized = value.trim();
  if (normalized === '') return null;
  return normalized.length <= max && !/[\x00-\x1f\x7f]/.test(normalized) ? normalized : undefined;
}

export const d1DeliveryPoints = (db: Database) => ({
  async list(scope: Scope) {
    const { results } = await db
      .prepare(
        `SELECT ${fields} FROM delivery_points
      WHERE store_slug=? AND active=1 AND ${owner} ORDER BY kind,code COLLATE NOCASE,id`,
      )
      .bind(scope.slug, ...auth(scope))
      .all<DeliveryPoint>();
    return results;
  },
  get(scope: Scope, id: string) {
    return db
      .prepare(`SELECT ${fields} FROM delivery_points WHERE store_slug=? AND id=? AND ${owner}`)
      .bind(scope.slug, id, ...auth(scope))
      .first<DeliveryPoint>();
  },
  add(scope: Scope, p: NewDeliveryPoint) {
    const rawCode = p.code.trim(),
      code = rawCode.toUpperCase();
    const name = label(p.name, 120),
      address = label(p.address, 240);
    if (
      !uuid.test(p.id) ||
      !initialCodePattern.test(rawCode) ||
      !codePattern.test(code) ||
      name === undefined ||
      address === undefined ||
      (p.kind !== 'table' && p.kind !== 'pickup')
    )
      return Promise.resolve(null);
    return db
      .prepare(
        `INSERT INTO delivery_points(id,store_slug,kind,code,name,address)
      SELECT ?,?,?,?,?,? WHERE ${owner} ON CONFLICT DO NOTHING RETURNING ${fields}`,
      )
      .bind(p.id, scope.slug, p.kind, code, name, address, ...auth(scope))
      .first<DeliveryPoint>();
  },
  archive(scope: Scope, id: string) {
    return db
      .prepare(
        `UPDATE delivery_points SET active=0 WHERE store_slug=? AND id=? AND active=1 AND ${owner} RETURNING ${fields}`,
      )
      .bind(scope.slug, id, ...auth(scope))
      .first<DeliveryPoint>();
  },
  async trash(scope: Scope, page: number) {
    const { results } = await db
      .prepare(
        `SELECT ${fields} FROM delivery_points
      WHERE store_slug=? AND active=0 AND ${owner} ORDER BY kind,code COLLATE NOCASE,id LIMIT 26 OFFSET ?`,
      )
      .bind(scope.slug, ...auth(scope), (page - 1) * 25)
      .all<DeliveryPoint>();
    return { points: results.slice(0, 25), hasNext: results.length > 25 };
  },
  restore(scope: Scope, id: string) {
    return db
      .prepare(
        `UPDATE OR IGNORE delivery_points SET active=1
      WHERE store_slug=? AND id=? AND active=0 AND ${owner} RETURNING ${fields}`,
      )
      .bind(scope.slug, id, ...auth(scope))
      .first<DeliveryPoint>();
  },
  purge(scope: Scope, id: string) {
    return db
      .prepare(
        `DELETE FROM delivery_points
      WHERE store_slug=? AND id=? AND active=0 AND ${owner} RETURNING id`,
      )
      .bind(scope.slug, id, ...auth(scope))
      .first<{ id: string }>();
  },
  publicPoint(slug: string, id: string) {
    return db
      .prepare(
        `SELECT ${fields} FROM delivery_points WHERE store_slug=? AND id=? AND active=1
      AND EXISTS(SELECT 1 FROM stores WHERE slug=delivery_points.store_slug AND platform_trashed_at IS NULL)`,
      )
      .bind(slug, id)
      .first<DeliveryPoint>();
  },
  publicById(id: string) {
    return db
      .prepare(
        `SELECT ${fields} FROM delivery_points WHERE id=? AND active=1
      AND EXISTS(SELECT 1 FROM stores WHERE slug=delivery_points.store_slug AND platform_trashed_at IS NULL)`,
      )
      .bind(id)
      .first<DeliveryPoint>();
  },
  // Keep the reserved counter separate even while paused; ordinary pickup must not bypass it.
  orderablePoint(slug: string, id: string, viaQr = false) {
    return db
      .prepare(
        `SELECT ${fields} FROM delivery_points p WHERE p.store_slug=? AND p.id=? AND p.active=1
        AND EXISTS(SELECT 1 FROM stores s LEFT JOIN store_operating_settings o ON o.store_slug=s.slug
          WHERE s.slug=p.store_slug AND s.platform_trashed_at IS NULL AND (p.kind='table' AND s.table_orders_enabled=1 OR p.kind='pickup' AND (
            p.id=s.takeaway_point_id AND s.takeaway_enabled=1 OR p.id IS NOT s.takeaway_point_id AND (COALESCE(o.pickup_enabled,1)=1 OR ?=1))))`,
      )
      .bind(slug, id, Number(viaQr))
      .first<DeliveryPoint>();
  },
  takeawayPoint(slug: string) {
    return db
      .prepare(
        `SELECT ${fields} FROM delivery_points p WHERE p.store_slug=? AND p.kind='pickup' AND p.active=1
       AND EXISTS(SELECT 1 FROM stores s WHERE s.slug=p.store_slug AND s.platform_trashed_at IS NULL AND s.takeaway_enabled=1 AND s.takeaway_point_id=p.id)`,
      )
      .bind(slug)
      .first<DeliveryPoint>();
  },
  async ordinaryPickupPoints(slug: string) {
    const { results } = await db
      .prepare(
        `SELECT ${fields} FROM delivery_points p WHERE p.store_slug=? AND p.kind='pickup' AND p.active=1
       AND EXISTS(SELECT 1 FROM stores s LEFT JOIN store_operating_settings o ON o.store_slug=s.slug
         WHERE s.slug=p.store_slug AND s.platform_trashed_at IS NULL AND p.id IS NOT s.takeaway_point_id AND COALESCE(o.pickup_enabled,1)=1)
       ORDER BY p.code COLLATE NOCASE,p.id`,
      )
      .bind(slug)
      .all<DeliveryPoint>();
    return results;
  },
  async pickupPoints(slug: string) {
    const { results } = await db
      .prepare(
        `SELECT ${fields} FROM delivery_points WHERE store_slug=? AND kind='pickup' AND active=1
      ORDER BY code COLLATE NOCASE,id`,
      )
      .bind(slug)
      .all<DeliveryPoint>();
    return results;
  },
});
