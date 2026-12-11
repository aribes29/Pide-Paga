CREATE TABLE store_products (
  id TEXT PRIMARY KEY NOT NULL,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 1000),
  ingredients TEXT NOT NULL CHECK (length(ingredients) BETWEEN 1 AND 1000),
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli BETWEEN 1 AND 999999999),
  unit TEXT NOT NULL CHECK (unit IN ('g','kg','ml','l','ud') AND (unit <> 'ud' OR quantity_milli % 1000 = 0)),
  price_cents INTEGER NOT NULL CHECK (price_cents BETWEEN 1 AND 99999999),
  photo BLOB NOT NULL CHECK (length(photo) BETWEEN 1 AND 1500000),
  photo_type TEXT NOT NULL CHECK (photo_type IN ('image/jpeg','image/png','image/webp')),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX store_products_by_store ON store_products(store_slug,created_at DESC,id);
