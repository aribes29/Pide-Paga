-- Separate import receipt and public visual profile; no original menus in D1.
CREATE TABLE store_menu_imports (
  id TEXT PRIMARY KEY NOT NULL,
  attempt TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  creator TEXT NOT NULL,
  template TEXT NOT NULL CHECK(template IN ('noctiva','brasa','general')),
  color TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  crop_x INTEGER NOT NULL DEFAULT 50 CHECK(crop_x BETWEEN 0 AND 100),
  crop_y INTEGER NOT NULL DEFAULT 50 CHECK(crop_y BETWEEN 0 AND 100),
  logo BLOB, logo_type TEXT,
  cover BLOB, cover_type TEXT,
  review_json TEXT NOT NULL CHECK(json_valid(review_json))
);

--> statement-breakpoint
ALTER TABLE store_products ADD COLUMN import_price_text TEXT CHECK(import_price_text IS NULL OR length(import_price_text)<=80);
