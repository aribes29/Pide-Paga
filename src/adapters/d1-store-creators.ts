import type { NewStore } from '../application/create-store.js';
import type { Database } from '../d1.js';

export function d1StoreCreators(db: Database) {
  const eligible = `FROM merchant_account_sessions a JOIN store_creators c
    ON c.google_subject = a.google_subject AND c.enabled = 1
    WHERE a.token_hash = ? AND a.idle > ? AND a.absolute > ?`;
  return {
    async canCreate(tokenHash: string, now: number): Promise<boolean> {
      return (await db.prepare('SELECT 1 '+eligible).bind(tokenHash,now,now).first()) !== null;
    },
    async isAdmin(tokenHash: string, now: number): Promise<boolean> {
      return (await db.prepare('SELECT 1 '+eligible+' AND c.platform_admin=1').bind(tokenHash,now,now).first()) !== null;
    },
    async overview() {
      return (await db.prepare(`SELECT s.slug,s.name,
        (SELECT COUNT(*) FROM store_products p WHERE p.store_slug=s.slug AND p.deleted_at IS NULL) AS products,
        (SELECT COUNT(*) FROM customer_orders o WHERE o.store_slug=s.slug) AS orders
        FROM stores s ORDER BY s.name COLLATE NOCASE,s.slug`).bind().all<{slug:string;name:string;products:number;orders:number}>()).results;
    },
    async accessList() {
      return (await db.prepare('SELECT store_slug AS slug,email FROM managed_store_access ORDER BY store_slug,email')
        .bind().all<{slug:string;email:string}>()).results;
    },
    async grant(slug:string,email:string,tokenHash:string,now:number) {
      return (await db.prepare(`INSERT INTO managed_store_access(store_slug,email)
        SELECT s.slug,? FROM stores s WHERE s.slug=? AND EXISTS(SELECT 1 ${eligible} AND c.platform_admin=1)
        ON CONFLICT(store_slug,email) DO NOTHING RETURNING email`).bind(email,slug,tokenHash,now,now).first())!==null;
    },
    async revoke(slug:string,email:string,tokenHash:string,now:number) {
      const match='store_slug=? AND email=?';
      const admin='EXISTS(SELECT 1 '+eligible+' AND c.platform_admin=1)';
      await db.batch([
        db.prepare(`DELETE FROM store_memberships WHERE store_slug=? AND access_role='staff' AND google_subject=
          (SELECT google_subject FROM managed_store_access WHERE ${match}) AND ${admin}`)
          .bind(slug,slug,email,tokenHash,now,now),
        db.prepare(`DELETE FROM managed_store_access WHERE ${match} AND ${admin}`).bind(slug,email,tokenHash,now,now),
      ]);
    },
    async create(store: NewStore, tokenHash: string, now: number): Promise<boolean> {
      return (await db.prepare(`INSERT INTO store_creations(slug,name,google_subject)
        SELECT ?,?,a.google_subject ${eligible} AND NOT EXISTS(SELECT 1 FROM stores WHERE slug=?)
        ON CONFLICT(slug) DO NOTHING RETURNING slug`).bind(store.slug,store.name,tokenHash,now,now,store.slug).first()) !== null;
    },
  };
}
