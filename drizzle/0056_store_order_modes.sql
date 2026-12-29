ALTER TABLE stores ADD COLUMN order_mode TEXT NOT NULL DEFAULT 'full' CHECK(order_mode IN ('catalog','full','partial'));
--> statement-breakpoint
ALTER TABLE store_products ADD COLUMN digital_orderable INTEGER NOT NULL DEFAULT 1 CHECK(digital_orderable IN (0,1));
--> statement-breakpoint
CREATE VIEW store_digital_products AS
SELECT p.store_slug,p.id FROM store_products p JOIN stores s ON s.slug=p.store_slug
WHERE s.platform_trashed_at IS NULL AND (s.order_mode='full' OR (s.order_mode='partial' AND p.digital_orderable=1));
