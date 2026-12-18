-- Preserve all operating settings while extending the configured service radius.
CREATE TABLE store_operating_settings_next (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug),
  address TEXT NOT NULL DEFAULT '',
  latitude REAL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude BETWEEN -180 AND 180),
  home_delivery INTEGER NOT NULL DEFAULT 0 CHECK (home_delivery IN (0,1)),
  radius_km INTEGER NOT NULL DEFAULT 3 CHECK (radius_km BETWEEN 1 AND 500),
  hours_json TEXT NOT NULL DEFAULT '{}',
  pickup_enabled INTEGER NOT NULL DEFAULT 1 CHECK (pickup_enabled IN (0,1)),
  shipping_cents INTEGER NOT NULL DEFAULT 0 CHECK (shipping_cents BETWEEN 0 AND 9999999),
  free_shipping_cents INTEGER CHECK (free_shipping_cents BETWEEN 1 AND 9999999),
  minimum_order_cents INTEGER NOT NULL DEFAULT 0 CHECK (minimum_order_cents BETWEEN 0 AND 9999999),
  lead_hours INTEGER NOT NULL DEFAULT 0 CHECK (lead_hours IN (0,1,2,4,8,12,24,48,72)),
  payment_json TEXT CHECK (payment_json IS NULL OR (json_valid(payment_json) AND json_type(payment_json)='array')),
  exceptions_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(exceptions_json) AND json_type(exceptions_json)='array'),
  contact_phone TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '', contact_whatsapp TEXT NOT NULL DEFAULT '',
  directory_category TEXT, directory_locality TEXT,
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CHECK (home_delivery=0 OR (address<>'' AND latitude IS NOT NULL))
);
--> statement-breakpoint
INSERT INTO store_operating_settings_next (store_slug,address,latitude,longitude,home_delivery,radius_km,hours_json,pickup_enabled,shipping_cents,free_shipping_cents,minimum_order_cents,lead_hours,payment_json,exceptions_json,contact_phone,contact_email,contact_whatsapp)
SELECT store_slug,address,latitude,longitude,home_delivery,radius_km,hours_json,pickup_enabled,shipping_cents,free_shipping_cents,minimum_order_cents,lead_hours,payment_json,exceptions_json,contact_phone,contact_email,contact_whatsapp FROM store_operating_settings;
--> statement-breakpoint
DROP TABLE store_operating_settings;
--> statement-breakpoint
ALTER TABLE store_operating_settings_next RENAME TO store_operating_settings;
