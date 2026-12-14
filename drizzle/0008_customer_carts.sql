ALTER TABLE store_login_flows ADD COLUMN access_mode TEXT NOT NULL DEFAULT 'store'
  CHECK (access_mode IN ('store','customer','remembered_customer'));
--> statement-breakpoint
CREATE TABLE customer_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  google_subject TEXT NOT NULL,
  remembered INTEGER NOT NULL CHECK (remembered IN (0, 1)),
  idle INTEGER NOT NULL,
  absolute INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX customer_sessions_idle ON customer_sessions (idle);
--> statement-breakpoint
CREATE TABLE customer_cart_items (
  session_hash TEXT NOT NULL REFERENCES customer_sessions(token_hash) ON DELETE CASCADE,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  product_id TEXT NOT NULL REFERENCES store_products(id) ON DELETE CASCADE,
  units INTEGER NOT NULL CHECK (typeof(units) = 'integer' AND units BETWEEN 1 AND 999999),
  PRIMARY KEY (session_hash, store_slug, product_id)
);
