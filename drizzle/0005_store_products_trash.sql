ALTER TABLE store_products ADD COLUMN deleted_at INTEGER;
--> statement-breakpoint
CREATE INDEX store_products_trash_by_store ON store_products(store_slug,deleted_at DESC,id DESC) WHERE deleted_at IS NOT NULL;
