ALTER TABLE store_products ADD COLUMN sale_units INTEGER NOT NULL DEFAULT 0
  CHECK (typeof(sale_units) = 'integer' AND sale_units BETWEEN 0 AND stock_units);
