import type { Database } from './d1.js';
import type { CartIconId } from './cart-icons.js';

export async function saveCartIcon(
  db: Database,
  { slug, tokenHash, now }: { slug: string; tokenHash: string; now: number },
  icon: CartIconId,
): Promise<boolean> {
  const result = await db
    .prepare(
      `INSERT INTO store_cart_appearance(store_slug,icon)
     SELECT ?,? WHERE EXISTS (
       SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
       WHERE m.store_slug=? AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?
       AND (m.store_slug<>'noctiva' OR NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))
     ) ON CONFLICT(store_slug) DO UPDATE SET icon=excluded.icon RETURNING store_slug`,
    )
    .bind(slug, icon, slug, tokenHash, now, now)
    .first<{ store_slug: string }>();
  return result !== null;
}

export async function readCartIcon(db: Database, slug: string): Promise<string | null> {
  const row = await db
    .prepare('SELECT icon FROM store_cart_appearance WHERE store_slug=?')
    .bind(slug)
    .first<{ icon: string }>();
  return row?.icon ?? null;
}
