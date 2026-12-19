-- A per-shop sequence and bounded outbox share the very same SQLite statement
-- or transaction as the write, including the stock decrement at checkout.
CREATE TABLE customer_availability_versions (
  store_slug TEXT PRIMARY KEY NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK(version>0)
);
--> statement-breakpoint
CREATE TABLE customer_availability_events (
  store_slug TEXT NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK(version>0),
  entity TEXT NOT NULL CHECK(entity IN ('producto','extra')),
  entity_id TEXT NOT NULL,
  product_id TEXT,
  name TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('disponible','agotado','retirado')),
  units INTEGER,
  PRIMARY KEY(store_slug,version)
) WITHOUT ROWID;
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
CREATE TRIGGER customer_availability_extra_added AFTER INSERT ON store_extras
WHEN NEW.active=1
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES (NEW.store_slug,1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'extra',NEW.id,NULL,NEW.name,CASE WHEN NEW.sold_out=1 THEN 'agotado' ELSE 'disponible' END,NULL
    FROM customer_availability_versions WHERE store_slug=NEW.store_slug;
  DELETE FROM customer_availability_events
    WHERE store_slug=NEW.store_slug AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=NEW.store_slug);
END;
--> statement-breakpoint
CREATE TRIGGER customer_availability_extra_changed AFTER UPDATE OF active, sold_out ON store_extras
WHEN NEW.active<>OLD.active OR (NEW.active=1 AND NEW.sold_out<>OLD.sold_out)
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES (NEW.store_slug,1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'extra',NEW.id,NULL,CASE WHEN NEW.active=1 THEN NEW.name ELSE OLD.name END,CASE WHEN NEW.active=0 THEN 'retirado' ELSE CASE WHEN NEW.sold_out=1 THEN 'agotado' ELSE 'disponible' END END,NULL
    FROM customer_availability_versions WHERE store_slug=NEW.store_slug;
  DELETE FROM customer_availability_events
    WHERE store_slug=NEW.store_slug AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=NEW.store_slug);
END;
--> statement-breakpoint
CREATE TRIGGER customer_availability_extra_removed AFTER DELETE ON store_extras
WHEN OLD.active=1
BEGIN
  INSERT INTO customer_availability_versions(store_slug,version) VALUES (OLD.store_slug,1)
    ON CONFLICT(store_slug) DO UPDATE SET version=version+1;
  INSERT INTO customer_availability_events(store_slug,version,entity,entity_id,product_id,name,state,units)
    SELECT store_slug,version,'extra',OLD.id,NULL,OLD.name,'retirado',NULL
    FROM customer_availability_versions WHERE store_slug=OLD.store_slug;
  DELETE FROM customer_availability_events
    WHERE store_slug=OLD.store_slug AND version<=(SELECT version-128 FROM customer_availability_versions WHERE store_slug=OLD.store_slug);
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
