import type { Database } from '../d1.js';

type Scope = Readonly<{ slug: string; tokenHash: string; now: number }>;
const membership = `EXISTS (SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
  WHERE m.store_slug=? AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?)`;
const auth = (s: Scope) => [s.slug, s.tokenHash, s.now, s.now] as const;

export class ProductCategories {
  constructor(private readonly db: Database) {}
  async list(s: Scope) {
    const { results } = await this.db
      .prepare(
        `SELECT c.name,(SELECT count(*) FROM store_products p WHERE p.store_slug=c.store_slug AND p.catalog_category=c.name) AS products
      FROM store_product_categories c WHERE c.store_slug=? AND ${membership} ORDER BY c.name COLLATE NOCASE`,
      )
      .bind(s.slug, ...auth(s))
      .all<{ name: string; products: number }>();
    return results;
  }
  async create(s: Scope, name: string) {
    return !!(await this.db
      .prepare(
        `INSERT INTO store_product_categories(store_slug,name) SELECT ?,? WHERE ${membership}
      AND NOT EXISTS (SELECT 1 FROM store_product_categories WHERE store_slug=? AND name=? COLLATE NOCASE) RETURNING name`,
      )
      .bind(s.slug, name, ...auth(s), s.slug, name)
      .first());
  }
  async rename(s: Scope, old: string, name: string) {
    return !!(await this.db
      .prepare(
        `UPDATE store_product_categories SET name=? WHERE store_slug=? AND name=? AND ${membership}
      AND NOT EXISTS (SELECT 1 FROM store_product_categories WHERE store_slug=? AND name=? COLLATE NOCASE AND name<>?) RETURNING name`,
      )
      .bind(name, s.slug, old, ...auth(s), s.slug, name, old)
      .first());
  }
  async remove(s: Scope, name: string) {
    return !!(await this.db
      .prepare(
        `DELETE FROM store_product_categories WHERE store_slug=? AND name=? AND ${membership}
      AND NOT EXISTS (SELECT 1 FROM store_products WHERE store_slug=? AND catalog_category=?) RETURNING name`,
      )
      .bind(s.slug, name, ...auth(s), s.slug, name)
      .first());
  }
}
