import type { NewStore } from '../application/create-store.js';
import type { Database } from '../d1.js';

export function d1StoreCreators(db: Database) {
  const eligible = `FROM merchant_account_sessions a JOIN store_creators c
    ON c.google_subject = a.google_subject AND c.enabled = 1
    WHERE a.token_hash = ? AND a.idle > ? AND a.absolute > ?`;
  const audit = (event: string, slug: string, hash: string, now: number) =>
    db
      .prepare(
        `INSERT INTO platform_audit(happened_at,actor,action,target,result)
    SELECT ?,COALESCE(e.email,a.google_subject),?,?,'Aplicado'
    FROM merchant_account_sessions a LEFT JOIN noctiva_verified_merchant_emails e ON e.subject=a.google_subject
    WHERE a.token_hash=? AND changes()>0`,
      )
      .bind(now, event, slug, hash);
  const updated = (result: unknown, slug: string) => {
    const first = Array.isArray(result) ? result[0] : undefined;
    const rows = Array.isArray(first) ? first : first?.results;
    return Array.isArray(rows) && rows.some((row) => row?.slug === slug);
  };
  return {
    async inspect(slug: string, tokenHash: string, now: number, page: number) {
      const admin = 'EXISTS(SELECT 1 ' + eligible + ' AND c.platform_admin=1)';
      const store = await db
        .prepare(
          `SELECT s.slug,s.name,
        (SELECT COUNT(*) FROM store_products p WHERE p.store_slug=s.slug AND p.deleted_at IS NULL) AS products,
        (SELECT COUNT(*) FROM customer_orders o WHERE o.store_slug=s.slug) AS orders
        FROM stores s WHERE s.slug=? AND s.slug<>'pide-paga' AND s.platform_trashed_at IS NULL AND ${admin}`,
        )
        .bind(slug, tokenHash, now, now)
        .first<{ slug: string; name: string; products: number; orders: number }>();
      if (!store) return null;
      const { results } = await db
        .prepare(
          `SELECT name,price_cents,stock_units,sale_units
        FROM store_products WHERE store_slug=? AND deleted_at IS NULL AND ${admin}
        ORDER BY name COLLATE NOCASE,id LIMIT 51 OFFSET ?`,
        )
        .bind(slug, tokenHash, now, now, (page - 1) * 50)
        .all<{ name: string; price_cents: number; stock_units: number; sale_units: number }>();
      return { store, products: results.slice(0, 50), hasNext: results.length > 50 };
    },
    async deletionTarget(slug: string, tokenHash: string, now: number) {
      return db
        .prepare(
          `SELECT slug,name FROM stores WHERE slug=? AND slug<>'pide-paga' AND platform_trashed_at IS NULL
        AND EXISTS(SELECT 1 ${eligible} AND c.platform_admin=1)`,
        )
        .bind(slug, tokenHash, now, now)
        .first<{ slug: string; name: string }>();
    },
    async archiveStore(slug: string, name: string, tokenHash: string, now: number) {
      return updated(
        await db.batch([
          db
            .prepare(
              `UPDATE stores SET platform_trashed_at=? WHERE slug=? AND slug<>'pide-paga'
          AND name=? COLLATE BINARY AND platform_trashed_at IS NULL
          AND EXISTS(SELECT 1 ${eligible} AND c.platform_admin=1) RETURNING slug`,
            )
            .bind(now, slug, name, tokenHash, now, now),
          audit('Tienda enviada a la papelera', slug, tokenHash, now),
        ]),
        slug,
      );
    },
    async restoreStore(slug: string, archivedAt: number, tokenHash: string, now: number) {
      return updated(
        await db.batch([
          db
            .prepare(
              `UPDATE stores SET platform_trashed_at=NULL WHERE slug=? AND slug<>'pide-paga' AND platform_trashed_at=?
          AND EXISTS(SELECT 1 ${eligible} AND c.platform_admin=1) RETURNING slug`,
            )
            .bind(slug, archivedAt, tokenHash, now, now),
          audit('Tienda recuperada', slug, tokenHash, now),
        ]),
        slug,
      );
    },
    async trash(tokenHash: string, now: number, page: number) {
      const { results } = await db
        .prepare(
          `SELECT slug,name,platform_trashed_at FROM stores WHERE platform_trashed_at IS NOT NULL
        AND EXISTS(SELECT 1 ${eligible} AND c.platform_admin=1)
        ORDER BY platform_trashed_at DESC,slug LIMIT 26 OFFSET ?`,
        )
        .bind(tokenHash, now, now, (page - 1) * 25)
        .all<{ slug: string; name: string; platform_trashed_at: number }>();
      return { stores: results.slice(0, 25), page, next: results.length > 25 };
    },
    async canCreate(tokenHash: string, now: number): Promise<boolean> {
      return (
        (await db
          .prepare('SELECT 1 ' + eligible)
          .bind(tokenHash, now, now)
          .first()) !== null
      );
    },
    async isAdmin(tokenHash: string, now: number): Promise<boolean> {
      return (
        (await db
          .prepare('SELECT 1 ' + eligible + ' AND c.platform_admin=1')
          .bind(tokenHash, now, now)
          .first()) !== null
      );
    },
    async overview() {
      return (
        await db
          .prepare(
            `SELECT s.slug,s.name,
        (SELECT COUNT(*) FROM store_products p WHERE p.store_slug=s.slug AND p.deleted_at IS NULL) AS products,
        (SELECT COUNT(*) FROM customer_orders o WHERE o.store_slug=s.slug) AS orders
        FROM stores s WHERE s.platform_trashed_at IS NULL ORDER BY s.name COLLATE NOCASE,s.slug`,
          )
          .bind()
          .all<{ slug: string; name: string; products: number; orders: number }>()
      ).results;
    },
    async accessList() {
      return (
        await db
          .prepare(
            'SELECT store_slug AS slug,email FROM managed_store_access ORDER BY store_slug,email',
          )
          .bind()
          .all<{ slug: string; email: string }>()
      ).results;
    },
    async grant(slug: string, email: string, tokenHash: string, now: number) {
      const result = await db.batch([
        db
          .prepare(
            `INSERT INTO managed_store_access(store_slug,email)
        SELECT s.slug,? FROM stores s WHERE s.slug=? AND s.platform_trashed_at IS NULL AND EXISTS(SELECT 1 ${eligible} AND c.platform_admin=1)
        ON CONFLICT(store_slug,email) DO NOTHING RETURNING email`,
          )
          .bind(email, slug, tokenHash, now, now),
        db
          .prepare(
            `INSERT INTO platform_audit(happened_at,actor,action,target,result)
          SELECT ?,COALESCE(e.email,a.google_subject),'Acceso de personal concedido',?,'Aplicado'
          FROM merchant_account_sessions a LEFT JOIN noctiva_verified_merchant_emails e ON e.subject=a.google_subject
          WHERE a.token_hash=? AND changes()>0`,
          )
          .bind(now, slug, tokenHash),
      ]);
      if (!Array.isArray(result)) return false;
      const rows = Array.isArray(result[0]) ? result[0] : result[0]?.results;
      return !!rows?.length;
    },
    async revoke(slug: string, email: string, tokenHash: string, now: number) {
      const match = 'store_slug=? AND email=?';
      const admin = 'EXISTS(SELECT 1 ' + eligible + ' AND c.platform_admin=1)';
      await db.batch([
        db
          .prepare(
            `DELETE FROM store_memberships WHERE store_slug=? AND access_role='staff' AND google_subject=
          (SELECT google_subject FROM managed_store_access WHERE ${match}) AND ${admin}
          AND EXISTS(SELECT 1 FROM stores WHERE slug=store_memberships.store_slug AND platform_trashed_at IS NULL)`,
          )
          .bind(slug, slug, email, tokenHash, now, now),
        db
          .prepare(
            `DELETE FROM managed_store_access WHERE ${match} AND ${admin}
          AND EXISTS(SELECT 1 FROM stores WHERE slug=managed_store_access.store_slug AND platform_trashed_at IS NULL)`,
          )
          .bind(slug, email, tokenHash, now, now),
        db
          .prepare(
            `INSERT INTO platform_audit(happened_at,actor,action,target,result)
          SELECT ?,COALESCE(e.email,a.google_subject),'Acceso de personal retirado',?,'Aplicado'
          FROM merchant_account_sessions a LEFT JOIN noctiva_verified_merchant_emails e ON e.subject=a.google_subject
          WHERE a.token_hash=? AND changes()>0`,
          )
          .bind(now, slug, tokenHash),
      ]);
    },
    async create(
      store: NewStore,
      tokenHash: string,
      now: number,
      category: string | null = null,
    ): Promise<boolean> {
      const create = db
        .prepare(
          `INSERT INTO store_creations(slug,name,google_subject)
        SELECT ?,?,a.google_subject ${eligible} AND NOT EXISTS(SELECT 1 FROM stores WHERE slug=?)
        ON CONFLICT(slug) DO NOTHING RETURNING slug`,
        )
        .bind(store.slug, store.name, tokenHash, now, now, store.slug);
      if (!category) return (await create.first()) !== null;
      const results = await db.batch([
        create,
        db
          .prepare(
            `INSERT INTO store_operating_settings(store_slug,directory_category,radius_km) SELECT ?,?,MIN(3,COALESCE((SELECT max_km FROM platform_delivery_policy WHERE id=1),3)) WHERE changes()>0`,
          )
          .bind(store.slug, category),
      ]);
      return updated(results, store.slug);
    },
  };
}
