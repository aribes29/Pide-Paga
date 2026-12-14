ALTER TABLE store_products ADD COLUMN catalog_category TEXT
  CHECK (catalog_category IS NULL OR length(trim(catalog_category)) BETWEEN 1 AND 100);
