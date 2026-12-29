-- A counter is one of the merchant's existing pickup delivery points. No orders are rewritten.
ALTER TABLE stores ADD COLUMN takeaway_enabled INTEGER NOT NULL DEFAULT 0 CHECK(takeaway_enabled IN (0,1));
--> statement-breakpoint
ALTER TABLE stores ADD COLUMN takeaway_point_id TEXT;
