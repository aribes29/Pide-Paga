-- Optional merchant configuration. Existing shops default to no home delivery.
CREATE TABLE store_operating_settings (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug),
  address TEXT NOT NULL DEFAULT '',
  latitude REAL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude BETWEEN -180 AND 180),
  home_delivery INTEGER NOT NULL DEFAULT 0 CHECK (home_delivery IN (0,1)),
  radius_km INTEGER NOT NULL DEFAULT 3 CHECK (radius_km BETWEEN 1 AND 30),
  hours_json TEXT NOT NULL DEFAULT '{}',
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CHECK (home_delivery=0 OR (address<>'' AND latitude IS NOT NULL))
);
