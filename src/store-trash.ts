import type { Database } from './d1.js';

export function storeIsArchived(db: Database, slug: string) {
  return db
    .prepare('SELECT 1 FROM stores WHERE slug=? AND platform_trashed_at IS NOT NULL')
    .bind(slug)
    .first();
}
export type ArchivedStore = { slug: string; name: string; platform_trashed_at: number };
