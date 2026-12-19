-- Delivery preferences; checkout totals and QR behaviour are unchanged.
ALTER TABLE store_operating_settings ADD COLUMN pickup_enabled INTEGER NOT NULL DEFAULT 1 CHECK (pickup_enabled IN (0,1));
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN shipping_cents INTEGER NOT NULL DEFAULT 0 CHECK (shipping_cents BETWEEN 0 AND 9999999);
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN free_shipping_cents INTEGER CHECK (free_shipping_cents BETWEEN 1 AND 9999999);
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN minimum_order_cents INTEGER NOT NULL DEFAULT 0 CHECK (minimum_order_cents BETWEEN 0 AND 9999999);
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN lead_hours INTEGER NOT NULL DEFAULT 0 CHECK (lead_hours IN (0,1,2,4,8,12,24,48,72));
