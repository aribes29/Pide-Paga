-- A merchant may hide an order without cancelling it or touching the customer receipt.
ALTER TABLE customer_orders ADD COLUMN merchant_trashed_at INTEGER;
--> statement-breakpoint
CREATE INDEX customer_orders_merchant_bin ON customer_orders(store_slug, merchant_trashed_at, created_at DESC, id DESC);
--> statement-breakpoint
CREATE TABLE merchant_order_list_revisions (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug),
  revision INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER merchant_order_list_revision AFTER UPDATE OF merchant_trashed_at ON customer_orders
WHEN OLD.merchant_trashed_at IS NOT NEW.merchant_trashed_at
BEGIN
  INSERT INTO merchant_order_list_revisions(store_slug,revision) VALUES(NEW.store_slug,1)
  ON CONFLICT(store_slug) DO UPDATE SET revision=revision+1;
END;
