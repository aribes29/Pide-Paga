-- Appearance is separate from fulfilment and checkout settings.
CREATE TABLE store_appearance (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug),
  theme_json TEXT NOT NULL CHECK (json_valid(theme_json)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  night_photo BLOB,
  night_type TEXT CHECK(night_type IN ('image/jpeg','image/png','image/webp')),
  day_photo BLOB,
  day_type TEXT CHECK(day_type IN ('image/jpeg','image/png','image/webp'))
);
