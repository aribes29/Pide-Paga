import type { DeliveryPointKind } from './d1-delivery-points.js';
import type { Database } from '../d1.js';
import type { DeliveryQuote } from '../delivery-quote.js';
import type { PaymentSelection } from '../application/store-payment-state.ts';
import { OrderDeliveryState } from '../domain/order-delivery-state.ts';

export { orderIdPattern, validOrderId } from '../domain/order-id.ts';
export type Order = {
  id: string;
  created_at: number;
  total_cents: number;
  delivery_point_id: string | null;
  home_delivery_address: string | null;
  delivery_point_kind: DeliveryPointKind | null;
  delivery_point_code: string | null;
  delivery_point_name: string | null;
  delivery_point_address: string | null;
  payment_snapshot?: string | null;
  shipping_cents: number;
  delivery_ready_at: number | null;
  delivery_status: string | null;
};
type Line = {
  name: string;
  unit_cents: number;
  units: number;
  extras_label: string;
  extras_short_label: string | null;
};
type Scope = { slug: string; tokenHash: string; now: number };
const owner = `EXISTS (SELECT 1 FROM merchant_account_sessions a
  JOIN store_memberships m ON m.google_subject=a.google_subject
  WHERE m.store_slug=customer_orders.store_slug AND m.access_role='owner'
  AND a.token_hash=? AND a.idle>? AND a.absolute>?)`;
const merchantArgs = (scope: Scope) => [scope.slug, scope.tokenHash, scope.now, scope.now] as const;
const publicFields =
  'id,created_at,total_cents,delivery_point_id,delivery_point_kind,delivery_point_code,delivery_point_name,delivery_point_address,home_delivery_address,shipping_cents,delivery_ready_at,delivery_status';
export const d1Orders = (db: Database) => ({
  async homeDeliveryAvailable(slug: string) {
    return (
      (await db
        .prepare(
          'SELECT home_delivery FROM store_operating_settings WHERE store_slug=? AND home_delivery=1',
        )
        .bind(slug)
        .first<{ home_delivery: number }>()) !== null
    );
  },
  async place(
    session: string,
    slug: string,
    id: string,
    total: number,
    now: number,
    pointId: string | null = null,
    homeAddress: string | null = null,
    payment: PaymentSelection | null = null,
    quote: DeliveryQuote | null = null,
    requireTakeaway = false,
    viaPickupQr = false,
  ) {
    // One SQLite statement; the trigger snapshots prices, deducts units and clears the cart atomically.
    await db
      .prepare(
        `WITH candidate AS (
      SELECT count(*) AS size,sum(c.units*c.price_cents) AS total,
        sum(CASE WHEN c.available=1 AND EXISTS(SELECT 1 FROM store_digital_products d WHERE d.store_slug=c.store_slug AND d.id=c.product_id) THEN 0 ELSE 1 END) AS invalid
      FROM customer_cart_priced c WHERE c.session_hash=? AND c.store_slug=?
    ), selected_point AS (
      SELECT id,kind,code,name,address FROM delivery_points WHERE store_slug=? AND id=? AND active=1
    )
    INSERT INTO customer_orders(id,store_slug,customer_subject,created_at,total_cents,checkout_source,
      delivery_point_id,delivery_point_kind,delivery_point_code,delivery_point_name,delivery_point_address,home_delivery_address,payment_snapshot,shipping_cents,delivery_ready_at,delivery_status,delivery_lead_hours)
      SELECT ?,?,s.google_subject,?,candidate.total+?,s.token_hash,p.id,p.kind,p.code,p.name,p.address,?,?,?,?,?,?
      FROM candidate CROSS JOIN customer_sessions s LEFT JOIN selected_point p ON 1=1
      WHERE s.token_hash=? AND s.idle>? AND s.absolute>? AND size>0 AND invalid=0 AND candidate.total=?
        AND EXISTS(SELECT 1 FROM stores WHERE slug=? AND platform_trashed_at IS NULL AND order_mode<>'catalog'
          AND (p.kind IS NOT 'table' OR table_orders_enabled=1)
          AND (?=0 OR p.kind='pickup')
          AND (p.kind IS NOT 'pickup' OR (?=1 AND p.id=takeaway_point_id AND takeaway_enabled=1)
            OR (?=0 AND p.id IS NOT takeaway_point_id AND (COALESCE((SELECT pickup_enabled FROM store_operating_settings WHERE store_slug=stores.slug),1)=1 OR ?=1))))
        AND (? <> 'noctiva' OR (SELECT payment_json FROM store_operating_settings WHERE store_slug=?) IS ?)
        AND (? IS NULL OR p.id IS NOT NULL)
        AND (? IS NULL OR (p.id IS NULL AND EXISTS (SELECT 1 FROM store_operating_settings WHERE store_slug=? AND home_delivery=1
          AND shipping_cents=? AND free_shipping_cents IS ? AND minimum_order_cents=? AND candidate.total>=minimum_order_cents
          AND lead_hours=? AND radius_km=? AND latitude IS ? AND longitude IS ?)))
        AND (p.id IS NOT NULL OR ? IS NOT NULL OR (
          NOT EXISTS (SELECT 1 FROM delivery_points WHERE store_slug=? AND kind='pickup' AND active=1)
          AND NOT EXISTS (SELECT 1 FROM stores WHERE slug=? AND takeaway_point_id IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM store_operating_settings WHERE store_slug=? AND home_delivery=1)))
    ON CONFLICT(id) DO NOTHING RETURNING id`,
      )
      .bind(
        session,
        slug,
        slug,
        pointId,
        id,
        slug,
        now,
        quote?.fee ?? 0,
        homeAddress,
        payment ? JSON.stringify(payment.option) : null,
        quote?.fee ?? 0,
        quote?.readyAt ?? null,
        quote ? OrderDeliveryState.initialStatus(quote.coverage) : null,
        quote?.rules.lead_hours ?? 0,
        session,
        now,
        now,
        total,
        slug,
        Number(requireTakeaway),
        Number(requireTakeaway),
        Number(requireTakeaway),
        Number(viaPickupQr),
        slug,
        slug,
        payment?.config ?? null,
        pointId,
        homeAddress,
        slug,
        quote?.rules.shipping_cents ?? 0,
        quote?.rules.free_shipping_cents ?? null,
        quote?.rules.minimum_order_cents ?? 0,
        quote?.rules.lead_hours ?? 0,
        quote?.rules.radius_km ?? 3,
        quote?.rules.latitude ?? null,
        quote?.rules.longitude ?? null,
        homeAddress,
        slug,
        slug,
        slug,
      )
      .first<{ id: string }>();
    return this.receipt(session, slug, id, now);
  },
  receipt(session: string, slug: string, id: string, now: number) {
    return db
      .prepare(
        `SELECT ${publicFields},payment_snapshot FROM customer_orders WHERE store_slug=? AND id=? AND EXISTS (
      SELECT 1 FROM customer_sessions s WHERE s.token_hash=? AND s.google_subject=customer_orders.customer_subject
        AND s.idle>? AND s.absolute>?)`,
      )
      .bind(slug, id, session, now, now)
      .first<Order>();
  },
  count(scope: Scope) {
    return db
      .prepare(
        `SELECT count(*) FILTER(WHERE merchant_trashed_at IS NULL) AS count, count(*) AS lifetime,
      COALESCE((SELECT revision FROM merchant_order_list_revisions WHERE store_slug=?),0) AS revision FROM customer_orders WHERE store_slug=? AND ${owner}`,
      )
      .bind(scope.slug, ...merchantArgs(scope))
      .first<{ count: number; lifetime: number; revision: number }>();
  },
  async list(scope: Scope, page: number, trashed = false) {
    const { results } = await db
      .prepare(
        `SELECT ${publicFields} FROM customer_orders WHERE store_slug=? AND merchant_trashed_at IS ${trashed ? 'NOT ' : ''}NULL AND merchant_purged_at IS NULL AND ${owner}
      ORDER BY created_at DESC,id DESC LIMIT 25 OFFSET ?`,
      )
      .bind(...merchantArgs(scope), (page - 1) * 24)
      .all<Order>();
    return { orders: results.slice(0, 24), next: results.length > 24 };
  },
  async acceptDelivery(scope: Scope, id: string) {
    return (
      (await db
        .prepare(
          `UPDATE customer_orders SET delivery_status='accepted',delivery_ready_at=MAX(delivery_ready_at,?+delivery_lead_hours*3600000)
      WHERE store_slug=? AND id=? AND merchant_trashed_at IS NULL AND delivery_status IN ('out_of_range','unverified') AND ${owner} RETURNING id`,
        )
        .bind(scope.now, scope.slug, id, scope.tokenHash, scope.now, scope.now)
        .first<{ id: string }>()) !== null
    );
  },
  async setTrashed(scope: Scope, id: string, trashed: boolean) {
    return (
      (await db
        .prepare(
          `UPDATE customer_orders SET merchant_trashed_at=?
      WHERE store_slug=? AND id=? AND merchant_trashed_at IS ${trashed ? '' : 'NOT '}NULL AND merchant_purged_at IS NULL AND ${owner} RETURNING id`,
        )
        .bind(trashed ? scope.now : null, scope.slug, id, scope.tokenHash, scope.now, scope.now)
        .first<{ id: string }>()) !== null
    );
  },
  archived(scope: Scope, id: string) {
    return db
      .prepare(
        `SELECT id FROM customer_orders WHERE store_slug=? AND merchant_trashed_at IS NOT NULL
      AND merchant_purged_at IS NULL AND ${owner} AND id=?`,
      )
      .bind(...merchantArgs(scope), id)
      .first<{ id: string }>();
  },
  async purgeFromMerchant(scope: Scope, id: string) {
    return (
      (await db
        .prepare(
          `UPDATE customer_orders SET merchant_purged_at=?
      WHERE store_slug=? AND id=? AND merchant_trashed_at IS NOT NULL AND merchant_purged_at IS NULL AND ${owner} RETURNING id`,
        )
        .bind(scope.now, scope.slug, id, scope.tokenHash, scope.now, scope.now)
        .first<{ id: string }>()) !== null
    );
  },
  async detail(scope: Scope, id: string) {
    const order = await db
      .prepare(
        `SELECT ${publicFields},
          (SELECT i.email FROM platform_identities i WHERE i.google_subject=customer_orders.customer_subject) AS customer_email
        FROM customer_orders WHERE store_slug=? AND merchant_trashed_at IS NULL AND ${owner} AND id=?`,
      )
      .bind(...merchantArgs(scope), id)
      .first<Order & { customer_email: string | null }>();
    if (!order) return null;
    const { results } = await db
      .prepare(
        `SELECT l.name,l.unit_cents,l.units,l.extras_label,
      (SELECT group_concat(label,', ') FROM (
        SELECT coalesce(e.label,j.value ->> 'name') AS label
        FROM json_each(l.extras_snapshot) j
        LEFT JOIN store_extras e ON e.store_slug=customer_orders.store_slug
          AND e.id=(j.value ->> 'id') AND e.name=(j.value ->> 'name')
        WHERE j.type='object'
        ORDER BY CAST(j.key AS INTEGER)
      )) AS extras_short_label
      FROM customer_order_lines l JOIN customer_orders ON customer_orders.id=l.order_id
      WHERE customer_orders.store_slug=? AND customer_orders.merchant_trashed_at IS NULL AND ${owner} AND l.order_id=? ORDER BY l.name COLLATE NOCASE,l.product_id,l.variant`,
      )
      .bind(...merchantArgs(scope), id)
      .all<Line>();
    return results.length ? { ...order, lines: results } : null;
  },
});
