ALTER TABLE customer_orders ADD COLUMN shipping_cents INTEGER NOT NULL DEFAULT 0 CHECK(shipping_cents>=0);
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_ready_at INTEGER;
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_status TEXT CHECK(delivery_status IN ('confirmed','out_of_range','unverified','accepted'));
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN delivery_lead_hours INTEGER NOT NULL DEFAULT 0 CHECK(delivery_lead_hours>=0);