CREATE TABLE customer_orders (
  id TEXT PRIMARY KEY NOT NULL,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  customer_subject TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  checkout_source TEXT
);
--> statement-breakpoint
CREATE INDEX customer_orders_store_date ON customer_orders(store_slug, created_at DESC, id DESC);
--> statement-breakpoint
CREATE TABLE customer_order_lines (
  order_id TEXT NOT NULL REFERENCES customer_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_cents INTEGER NOT NULL CHECK (unit_cents >= 0),
  units INTEGER NOT NULL CHECK (units > 0),
  PRIMARY KEY (order_id, product_id)
);
--> statement-breakpoint
CREATE TRIGGER complete_customer_order
AFTER INSERT ON customer_orders
WHEN NEW.checkout_source IS NOT NULL
BEGIN
  INSERT INTO customer_order_lines (order_id,product_id,name,unit_cents,units)
    SELECT NEW.id,p.id,p.name,p.price_cents,c.units
    FROM customer_cart_items c JOIN store_products p ON p.id=c.product_id AND p.store_slug=c.store_slug
    WHERE c.session_hash=NEW.checkout_source AND c.store_slug=NEW.store_slug;
  UPDATE store_products
    SET stock_units=stock_units-(SELECT units FROM customer_order_lines WHERE order_id=NEW.id AND product_id=store_products.id),
        sale_units=sale_units-(SELECT units FROM customer_order_lines WHERE order_id=NEW.id AND product_id=store_products.id)
    WHERE store_slug=NEW.store_slug AND id IN (SELECT product_id FROM customer_order_lines WHERE order_id=NEW.id);
  DELETE FROM customer_cart_items WHERE session_hash=NEW.checkout_source AND store_slug=NEW.store_slug;
  UPDATE customer_orders SET checkout_source=NULL WHERE id=NEW.id;
END;
