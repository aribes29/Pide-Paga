import type { NewProduct } from '../application/product.js';
import { maxStockUnits, type StockLevels } from '../application/inventory.js';
import type { Database } from '../d1.js';

type Scope = Readonly<{ slug: string; tokenHash: string; now: number }>;
export type ProductSummary = {
  id: string;
  name: string;
  short_name: string | null;
  badge_color: string | null;
  has_photo: number;
  price_cents: number;
  stock_units: number;
  sale_units: number;
  catalog_visible: number;
  catalog_category: string | null;
  quantity_milli: number | null;
  unit: string | null;
};
export type ProductDetail = ProductSummary & { description: string; ingredients: string | null };
const membership = (write: boolean) => `EXISTS (
  SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
  WHERE m.store_slug=? ${write ? "AND m.access_role='owner'" : ''} AND a.token_hash=? AND a.idle>? AND a.absolute>?
)`;
const auth = (scope: Scope) => [scope.slug, scope.tokenHash, scope.now, scope.now] as const;
export const pageSize = 24;

export const d1Products = (db: Database) => ({
  async create(scope: Scope, id: string, p: NewProduct, levels: StockLevels, category: string) {
    const row = await db
      .prepare(
        `INSERT INTO store_products
      (id,store_slug,name,short_name,badge_color,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,stock_units,sale_units,catalog_category,digital_orderable)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN (SELECT order_mode FROM stores WHERE slug=?)='full' THEN 1 ELSE 0 END WHERE ${membership(true)} AND EXISTS (SELECT 1 FROM store_product_categories WHERE store_slug=? AND name=?) RETURNING id`,
      )
      .bind(
        id,
        scope.slug,
        p.name,
        p.shortName,
        p.badgeColor,
        p.description,
        p.ingredients,
        p.quantityMilli,
        p.unit,
        p.priceCents,
        p.photo,
        p.photoType,
        scope.now,
        levels.stock,
        levels.sale,
        category,
        scope.slug,
        ...auth(scope),
        scope.slug,
        category,
      )
      .first<{ id: string }>();
    return row !== null;
  },
  async update(
    scope: Scope,
    id: string,
    p: NewProduct,
    category: string,
    levels?: StockLevels,
    previous?: StockLevels,
  ) {
    return (
      (await db
        .prepare(
          `UPDATE store_products SET name=?,short_name=COALESCE(?,short_name),badge_color=COALESCE(?,badge_color),description=?,ingredients=?,quantity_milli=?,unit=?,price_cents=?,catalog_category=?,
      photo=COALESCE(?,photo),photo_type=COALESCE(?,photo_type),
      stock_units=COALESCE(?,stock_units),sale_units=COALESCE(?,sale_units)
      WHERE store_slug=? AND id=? AND deleted_at IS NULL
      AND stock_units=COALESCE(?,stock_units) AND sale_units=COALESCE(?,sale_units)
      AND (? > 0 OR COALESCE(?,sale_units)=0)
      AND ${membership(true)} AND EXISTS (SELECT 1 FROM store_product_categories WHERE store_slug=? AND name=?) RETURNING id`,
        )
        .bind(
          p.name,
          p.shortName,
          p.badgeColor,
          p.description,
          p.ingredients,
          p.quantityMilli,
          p.unit,
          p.priceCents,
          category,
          p.photo,
          p.photoType,
          levels?.stock ?? null,
          levels?.sale ?? null,
          scope.slug,
          id,
          previous?.stock ?? null,
          previous?.sale ?? null,
          p.priceCents,
          levels?.sale ?? null,
          ...auth(scope),
          scope.slug,
          category,
        )
        .first<{ id: string }>()) !== null
    );
  },
  async setCatalogValues(
    scope: Scope,
    id: string,
    levels: StockLevels,
    previous: StockLevels,
    priceCents: number,
    previousPriceCents: number,
  ) {
    return await db
      .prepare(
        `UPDATE store_products SET stock_units=?,sale_units=?,price_cents=?
      WHERE store_slug=? AND id=? AND deleted_at IS NULL AND stock_units=? AND sale_units=? AND price_cents=?
      AND ? BETWEEN 0 AND ? AND ? BETWEEN 0 AND ? AND (? > 0 OR ?=0) AND ${membership(true)} RETURNING id`,
      )
      .bind(
        levels.stock,
        levels.sale,
        priceCents,
        scope.slug,
        id,
        previous.stock,
        previous.sale,
        previousPriceCents,
        levels.stock,
        maxStockUnits,
        levels.sale,
        levels.stock,
        priceCents,
        levels.sale,
        ...auth(scope),
      )
      .first<{ id: string }>();
  },
  async adjustStock(scope: Scope, id: string, units: number, direction: 'add' | 'remove') {
    const delta = direction === 'remove' ? -units : units;
    return await db
      .prepare(
        `UPDATE store_products SET stock_units=stock_units+?
      WHERE store_slug=? AND id=? AND deleted_at IS NULL AND stock_units+? BETWEEN sale_units AND ? AND ${membership(true)} RETURNING stock_units`,
      )
      .bind(delta, scope.slug, id, delta, maxStockUnits, ...auth(scope))
      .first<{ stock_units: number }>();
  },
  async adjustSale(scope: Scope, id: string, units: number, direction: 'add' | 'remove') {
    const delta = direction === 'remove' ? -units : units;
    return await db
      .prepare(
        `UPDATE store_products SET sale_units=sale_units+?
      WHERE store_slug=? AND id=? AND deleted_at IS NULL AND sale_units+? BETWEEN 0 AND stock_units
        AND (price_cents>0 OR sale_units+?=0) AND ${membership(true)} RETURNING sale_units`,
      )
      .bind(delta, scope.slug, id, delta, delta, ...auth(scope))
      .first<{ sale_units: number }>();
  },
  async setTrashed(scope: Scope, id: string, trashed: boolean) {
    const condition = trashed ? 'deleted_at IS NULL' : 'deleted_at IS NOT NULL';
    return (
      (await db
        .prepare(
          `UPDATE store_products SET deleted_at=? WHERE store_slug=? AND id=? AND ${condition} AND ${membership(true)} RETURNING id`,
        )
        .bind(trashed ? scope.now : null, scope.slug, id, ...auth(scope))
        .first<{ id: string }>()) !== null
    );
  },
  archived(scope: Scope, id: string) {
    return db
      .prepare(
        `SELECT name FROM store_products
      WHERE store_slug=? AND id=? AND deleted_at IS NOT NULL AND ${membership(true)}`,
      )
      .bind(scope.slug, id, ...auth(scope))
      .first<{ name: string }>();
  },
  async purge(scope: Scope, id: string) {
    // Order lines are historical snapshots, not foreign keys to the product.
    return (
      (await db
        .prepare(
          `DELETE FROM store_products WHERE store_slug=? AND id=? AND deleted_at IS NOT NULL
      AND ${membership(true)} RETURNING id`,
        )
        .bind(scope.slug, id, ...auth(scope))
        .first<{ id: string }>()) !== null
    );
  },
  async trash(scope: Scope, page: number) {
    const { results } = await db
      .prepare(
        `SELECT id,name,price_cents FROM store_products
      WHERE store_slug=? AND deleted_at IS NOT NULL AND ${membership(true)}
      ORDER BY deleted_at DESC,id DESC LIMIT ? OFFSET ?`,
      )
      .bind(scope.slug, ...auth(scope), pageSize + 1, (page - 1) * pageSize)
      .all<Pick<ProductSummary, 'id' | 'name' | 'price_cents'>>();
    return { items: results.slice(0, pageSize), hasNext: results.length > pageSize };
  },
  async list(scope: Scope, page: number) {
    const { results } = await db
      .prepare(
        `SELECT id,name,short_name,badge_color,price_cents,stock_units,sale_units,catalog_visible,catalog_category,quantity_milli,unit,(photo_type IS NOT NULL) AS has_photo FROM store_products
       WHERE store_slug=? AND deleted_at IS NULL AND ${membership(false)} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
      )
      .bind(scope.slug, ...auth(scope), pageSize + 1, (page - 1) * pageSize)
      .all<ProductSummary>();
    return { products: results.slice(0, pageSize), hasNext: results.length > pageSize };
  },
  async detail(scope: Scope, id: string) {
    return await db
      .prepare(
        `SELECT id,name,short_name,badge_color,description,ingredients,quantity_milli,unit,price_cents,stock_units,sale_units,catalog_visible,catalog_category,(photo_type IS NOT NULL) AS has_photo
      FROM store_products WHERE store_slug=? AND id=? AND deleted_at IS NULL AND ${membership(false)}`,
      )
      .bind(scope.slug, id, ...auth(scope))
      .first<ProductDetail>();
  },
  async photo(scope: Scope, id: string) {
    return await db
      .prepare(
        `SELECT photo,photo_type FROM store_products WHERE store_slug=? AND id=? AND deleted_at IS NULL AND photo_type IS NOT NULL AND ${membership(false)}`,
      )
      .bind(scope.slug, id, ...auth(scope))
      .first<{
        photo: number[] | Uint8Array | ArrayBuffer;
        photo_type: NonNullable<NewProduct['photoType']>;
      }>();
  },
});
