-- Price 0 is an unset provisional price, never a free sale. Rebuild the parent and both referencing tables without disabling foreign keys or cascading existing carts/extras. Copies are checked before removing the old tables. Recreate every pre-existing dependent view, trigger and index.
DROP TRIGGER catalog_translations_product_delete;
--> statement-breakpoint
DROP TRIGGER catalog_translations_product_extra_delete;
--> statement-breakpoint
DROP TRIGGER complete_customer_order;
--> statement-breakpoint
DROP TRIGGER customer_availability_legacy_extra_delete;
--> statement-breakpoint
DROP TRIGGER customer_availability_legacy_extra_insert;
--> statement-breakpoint
DROP TRIGGER customer_availability_product_added;
--> statement-breakpoint
DROP TRIGGER customer_availability_product_changed;
--> statement-breakpoint
DROP TRIGGER customer_availability_product_removed;
--> statement-breakpoint
DROP TRIGGER noctiva_demo_natural_extras;
--> statement-breakpoint
DROP TRIGGER store_product_category_insert;
--> statement-breakpoint
DROP TRIGGER store_product_category_rename;
--> statement-breakpoint
DROP TRIGGER store_product_category_update;
--> statement-breakpoint
DROP TRIGGER store_product_publish_on_insert;
--> statement-breakpoint
DROP TRIGGER store_product_publish_on_sale;
--> statement-breakpoint
DROP VIEW customer_cart_priced;
--> statement-breakpoint
DROP VIEW store_available_product_extras;
--> statement-breakpoint
DROP VIEW store_catalog_translation_desired;
--> statement-breakpoint
DROP VIEW store_catalog_translation_fields;
--> statement-breakpoint
DROP VIEW store_digital_products;
--> statement-breakpoint
DROP INDEX store_products_by_store;
--> statement-breakpoint
DROP INDEX store_products_trash_by_store;
--> statement-breakpoint
ALTER TABLE store_products RENAME TO store_products_before_provisional;
--> statement-breakpoint
ALTER TABLE customer_cart_items RENAME TO customer_cart_items_before_provisional;
--> statement-breakpoint
ALTER TABLE store_product_extras RENAME TO store_product_extras_before_provisional;
--> statement-breakpoint
CREATE TABLE "store_products" (
  id TEXT PRIMARY KEY NOT NULL,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 0 AND 1000),
  ingredients TEXT CHECK (ingredients IS NULL OR length(ingredients) BETWEEN 1 AND 1000),
  quantity_milli INTEGER CHECK (quantity_milli IS NULL OR quantity_milli BETWEEN 1 AND 999999999),
  unit TEXT CHECK (unit IS NULL OR unit IN ('g','kg','ml','l','ud')),
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents)='integer' AND price_cents BETWEEN 0 AND 99999999),
  photo BLOB CHECK (photo IS NULL OR length(photo) BETWEEN 1 AND 1500000),
  photo_type TEXT CHECK (photo_type IS NULL OR photo_type IN ('image/jpeg','image/png','image/webp')),
  created_at INTEGER NOT NULL, deleted_at INTEGER, stock_units INTEGER NOT NULL DEFAULT 0 CHECK (stock_units BETWEEN 0 AND 999999 AND typeof(stock_units)='integer'), sale_units INTEGER NOT NULL DEFAULT 0
  CHECK (typeof(sale_units) = 'integer' AND sale_units BETWEEN 0 AND stock_units), catalog_category TEXT
  CHECK (catalog_category IS NULL OR length(trim(catalog_category)) BETWEEN 1 AND 100), catalog_visible INTEGER NOT NULL DEFAULT 0 CHECK (catalog_visible IN (0,1)), short_name TEXT
  CHECK (short_name IS NULL OR length(short_name) <= 24), badge_color TEXT
  CHECK (badge_color IS NULL OR (length(badge_color)=7 AND substr(badge_color,1,1)='#' AND trim(substr(badge_color,2),'0123456789ABCDEFabcdef')='')), import_price_text TEXT CHECK(import_price_text IS NULL OR length(import_price_text)<=80), digital_orderable INTEGER NOT NULL DEFAULT 1 CHECK(digital_orderable IN (0,1)),
  import_price_evidence TEXT CHECK(import_price_evidence IS NULL OR (json_valid(import_price_evidence) AND length(import_price_evidence)<=16000)),
  CHECK ((quantity_milli IS NULL) = (unit IS NULL)),
  CHECK (unit <> 'ud' OR quantity_milli % 1000 = 0),
  CHECK ((photo IS NULL) = (photo_type IS NULL)),
  CHECK (price_cents>0 OR sale_units=0)
);
--> statement-breakpoint
CREATE TABLE "customer_cart_items" (
  session_hash TEXT NOT NULL REFERENCES customer_sessions(token_hash) ON DELETE CASCADE,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  product_id TEXT NOT NULL REFERENCES store_products(id) ON DELETE CASCADE,
  units INTEGER NOT NULL CHECK (typeof(units)='integer' AND units BETWEEN 1 AND 999999),
  name_at_add TEXT,
  variant TEXT NOT NULL DEFAULT '[]' CHECK(length(variant) BETWEEN 2 AND 300 AND json_valid(variant) AND json_type(variant)='array' AND json_array_length(variant)<=8),
  PRIMARY KEY (session_hash,store_slug,product_id,variant)
);
--> statement-breakpoint
CREATE TABLE store_product_extras (
  product_id TEXT NOT NULL REFERENCES store_products(id) ON DELETE CASCADE,
  id TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 32),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents)='integer' AND price_cents BETWEEN 0 AND 99999999),
  PRIMARY KEY (product_id,id)
);
--> statement-breakpoint
INSERT INTO store_products(id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,deleted_at,stock_units,sale_units,catalog_category,catalog_visible,short_name,badge_color,import_price_text,digital_orderable) SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,deleted_at,stock_units,sale_units,catalog_category,catalog_visible,short_name,badge_color,import_price_text,digital_orderable FROM store_products_before_provisional;
--> statement-breakpoint
INSERT INTO customer_cart_items(session_hash,store_slug,product_id,units,name_at_add,variant) SELECT session_hash,store_slug,product_id,units,name_at_add,variant FROM customer_cart_items_before_provisional;
--> statement-breakpoint
INSERT INTO store_product_extras(product_id,id,name,price_cents) SELECT product_id,id,name,price_cents FROM store_product_extras_before_provisional;
--> statement-breakpoint
CREATE TABLE provisional_migration_verify (ok INTEGER NOT NULL CHECK(ok=1));
--> statement-breakpoint
INSERT INTO provisional_migration_verify SELECT CASE WHEN NOT EXISTS(SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,deleted_at,stock_units,sale_units,catalog_category,catalog_visible,short_name,badge_color,import_price_text,digital_orderable FROM store_products_before_provisional EXCEPT SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,deleted_at,stock_units,sale_units,catalog_category,catalog_visible,short_name,badge_color,import_price_text,digital_orderable FROM store_products) AND NOT EXISTS(SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,deleted_at,stock_units,sale_units,catalog_category,catalog_visible,short_name,badge_color,import_price_text,digital_orderable FROM store_products EXCEPT SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,deleted_at,stock_units,sale_units,catalog_category,catalog_visible,short_name,badge_color,import_price_text,digital_orderable FROM store_products_before_provisional) THEN 1 ELSE 0 END;
--> statement-breakpoint
INSERT INTO provisional_migration_verify SELECT CASE WHEN NOT EXISTS(SELECT session_hash,store_slug,product_id,units,name_at_add,variant FROM customer_cart_items_before_provisional EXCEPT SELECT session_hash,store_slug,product_id,units,name_at_add,variant FROM customer_cart_items) AND NOT EXISTS(SELECT session_hash,store_slug,product_id,units,name_at_add,variant FROM customer_cart_items EXCEPT SELECT session_hash,store_slug,product_id,units,name_at_add,variant FROM customer_cart_items_before_provisional) THEN 1 ELSE 0 END;
--> statement-breakpoint
INSERT INTO provisional_migration_verify SELECT CASE WHEN NOT EXISTS(SELECT product_id,id,name,price_cents FROM store_product_extras_before_provisional EXCEPT SELECT product_id,id,name,price_cents FROM store_product_extras) AND NOT EXISTS(SELECT product_id,id,name,price_cents FROM store_product_extras EXCEPT SELECT product_id,id,name,price_cents FROM store_product_extras_before_provisional) THEN 1 ELSE 0 END;
--> statement-breakpoint
DROP TABLE store_product_extras_before_provisional;
--> statement-breakpoint
DROP TABLE customer_cart_items_before_provisional;
--> statement-breakpoint
DROP TABLE store_products_before_provisional;
--> statement-breakpoint
DROP TABLE provisional_migration_verify;
--> statement-breakpoint
CREATE INDEX store_products_by_store ON store_products(store_slug,created_at DESC,id DESC);
--> statement-breakpoint
CREATE INDEX store_products_trash_by_store ON store_products(store_slug,deleted_at DESC,id DESC) WHERE deleted_at IS NOT NULL;
--> statement-breakpoint
CREATE VIEW store_available_product_extras AS
  SELECT p.store_slug,e.product_id,e.id,e.name,e.name AS label,e.price_cents,0 AS has_photo
    FROM store_product_extras e JOIN store_products p ON p.id=e.product_id
  UNION ALL
  SELECT x.store_slug,p.id,x.id,x.name,x.label,x.price_cents,x.photo_type IS NOT NULL
    FROM store_extras x JOIN store_products p ON p.store_slug=x.store_slug
    WHERE x.active=1 AND x.sold_out=0;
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
  CASE WHEN deleted_at IS NULL AND catalog_visible=1 AND base_cents>0 AND sale_units>=combined_units AND stock_units>=combined_units
      AND valid_extras=json_array_length(variant) THEN 1 ELSE 0 END AS available
FROM enriched;
--> statement-breakpoint
CREATE VIEW store_catalog_translation_fields AS
  -- D1 limits the number of terms in a compound SELECT. Group fields using VALUES.
  SELECT p.store_slug,'product' AS entity_kind,p.id AS entity_id,f.column1 AS field,
    CASE f.column1 WHEN 'name' THEN p.name WHEN 'description' THEN p.description ELSE p.ingredients END AS source_text
    FROM store_products p CROSS JOIN (VALUES ('name'),('description'),('ingredients')) f WHERE p.deleted_at IS NULL
  UNION ALL SELECT e.store_slug,'extra',e.id,f.column1,
    CASE f.column1 WHEN 'name' THEN e.name ELSE e.label END
    FROM store_extras e CROSS JOIN (VALUES ('name'),('label')) f
  UNION ALL SELECT p.store_slug,'product_extra',p.id||':'||x.id,'name',x.name FROM store_product_extras x JOIN store_products p ON p.id=x.product_id WHERE p.deleted_at IS NULL;
--> statement-breakpoint
CREATE VIEW store_catalog_translation_desired AS
  SELECT f.*,lang.column1 AS language,g.source_language,g.protected_terms,g.revision,s.name AS store_name
  FROM store_catalog_translation_fields f JOIN store_catalog_translation_settings g ON g.store_slug=f.store_slug
  JOIN stores s ON s.slug=f.store_slug
  CROSS JOIN (VALUES ('es'),('ca'),('en'),('fr'),('de'),('nl')) lang
  WHERE g.enabled=1 AND s.platform_trashed_at IS NULL AND lang.column1<>g.source_language
    AND f.source_text IS NOT NULL AND length(trim(f.source_text)) BETWEEN 1 AND 1000;
--> statement-breakpoint
CREATE VIEW store_digital_products AS
SELECT p.store_slug,p.id FROM store_products p JOIN stores s ON s.slug=p.store_slug
WHERE s.platform_trashed_at IS NULL AND p.price_cents>0 AND (s.order_mode='full' OR (s.order_mode='partial' AND p.digital_orderable=1));
--> statement-breakpoint
CREATE TRIGGER catalog_translations_product_delete AFTER DELETE ON store_products
BEGIN
  DELETE FROM store_catalog_translations WHERE store_slug=OLD.store_slug
    AND ((entity_kind='product' AND entity_id=OLD.id)
      OR (entity_kind='product_extra' AND substr(entity_id,1,length(OLD.id)+1)=OLD.id||':'));
END;
--> statement-breakpoint
CREATE TRIGGER catalog_translations_product_extra_delete AFTER DELETE ON store_product_extras
BEGIN
  DELETE FROM store_catalog_translations WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=OLD.product_id)
    AND entity_kind='product_extra' AND entity_id=OLD.product_id||':'||OLD.id;
END;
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
--> statement-breakpoint
CREATE TRIGGER customer_availability_legacy_extra_delete AFTER DELETE ON store_product_extras
WHEN EXISTS (SELECT 1 FROM store_products WHERE id=OLD.product_id AND catalog_visible=1 AND deleted_at IS NULL)
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES ((SELECT store_slug FROM store_products WHERE id=OLD.product_id AND catalog_visible=1 AND deleted_at IS NULL),1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'extra',OLD.id,OLD.product_id,OLD.name,'retirado',NULL
    FROM customer_availability_versions WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=OLD.product_id AND catalog_visible=1 AND deleted_at IS NULL);
  DELETE FROM customer_availability_events
    WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=OLD.product_id AND catalog_visible=1 AND deleted_at IS NULL) AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=OLD.product_id AND catalog_visible=1 AND deleted_at IS NULL));
END;
--> statement-breakpoint
CREATE TRIGGER customer_availability_legacy_extra_insert AFTER INSERT ON store_product_extras
WHEN EXISTS (SELECT 1 FROM store_products WHERE id=NEW.product_id AND catalog_visible=1 AND deleted_at IS NULL)
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES ((SELECT store_slug FROM store_products WHERE id=NEW.product_id AND catalog_visible=1 AND deleted_at IS NULL),1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'extra',NEW.id,NEW.product_id,NEW.name,'disponible',NULL
    FROM customer_availability_versions WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=NEW.product_id AND catalog_visible=1 AND deleted_at IS NULL);
  DELETE FROM customer_availability_events
    WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=NEW.product_id AND catalog_visible=1 AND deleted_at IS NULL) AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=NEW.product_id AND catalog_visible=1 AND deleted_at IS NULL));
END;
--> statement-breakpoint
CREATE TRIGGER customer_availability_product_added AFTER INSERT ON store_products
WHEN (NEW.catalog_visible=1 AND NEW.deleted_at IS NULL)
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES (NEW.store_slug,1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'producto',NEW.id,NULL,NEW.name,CASE WHEN NEW.sale_units=0 THEN 'agotado' ELSE 'disponible' END,NEW.sale_units
    FROM customer_availability_versions WHERE store_slug=NEW.store_slug;
  DELETE FROM customer_availability_events
    WHERE store_slug=NEW.store_slug AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=NEW.store_slug);
END;
--> statement-breakpoint
CREATE TRIGGER customer_availability_product_changed AFTER UPDATE OF catalog_visible, deleted_at, sale_units ON store_products
WHEN (OLD.catalog_visible=1 AND OLD.deleted_at IS NULL) <> (NEW.catalog_visible=1 AND NEW.deleted_at IS NULL) OR ((NEW.catalog_visible=1 AND NEW.deleted_at IS NULL) AND OLD.sale_units<>NEW.sale_units)
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES (NEW.store_slug,1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'producto',NEW.id,NULL,CASE WHEN NEW.catalog_visible=1 AND NEW.deleted_at IS NULL THEN NEW.name ELSE OLD.name END,CASE WHEN NOT (NEW.catalog_visible=1 AND NEW.deleted_at IS NULL) THEN 'retirado' ELSE CASE WHEN NEW.sale_units=0 THEN 'agotado' ELSE 'disponible' END END,CASE WHEN (NEW.catalog_visible=1 AND NEW.deleted_at IS NULL) THEN NEW.sale_units END
    FROM customer_availability_versions WHERE store_slug=NEW.store_slug;
  DELETE FROM customer_availability_events
    WHERE store_slug=NEW.store_slug AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=NEW.store_slug);
END;
--> statement-breakpoint
CREATE TRIGGER customer_availability_product_removed AFTER DELETE ON store_products
WHEN (OLD.catalog_visible=1 AND OLD.deleted_at IS NULL)
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES (OLD.store_slug,1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'producto',OLD.id,NULL,OLD.name,'retirado',NULL
    FROM customer_availability_versions WHERE store_slug=OLD.store_slug;
  DELETE FROM customer_availability_events
    WHERE store_slug=OLD.store_slug AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=OLD.store_slug);
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_demo_natural_extras AFTER INSERT ON store_products
WHEN NEW.store_slug='noctiva' AND NEW.id='64feea24-ad0d-58a0-b266-f9fa4c669c4d'
BEGIN
  INSERT INTO store_product_extras(product_id,id,name,price_cents)
    VALUES (NEW.id,'canela','Canela',30),(NEW.id,'semillas','Mezcla de semillas',60);
END;
--> statement-breakpoint
CREATE TRIGGER store_product_category_insert AFTER INSERT ON store_products
WHEN NEW.catalog_category IS NOT NULL
BEGIN
  INSERT INTO store_product_categories(store_slug,name)
  SELECT NEW.store_slug,NEW.catalog_category WHERE NOT EXISTS (
    SELECT 1 FROM store_product_categories WHERE store_slug=NEW.store_slug AND name=NEW.catalog_category
  );
END;
--> statement-breakpoint
CREATE TRIGGER store_product_category_rename AFTER UPDATE OF name ON store_product_categories
BEGIN
  UPDATE store_products SET catalog_category=NEW.name WHERE store_slug=OLD.store_slug AND catalog_category=OLD.name;
END;
--> statement-breakpoint
CREATE TRIGGER store_product_category_update AFTER UPDATE OF catalog_category ON store_products
WHEN NEW.catalog_category IS NOT NULL
BEGIN
  INSERT INTO store_product_categories(store_slug,name)
  SELECT NEW.store_slug,NEW.catalog_category WHERE NOT EXISTS (
    SELECT 1 FROM store_product_categories WHERE store_slug=NEW.store_slug AND name=NEW.catalog_category
  );
END;
--> statement-breakpoint
CREATE TRIGGER store_product_publish_on_insert AFTER INSERT ON store_products
WHEN NEW.catalog_visible=0 AND (NEW.sale_units>0 OR (NEW.store_slug='noctiva' AND NEW.id='d7abf319-8483-51bb-ab46-e5c715643087'))
BEGIN UPDATE store_products SET catalog_visible=1 WHERE id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER store_product_publish_on_sale AFTER UPDATE OF sale_units ON store_products
WHEN NEW.catalog_visible=0 AND NEW.sale_units>0
BEGIN UPDATE store_products SET catalog_visible=1 WHERE id=NEW.id; END;
