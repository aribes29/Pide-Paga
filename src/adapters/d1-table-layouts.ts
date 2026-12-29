import type { Database } from '../d1.js';
import type { TableLayoutUpdate, FloorTable } from '../domain/table-layout.js';

export type TableActor = Readonly<{ slug: string; tokenHash: string; now: number }>;
export type TablePoint = Readonly<{ id: string; code: string }>;
export type TableLayout = Readonly<{
  revision: number;
  tables: FloorTable[];
  points: TablePoint[];
}>;

export async function readTableLayout(
  db: Database,
  actor: TableActor,
): Promise<TableLayout | null> {
  const row = await db
    .prepare(
      `SELECT COALESCE(l.revision,0) AS revision,
      COALESCE(l.layout_json,'[]') AS layout_json,
      (SELECT json_group_array(json_object('id',p.id,'code',p.code)) FROM
        (SELECT id,code FROM delivery_points WHERE store_slug=s.slug AND active=1 AND kind='table' ORDER BY code) p) AS points_json
    FROM stores s
    LEFT JOIN store_table_layouts l ON l.store_slug=s.slug
    WHERE s.slug=? AND s.slug<>'pide-paga' AND s.platform_trashed_at IS NULL
      AND (EXISTS(SELECT 1 FROM store_operating_settings o WHERE o.store_slug=s.slug
        AND o.directory_category IN ('Hamburgueserías','Cafeterías','Bar / coctelería','Restaurantes','Heladerías','Pastelerías','Kebab'))
        OR EXISTS(SELECT 1 FROM delivery_points p WHERE p.store_slug=s.slug AND p.kind='table' AND p.active=1))
      AND EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m
        ON m.google_subject=a.google_subject AND m.store_slug=s.slug AND m.access_role='owner'
        WHERE a.token_hash=? AND a.idle>? AND a.absolute>?
        AND (s.slug<>'noctiva' OR NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash)))`,
    )
    .bind(actor.slug, actor.tokenHash, actor.now, actor.now)
    .first<{ revision: number; layout_json: string; points_json: string }>();
  if (!row) return null;
  return {
    revision: row.revision,
    tables: JSON.parse(row.layout_json),
    points: JSON.parse(row.points_json),
  };
}

// Single statement verifies current owner, eligibility, scope of every existing QR, and revision.
// No delivery point is created, changed or deleted by the plan.
export async function saveTableLayout(
  db: Database,
  actor: TableActor,
  update: TableLayoutUpdate,
): Promise<number | null> {
  const serialized = JSON.stringify(update.tables);
  const row = await db
    .prepare(
      `INSERT INTO store_table_layouts(store_slug,revision,layout_json)
    SELECT s.slug,1,? FROM stores s
    WHERE s.slug=? AND s.slug<>'pide-paga' AND s.platform_trashed_at IS NULL
      AND (EXISTS(SELECT 1 FROM store_operating_settings o WHERE o.store_slug=s.slug
        AND o.directory_category IN ('Hamburgueserías','Cafeterías','Bar / coctelería','Restaurantes','Heladerías','Pastelerías','Kebab'))
        OR EXISTS(SELECT 1 FROM delivery_points p WHERE p.store_slug=s.slug AND p.kind='table' AND p.active=1))
      AND EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m
        ON m.google_subject=a.google_subject AND m.store_slug=s.slug AND m.access_role='owner'
        WHERE a.token_hash=? AND a.idle>? AND a.absolute>?
        AND (s.slug<>'noctiva' OR NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash)))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.pointId') IS NOT NULL
        AND NOT EXISTS(SELECT 1 FROM delivery_points p WHERE p.id=json_extract(j.value,'$.pointId')
          AND p.store_slug=s.slug AND p.active=1 AND p.kind='table'))
      AND (?=0 OR EXISTS(SELECT 1 FROM store_table_layouts l WHERE l.store_slug=s.slug AND l.revision=?))
    ON CONFLICT(store_slug) DO UPDATE SET revision=store_table_layouts.revision+1,layout_json=excluded.layout_json
    WHERE store_table_layouts.revision=? RETURNING revision`,
    )
    .bind(
      serialized,
      actor.slug,
      actor.tokenHash,
      actor.now,
      actor.now,
      serialized,
      update.revision,
      update.revision,
      update.revision,
    )
    .first<{ revision: number }>();
  return row?.revision ?? null;
}
