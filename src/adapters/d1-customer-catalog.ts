import type { Database } from '../d1.js';
import { brasaSlug } from '../brasa.js';
import { CartVariant } from '../domain/cart-variant.ts';
import { InventoryStock } from '../domain/inventory-stock.ts';

export type CustomerStore = {
  slug: string;
  name: string;
  directory_category?: string | null;
  import_template?: string | null;
  import_tagline?: string | null;
  import_logo?: number;
  import_cover?: number;
  order_mode?: 'catalog' | 'full' | 'partial';
  table_orders_enabled?: number;
  takeaway_point_id?: string | null;
  design_json?: string | null;
  design_template?: string | null;
  cart_icon?: string | null;
};
export type CustomerProduct = {
  id: string;
  name: string;
  short_name: string | null;
  badge_color: string | null;
  description: string;
  ingredients?: string | null;
  quantity_milli: number | null;
  unit: string | null;
  price_cents: number;
  sale_units: number;
  has_photo: number;
  has_extras: number;
  digital_orderable?: number;
};
export type CustomerDetail = CustomerProduct & { ingredients: string | null };
export type CustomerExtra = {
  id: string;
  name: string;
  label: string;
  price_cents: number;
  has_photo: number;
  photo_revision: number;
};
type CartItem = {
  id: string;
  name: string | null;
  price_cents: number;
  sale_units: number;
  units: number;
  variant: string;
  extras_label: string;
  extras_snapshot: string;
  quantity_milli: number | null;
  unit: string | null;
  has_photo: number;
  available: boolean;
  digital_disabled?: number;
  price_pending?: number;
};
// SQLite lower() is ASCII-only by default. Fold the composed accents and
// combining marks used in our six UI languages before matching an accent-free
// query; preserve SQL pagination and category restriction. Both columns are
// fixed literals and never supplied by a caller.
const catalogFoldSql = (
  column: 'name' | 'description',
) => `replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(${column}),
          'á','a'),
          'Á','a'),
          'é','e'),
          'É','e'),
          'í','i'),
          'Í','i'),
          'ó','o'),
          'Ó','o'),
          'ú','u'),
          'Ú','u'),
          'ü','u'),
          'Ü','u'),
          'ñ','n'),
          'Ñ','n'),
          'à','a'),
          'À','a'),
          'è','e'),
          'È','e'),
          'ì','i'),
          'Ì','i'),
          'ò','o'),
          'Ò','o'),
          'ù','u'),
          'Ù','u'),
          'ç','c'),
          'Ç','c'),
          'ä','a'),
          'Ä','a'),
          'ë','e'),
          'Ë','e'),
          'ï','i'),
          'Ï','i'),
          'ö','o'),
          'Ö','o'),
          'â','a'),
          'Â','a'),
          'ê','e'),
          'Ê','e'),
          'î','i'),
          'Î','i'),
          'ô','o'),
          'Ô','o'),
          'û','u'),
          'Û','u'),
          'ã','a'),
          'Ã','a'),
          'õ','o'),
          'Õ','o'),
          'å','a'),
          'Å','a'),
          'ÿ','y'),
          'Ÿ','y'),
          'ý','y'),
          'Ý','y'),
          '̀',''),
          '́',''),
          '̂',''),
          '̃',''),
          '̈',''),
          '̊',''),
          '̧',''),
          'ẞ','ß'),
          'Æ','æ'),
          'Œ','œ'),
          'Ø','ø'),
          'Ł','ł')`;
const available = 'deleted_at IS NULL AND catalog_visible=1';
export const customerCatalog = (db: Database) => ({
  async stores() {
    return (
      await db
        .prepare(
          'SELECT slug,name FROM stores WHERE platform_trashed_at IS NULL ORDER BY name COLLATE NOCASE,slug',
        )
        .bind()
        .all<CustomerStore>()
    ).results;
  },
  store(slug: string) {
    return db
      .prepare(
        `SELECT s.slug,s.name,s.order_mode,s.table_orders_enabled,s.takeaway_point_id,c.icon AS cart_icon,o.directory_category,i.template AS import_template,i.tagline AS import_tagline,
      i.logo IS NOT NULL AS import_logo,i.cover IS NOT NULL AS import_cover,d.published_json AS design_json,CASE WHEN d.uses_template=1 THEN d.template_id END AS design_template
      FROM stores s LEFT JOIN store_menu_imports i ON i.slug=s.slug LEFT JOIN store_operating_settings o ON o.store_slug=s.slug LEFT JOIN store_designs d ON d.store_slug=s.slug LEFT JOIN store_cart_appearance c ON c.store_slug=s.slug WHERE s.slug=? AND s.platform_trashed_at IS NULL`,
      )
      .bind(slug)
      .first<CustomerStore>();
  },
  async categories(slug: string) {
    const { results } = await db
      .prepare(
        `SELECT DISTINCT catalog_category AS name FROM store_products
      WHERE store_slug=? AND ${available} AND catalog_category IS NOT NULL AND catalog_category<>'' ORDER BY name`,
      )
      .bind(slug)
      .all<{ name: string }>();
    const names = results.map((r) => r.name);
    if (slug !== brasaSlug) return names;
    const order = ['Principales', 'Para compartir', 'Bebidas', 'Postres'];
    return [
      ...order.filter((name) => names.includes(name)),
      ...names.filter((name) => !order.includes(name)),
    ];
  },
  async list(slug: string, page: number, category: string | null, search = '') {
    const normalized = search.normalize('NFD').toLowerCase().replace(/\p{M}/gu, '');
    const { results } = await db
      .prepare(
        `SELECT id,name,short_name,badge_color,description,ingredients,quantity_milli,unit,price_cents,sale_units,digital_orderable,(photo_type IS NOT NULL) AS has_photo,
        EXISTS(SELECT 1 FROM store_available_product_extras e WHERE e.store_slug=store_products.store_slug AND e.product_id=store_products.id) AS has_extras
      FROM store_products WHERE store_slug=? AND ${available} AND (? IS NULL OR catalog_category=?)
      AND (?='' OR instr(lower(name),lower(?))>0 OR instr(lower(description),lower(?))>0
      OR (?<>'' AND (instr(${catalogFoldSql('name')},?)>0 OR instr(${catalogFoldSql('description')},?)>0))) ORDER BY created_at DESC,id DESC LIMIT 25 OFFSET ?`,
      )
      .bind(
        slug,
        category,
        category,
        search,
        search,
        search,
        normalized,
        normalized,
        normalized,
        (page - 1) * 24,
      )
      .all<CustomerProduct>();
    return { products: results.slice(0, 24), next: results.length > 24 };
  },
  async availability(
    slug: string,
    ids: readonly string[],
    detail: string | null,
    since: number | null,
  ) {
    // All reads use one SQLite snapshot, so the sequence always describes the payload.
    // 128 events per store are retained; an older/future cursor gets a full snapshot.
    const row = await db
      .prepare(
        `WITH current AS (
        SELECT s.slug,coalesce(v.version,0) AS version,?4 AS cursor
        FROM stores s LEFT JOIN customer_availability_versions v ON v.store_slug=s.slug WHERE s.slug=?1 AND s.platform_trashed_at IS NULL
      )
      SELECT version,CASE WHEN cursor=version THEN 'unchanged'
        WHEN cursor>=version-128 AND cursor<version THEN 'changes' ELSE 'snapshot' END AS mode,
      CASE WHEN cursor=version THEN NULL WHEN cursor>=version-128 AND cursor<version THEN
        (SELECT json_group_array(json_object(
          'id',store_slug||':'||event_version,'version',event_version,'tiendaId',store_slug,
          'tipo',entity||'_'||state,'entidad',entity,'entidadId',entity_id,'nombre',name,'estado',state,'stock',units))
          FROM (SELECT e.store_slug,e.version AS event_version,e.entity,e.entity_id,e.name,e.state,e.units
            FROM customer_availability_events e
            WHERE e.store_slug=current.slug AND e.version>current.cursor AND e.version<=current.version
              AND ((e.entity='producto' AND e.entity_id IN (SELECT value FROM json_each(?2)))
                OR (e.entity='extra' AND ?3 IS NOT NULL AND (e.product_id IS NULL OR e.product_id=?3)
                  AND EXISTS (SELECT 1 FROM store_products p WHERE p.store_slug=current.slug AND p.id=?3
                    AND p.deleted_at IS NULL AND p.catalog_visible=1)))
            ORDER BY e.version))
        ELSE
          (SELECT json_object(
            'products',json((SELECT json_group_array(json_object('id',id,'sale_units',sale_units))
              FROM store_products WHERE store_slug=current.slug AND ${available}
                AND id IN (SELECT value FROM json_each(?2)))),
            'extras',json((SELECT json_group_array(json_object('id',id,'sold_out',sold_out))
              FROM (SELECT e.id,0 AS sold_out FROM store_product_extras e
                JOIN store_products p ON p.id=e.product_id WHERE p.store_slug=current.slug AND p.id=?3
                  AND p.deleted_at IS NULL AND p.catalog_visible=1
                UNION ALL SELECT x.id,x.sold_out FROM store_extras x
                WHERE x.store_slug=current.slug AND x.active=1 AND EXISTS(SELECT 1 FROM store_products p
                  WHERE p.store_slug=current.slug AND p.id=?3 AND p.deleted_at IS NULL AND p.catalog_visible=1))))))
        END AS payload FROM current`,
      )
      .bind(slug, JSON.stringify(ids), detail, since)
      .first<{
        version: number;
        mode: 'unchanged' | 'changes' | 'snapshot';
        payload: string | null;
      }>();
    if (!row) return null;
    if (row.mode === 'unchanged') return { version: row.version, unchanged: true as const };
    if (row.mode === 'changes') {
      const changes = (JSON.parse(row.payload!) as Array<Record<string, unknown>>).map((change) => {
        if (change.stock === null) delete change.stock;
        return change;
      });
      return { version: row.version, changes };
    }
    const snapshot = JSON.parse(row.payload!) as {
      products: { id: string; sale_units: number }[];
      extras: { id: string; sold_out: number }[];
    };
    return { version: row.version, ...snapshot };
  },
  detail(slug: string, id: string) {
    return db
      .prepare(
        `SELECT id,name,short_name,badge_color,description,ingredients,quantity_milli,unit,price_cents,sale_units,digital_orderable,(photo_type IS NOT NULL) AS has_photo,
      EXISTS(SELECT 1 FROM store_available_product_extras e WHERE e.store_slug=store_products.store_slug AND e.product_id=store_products.id) AS has_extras
      FROM store_products WHERE store_slug=? AND id=? AND ${available}`,
      )
      .bind(slug, id)
      .first<CustomerDetail>();
  },
  photo(slug: string, id: string) {
    return db
      .prepare(
        `SELECT photo,photo_type FROM store_products
      WHERE store_slug=? AND id=? AND ${available} AND photo_type IS NOT NULL`,
      )
      .bind(slug, id)
      .first<{
        photo: Uint8Array | number[] | ArrayBuffer;
        photo_type: 'image/png' | 'image/jpeg' | 'image/webp';
      }>();
  },
  async extras(slug: string, id: string) {
    const { results } = await db
      .prepare(
        `SELECT e.id,e.name,e.label,e.price_cents,e.has_photo,coalesce(x.photo_revision,1) AS photo_revision FROM store_available_product_extras e
      JOIN store_products p ON p.id=e.product_id LEFT JOIN store_extras x ON x.store_slug=e.store_slug AND x.id=e.id
      WHERE p.store_slug=? AND p.id=? AND e.store_slug=p.store_slug
      AND p.deleted_at IS NULL AND p.catalog_visible=1 ORDER BY e.label COLLATE NOCASE,e.id`,
      )
      .bind(slug, id)
      .all<CustomerExtra>();
    return results;
  },
  async cart(session: string, slug: string): Promise<CartItem[]> {
    const { results } = await db
      .prepare(
        `SELECT c.product_id AS id,c.name,c.price_cents,c.sale_units,c.units,c.variant,c.extras_label,CASE WHEN EXISTS(SELECT 1 FROM store_digital_products d WHERE d.store_slug=c.store_slug AND d.id=c.product_id) THEN c.available ELSE 0 END AS available,
      CASE WHEN p.id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM store_digital_products d WHERE d.store_slug=c.store_slug AND d.id=c.product_id) THEN 1 ELSE 0 END AS digital_disabled,
      CASE WHEN p.price_cents=0 AND p.sale_units=0 THEN 1 ELSE 0 END AS price_pending,
      (SELECT json_group_array(json_set(j.value,'$.label',coalesce(e.label,json_extract(j.value,'$.name'))))
       FROM json_each(c.extras_snapshot) j
       LEFT JOIN store_extras e ON e.store_slug=c.store_slug AND e.id=json_extract(j.value,'$.id')) AS extras_snapshot,
      p.quantity_milli,p.unit,(p.photo_type IS NOT NULL) AS has_photo
      FROM customer_cart_priced c LEFT JOIN store_products p ON p.store_slug=c.store_slug AND p.id=c.product_id AND p.deleted_at IS NULL AND p.catalog_visible=1
      WHERE c.session_hash=? AND c.store_slug=? ORDER BY c.name COLLATE NOCASE,c.product_id,c.variant`,
      )
      .bind(session, slug)
      .all<Omit<CartItem, 'available'> & { available: number }>();
    return results.map((row) => ({ ...row, available: row.available === 1 }));
  },
  async reconcileCart(session: string, slug: string, now: number) {
    // All reads and writes run in one D1 batch. Never remove an exhausted extra from
    // a saved cart here; only permanent/administrative retirement changes a variant.
    const liveProduct = `EXISTS(SELECT 1 FROM store_products p WHERE p.store_slug=c.store_slug
      AND p.id=c.product_id AND p.deleted_at IS NULL AND p.catalog_visible=1 AND EXISTS(SELECT 1 FROM store_digital_products d WHERE d.store_slug=p.store_slug AND d.id=p.id))`;
    const retainedExtra = `(EXISTS(SELECT 1 FROM store_extras e WHERE e.store_slug=c.store_slug AND e.id=j.value AND e.active=1)
      OR EXISTS(SELECT 1 FROM store_product_extras e WHERE e.product_id=c.product_id AND e.id=j.value))`;
    const scope = `c.session_hash=?1 AND c.store_slug=?2 AND EXISTS(SELECT 1 FROM customer_sessions s
      WHERE s.token_hash=?1 AND s.idle>?3 AND s.absolute>?3)`;
    const missing = `EXISTS(SELECT 1 FROM json_each(c.variant) j WHERE NOT ${retainedExtra})`;
    const bind = (sql: string) => db.prepare(sql).bind(session, slug, now);
    const changed =
      bind(`SELECT DISTINCT 'producto' AS entity,c.product_id AS id,coalesce(c.name_at_add,'Producto') AS name
      FROM customer_cart_items c WHERE ${scope} AND NOT ${liveProduct}
      UNION SELECT DISTINCT 'extra',j.value,coalesce(e.name,'Extra') FROM customer_cart_items c
      JOIN json_each(c.variant) j LEFT JOIN store_extras e ON e.store_slug=c.store_slug AND e.id=j.value
      WHERE ${scope} AND ${liveProduct} AND NOT ${retainedExtra}`);
    const merge = bind(`WITH revised AS (
      SELECT c.product_id,c.units,c.name_at_add,
        (SELECT json_group_array(id) FROM (SELECT j.value AS id FROM json_each(c.variant) j WHERE ${retainedExtra} ORDER BY j.value)) AS variant
      FROM customer_cart_items c WHERE ${scope} AND ${liveProduct} AND ${missing}
    ) INSERT INTO customer_cart_items(session_hash,store_slug,product_id,units,name_at_add,variant)
      SELECT ?1,?2,product_id,sum(units),min(name_at_add),variant FROM revised GROUP BY product_id,variant
      ON CONFLICT(session_hash,store_slug,product_id,variant) DO UPDATE SET units=customer_cart_items.units+excluded.units`);
    const remove = bind(`DELETE FROM customer_cart_items AS c WHERE ${scope}
      AND (NOT ${liveProduct} OR ${missing})`);
    const [result] = (await db.batch([changed, merge, remove])) as [
      { results: { entity: 'producto' | 'extra'; id: string; name: string }[] },
    ];
    return result.results;
  },
  remove(session: string, slug: string, id: string, now: number, variant = '[]') {
    return db
      .prepare(
        `DELETE FROM customer_cart_items WHERE session_hash=? AND store_slug=? AND product_id=? AND variant=?
      AND EXISTS (SELECT 1 FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?) RETURNING product_id,units`,
      )
      .bind(session, slug, id, variant, session, now, now)
      .first<{ product_id: string; units: number }>();
  },
  adjust(
    session: string,
    slug: string,
    id: string,
    variant: string,
    expected: number,
    step: 1 | -1,
    now: number,
  ) {
    // Decreases can resolve a shortage. Increases recheck all variants and the current
    // sellable stock before changing the expected cart line, in the same statement.
    return db
      .prepare(
        `UPDATE customer_cart_items AS line SET units=units+?1
      WHERE session_hash=?2 AND store_slug=?3 AND product_id=?4 AND variant=?5
      AND units=?6 AND units+?1 BETWEEN 1 AND 999999
      AND EXISTS (SELECT 1 FROM customer_sessions WHERE token_hash=?2 AND idle>?7 AND absolute>?7)
      AND (?1<0 OR EXISTS (SELECT 1 FROM store_products p WHERE p.store_slug=?3 AND p.id=?4
        AND p.deleted_at IS NULL AND p.catalog_visible=1
        AND EXISTS(SELECT 1 FROM store_digital_products d WHERE d.store_slug=p.store_slug AND d.id=p.id)
        AND min(p.sale_units,p.stock_units)>=?1+(SELECT sum(c.units) FROM customer_cart_items c
          WHERE c.session_hash=?2 AND c.store_slug=?3 AND c.product_id=?4)
        AND json_array_length(?5)=(SELECT count(*) FROM json_each(?5) j JOIN store_available_product_extras e
          ON e.store_slug=?3 AND e.product_id=?4 AND e.id=j.value)))
      RETURNING units`,
      )
      .bind(step, session, slug, id, variant, expected, now)
      .first<{ units: number }>();
  },
  add(
    session: string,
    slug: string,
    id: string,
    units: number,
    now: number,
    extras: readonly string[] = [],
    onlyIfAbsent = false,
  ) {
    const variant = CartVariant.fromSelection(extras)?.key ?? null;
    if (variant === null || !InventoryStock.isValidAdjustment(units)) return Promise.resolve(null);
    // INSERT and the combined-unit stock test are one statement. The same product
    // cannot exceed stock by distributing quantities across different variants.
    return db
      .prepare(
        `INSERT INTO customer_cart_items(session_hash,store_slug,product_id,units,name_at_add,variant)
      SELECT ?1,p.store_slug,p.id,?2,p.name,?3 FROM store_products p
      WHERE p.store_slug=?4 AND p.id=?5 AND p.deleted_at IS NULL AND p.catalog_visible=1
      AND EXISTS(SELECT 1 FROM store_digital_products d WHERE d.store_slug=p.store_slug AND d.id=p.id)
      AND min(p.sale_units,p.stock_units)>=?2+coalesce((SELECT sum(c.units) FROM customer_cart_items c
        WHERE c.session_hash=?1 AND c.store_slug=?4 AND c.product_id=?5),0)
      AND json_array_length(?3)=(SELECT count(*) FROM json_each(?3) j JOIN store_available_product_extras e ON e.store_slug=p.store_slug AND e.product_id=p.id AND e.id=j.value)
      AND EXISTS (SELECT 1 FROM customer_sessions WHERE token_hash=?1 AND idle>?6 AND absolute>?6)
      AND (?7=0 OR NOT EXISTS (SELECT 1 FROM customer_cart_items WHERE session_hash=?1 AND store_slug=?4 AND product_id=?5 AND variant=?3))
      AND (EXISTS (SELECT 1 FROM customer_cart_items WHERE session_hash=?1 AND store_slug=?4 AND product_id=?5 AND variant=?3) OR
           (SELECT count(*) FROM customer_cart_items WHERE session_hash=?1 AND store_slug=?4)<50)
      ON CONFLICT(session_hash,store_slug,product_id,variant) DO UPDATE SET units=customer_cart_items.units+excluded.units,name_at_add=excluded.name_at_add
      RETURNING units`,
      )
      .bind(session, units, variant, slug, id, now, Number(onlyIfAbsent))
      .first<{ units: number }>();
  },
});
