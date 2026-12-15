-- Extras managed once per store. Existing product-specific modifiers are retained.
CREATE TABLE store_extras (
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  id TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 32 AND substr(id,1,1)='_'),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 24),
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents)='integer' AND price_cents BETWEEN 0 AND 99999999),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  photo BLOB,
  photo_type TEXT CHECK (photo_type IN ('image/jpeg','image/png','image/webp')),
  PRIMARY KEY(store_slug,id),
  CHECK ((photo IS NULL) = (photo_type IS NULL))
);
--> statement-breakpoint
CREATE VIEW store_available_product_extras AS
  SELECT p.store_slug,e.product_id,e.id,e.name,e.name AS label,e.price_cents,0 AS has_photo
    FROM store_product_extras e JOIN store_products p ON p.id=e.product_id
  UNION ALL
  SELECT x.store_slug,p.id,x.id,x.name,x.label,x.price_cents,x.photo_type IS NOT NULL
    FROM store_extras x JOIN store_products p ON p.store_slug=x.store_slug
    WHERE x.active=1;
--> statement-breakpoint
DROP VIEW customer_cart_priced;
--> statement-breakpoint
CREATE VIEW customer_cart_priced AS
WITH enriched AS (
  SELECT c.session_hash,c.store_slug,c.product_id,c.variant,c.units,c.name_at_add,p.name AS product_name,
    p.price_cents AS base_cents,p.sale_units,p.stock_units,p.deleted_at,p.catalog_visible,
    sum(c.units) OVER (PARTITION BY c.session_hash,c.store_slug,c.product_id) AS combined_units,
    (SELECT count(*) FROM json_each(c.variant) j JOIN store_available_product_extras e ON e.store_slug=c.store_slug AND e.product_id=c.product_id AND e.id=j.value) AS valid_extras,
    (SELECT coalesce(sum(e.price_cents),0) FROM json_each(c.variant) j JOIN store_available_product_extras e ON e.store_slug=c.store_slug AND e.product_id=c.product_id AND e.id=j.value) AS extra_cents,
    (SELECT group_concat(name,', ') FROM (SELECT e.name FROM json_each(c.variant) j JOIN store_available_product_extras e ON e.store_slug=c.store_slug AND e.product_id=c.product_id AND e.id=j.value ORDER BY e.id)) AS extra_names,
    (SELECT json_group_array(json(item)) FROM (SELECT json_object('id',e.id,'name',e.name,'price_cents',e.price_cents) item
      FROM json_each(c.variant) j JOIN store_available_product_extras e ON e.store_slug=c.store_slug AND e.product_id=c.product_id AND e.id=j.value ORDER BY e.id)) AS extra_snapshot
  FROM customer_cart_items c LEFT JOIN store_products p ON p.id=c.product_id AND p.store_slug=c.store_slug
)
SELECT session_hash,store_slug,product_id,variant,units,
  CASE WHEN deleted_at IS NULL AND catalog_visible=1 AND sale_units>0 THEN product_name ELSE name_at_add END AS name,
  base_cents+extra_cents AS price_cents,
  CASE WHEN deleted_at IS NULL AND catalog_visible=1 THEN sale_units ELSE 0 END AS sale_units,
  coalesce(extra_names,'') AS extras_label,extra_snapshot AS extras_snapshot,
  CASE WHEN deleted_at IS NULL AND catalog_visible=1 AND sale_units>=combined_units AND stock_units>=combined_units
      AND valid_extras=json_array_length(variant) THEN 1 ELSE 0 END AS available
FROM enriched;
