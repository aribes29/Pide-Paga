CREATE TABLE store_products_v2 (
  id TEXT PRIMARY KEY NOT NULL,
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 1000),
  ingredients TEXT CHECK (ingredients IS NULL OR length(ingredients) BETWEEN 1 AND 1000),
  quantity_milli INTEGER CHECK (quantity_milli IS NULL OR quantity_milli BETWEEN 1 AND 999999999),
  unit TEXT CHECK (unit IS NULL OR unit IN ('g','kg','ml','l','ud')),
  price_cents INTEGER NOT NULL CHECK (price_cents BETWEEN 1 AND 99999999),
  photo BLOB CHECK (photo IS NULL OR length(photo) BETWEEN 1 AND 1500000),
  photo_type TEXT CHECK (photo_type IS NULL OR photo_type IN ('image/jpeg','image/png','image/webp')),
  created_at INTEGER NOT NULL,
  CHECK ((quantity_milli IS NULL) = (unit IS NULL)),
  CHECK (unit <> 'ud' OR quantity_milli % 1000 = 0),
  CHECK ((photo IS NULL) = (photo_type IS NULL))
);
--> statement-breakpoint
INSERT INTO store_products_v2(id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at)
  SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at FROM store_products;
--> statement-breakpoint
DROP TABLE store_products;
--> statement-breakpoint
ALTER TABLE store_products_v2 RENAME TO store_products;
--> statement-breakpoint
CREATE INDEX store_products_by_store ON store_products(store_slug,created_at DESC,id DESC);
