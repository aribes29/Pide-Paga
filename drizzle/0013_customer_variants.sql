-- A published product remains in the customer catalogue after selling out.
-- A newly created, unpublished product is not visible until it is put on sale.
ALTER TABLE store_products ADD COLUMN catalog_visible INTEGER NOT NULL DEFAULT 0 CHECK (catalog_visible IN (0,1));
--> statement-breakpoint
UPDATE store_products SET catalog_visible=1
WHERE sale_units>0 OR (store_slug='noctiva' AND id='d7abf319-8483-51bb-ab46-e5c715643087')
  OR EXISTS (
    SELECT 1 FROM customer_order_lines l JOIN customer_orders o ON o.id=l.order_id
    WHERE l.product_id=store_products.id AND o.store_slug=store_products.store_slug
  );
--> statement-breakpoint
CREATE TRIGGER store_product_publish_on_insert AFTER INSERT ON store_products
WHEN NEW.catalog_visible=0 AND (NEW.sale_units>0 OR (NEW.store_slug='noctiva' AND NEW.id='d7abf319-8483-51bb-ab46-e5c715643087'))
BEGIN UPDATE store_products SET catalog_visible=1 WHERE id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER store_product_publish_on_sale AFTER UPDATE OF sale_units ON store_products
WHEN NEW.catalog_visible=0 AND NEW.sale_units>0
BEGIN UPDATE store_products SET catalog_visible=1 WHERE id=NEW.id; END;
--> statement-breakpoint
CREATE TABLE store_product_extras (
  product_id TEXT NOT NULL REFERENCES store_products(id) ON DELETE CASCADE,
  id TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 32),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents)='integer' AND price_cents BETWEEN 0 AND 99999999),
  PRIMARY KEY (product_id,id)
);
--> statement-breakpoint
INSERT INTO store_product_extras(product_id,id,name,price_cents)
  SELECT id,'canela','Canela',30 FROM store_products
    WHERE store_slug='noctiva' AND id='64feea24-ad0d-58a0-b266-f9fa4c669c4d'
  UNION ALL
  SELECT id,'semillas','Mezcla de semillas',60 FROM store_products
    WHERE store_slug='noctiva' AND id='64feea24-ad0d-58a0-b266-f9fa4c669c4d';
--> statement-breakpoint
-- The fixture may apply the demo catalog after the schema.
CREATE TRIGGER noctiva_demo_natural_extras AFTER INSERT ON store_products
WHEN NEW.store_slug='noctiva' AND NEW.id='64feea24-ad0d-58a0-b266-f9fa4c669c4d'
BEGIN
  INSERT INTO store_product_extras(product_id,id,name,price_cents)
    VALUES (NEW.id,'canela','Canela',30),(NEW.id,'semillas','Mezcla de semillas',60);
END;
--> statement-breakpoint
DROP TRIGGER complete_customer_order;
--> statement-breakpoint
CREATE TABLE customer_cart_items_variants (
  session_hash TEXT NOT NULL REFERENCES customer_sessions(token_hash) ON DELETE CASCADE,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  product_id TEXT NOT NULL REFERENCES store_products(id) ON DELETE CASCADE,
  units INTEGER NOT NULL CHECK (typeof(units)='integer' AND units BETWEEN 1 AND 999999),
  name_at_add TEXT,
  variant TEXT NOT NULL DEFAULT '[]' CHECK(length(variant) BETWEEN 2 AND 300 AND json_valid(variant) AND json_type(variant)='array' AND json_array_length(variant)<=8),
  PRIMARY KEY (session_hash,store_slug,product_id,variant)
);
--> statement-breakpoint
INSERT INTO customer_cart_items_variants(session_hash,store_slug,product_id,units,name_at_add)
  SELECT session_hash,store_slug,product_id,units,name_at_add FROM customer_cart_items;
--> statement-breakpoint
DROP TABLE customer_cart_items;
--> statement-breakpoint
ALTER TABLE customer_cart_items_variants RENAME TO customer_cart_items;
--> statement-breakpoint
CREATE TABLE customer_order_lines_variants (
  order_id TEXT NOT NULL REFERENCES customer_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_cents INTEGER NOT NULL CHECK(unit_cents>=0),
  units INTEGER NOT NULL CHECK(units>0),
  variant TEXT NOT NULL DEFAULT '[]',
  extras_label TEXT NOT NULL DEFAULT '',
  extras_snapshot TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(extras_snapshot) AND json_type(extras_snapshot)='array'),
  PRIMARY KEY(order_id,product_id,variant)
);
--> statement-breakpoint
INSERT INTO customer_order_lines_variants(order_id,product_id,name,unit_cents,units)
  SELECT order_id,product_id,name,unit_cents,units FROM customer_order_lines;
--> statement-breakpoint
DROP TABLE customer_order_lines;
--> statement-breakpoint
ALTER TABLE customer_order_lines_variants RENAME TO customer_order_lines;
--> statement-breakpoint
CREATE VIEW customer_cart_priced AS
WITH enriched AS (
  SELECT c.session_hash,c.store_slug,c.product_id,c.variant,c.units,c.name_at_add,p.name AS product_name,
    p.price_cents AS base_cents,p.sale_units,p.stock_units,p.deleted_at,p.catalog_visible,
    sum(c.units) OVER (PARTITION BY c.session_hash,c.store_slug,c.product_id) AS combined_units,
    (SELECT count(*) FROM json_each(c.variant) j JOIN store_product_extras e ON e.product_id=c.product_id AND e.id=j.value) AS valid_extras,
    (SELECT coalesce(sum(e.price_cents),0) FROM json_each(c.variant) j JOIN store_product_extras e ON e.product_id=c.product_id AND e.id=j.value) AS extra_cents,
    (SELECT group_concat(name,', ') FROM (SELECT e.name FROM json_each(c.variant) j JOIN store_product_extras e ON e.product_id=c.product_id AND e.id=j.value ORDER BY e.id)) AS extra_names,
    (SELECT json_group_array(json(item)) FROM (SELECT json_object('id',e.id,'name',e.name,'price_cents',e.price_cents) item
      FROM json_each(c.variant) j JOIN store_product_extras e ON e.product_id=c.product_id AND e.id=j.value ORDER BY e.id)) AS extra_snapshot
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
--> statement-breakpoint
CREATE TRIGGER complete_customer_order
AFTER INSERT ON customer_orders
WHEN NEW.checkout_source IS NOT NULL
BEGIN
  INSERT INTO customer_order_lines(order_id,product_id,name,unit_cents,units,variant,extras_label,extras_snapshot)
    SELECT NEW.id,c.product_id,c.name,c.price_cents,c.units,c.variant,c.extras_label,c.extras_snapshot
    FROM customer_cart_priced c WHERE c.session_hash=NEW.checkout_source AND c.store_slug=NEW.store_slug;
  UPDATE store_products
    SET stock_units=stock_units-(SELECT sum(units) FROM customer_order_lines WHERE order_id=NEW.id AND product_id=store_products.id),
        sale_units=sale_units-(SELECT sum(units) FROM customer_order_lines WHERE order_id=NEW.id AND product_id=store_products.id)
    WHERE store_slug=NEW.store_slug AND id IN (SELECT product_id FROM customer_order_lines WHERE order_id=NEW.id);
  DELETE FROM customer_cart_items WHERE session_hash=NEW.checkout_source AND store_slug=NEW.store_slug;
  UPDATE customer_orders SET checkout_source=NULL WHERE id=NEW.id;
END;
