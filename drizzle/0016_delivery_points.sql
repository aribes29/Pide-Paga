-- Real delivery points are configured by verified store owners; no example addresses are seeded.
CREATE TABLE delivery_points (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id)=36),
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  kind TEXT NOT NULL CHECK (kind IN ('table','pickup')),
  code TEXT NOT NULL COLLATE NOCASE CHECK (length(code) BETWEEN 1 AND 32
    AND code GLOB '[A-Z0-9]*' AND code NOT GLOB '*[^A-Z0-9_-]*'),
  name TEXT CHECK (name IS NULL OR (name=trim(name) AND length(name) BETWEEN 1 AND 120)),
  address TEXT CHECK (address IS NULL OR (address=trim(address) AND length(address) BETWEEN 1 AND 240)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (typeof(active)='integer' AND active IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_active_delivery_code ON delivery_points(store_slug,code) WHERE active=1;
--> statement-breakpoint
CREATE INDEX delivery_points_store_active_kind ON delivery_points(store_slug,active,kind,code);
--> statement-breakpoint
ALTER TABLE store_login_flows ADD COLUMN delivery_point_id TEXT;
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_point_id TEXT REFERENCES delivery_points(id);
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_point_kind TEXT CHECK (delivery_point_kind IN ('table','pickup'));
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_point_code TEXT;
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_point_name TEXT;
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_point_address TEXT;
--> statement-breakpoint
CREATE TRIGGER delivery_point_order_consistency BEFORE INSERT ON customer_orders
WHEN (NEW.delivery_point_id IS NULL AND (NEW.delivery_point_kind IS NOT NULL OR NEW.delivery_point_code IS NOT NULL
       OR NEW.delivery_point_name IS NOT NULL OR NEW.delivery_point_address IS NOT NULL))
  OR (NEW.delivery_point_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM delivery_points d WHERE d.id=NEW.delivery_point_id AND d.store_slug=NEW.store_slug AND d.active=1
      AND d.kind IS NEW.delivery_point_kind AND d.code IS NEW.delivery_point_code
      AND d.name IS NEW.delivery_point_name AND d.address IS NEW.delivery_point_address
  ))
BEGIN
  SELECT RAISE(ABORT,'invalid delivery point');
END;
