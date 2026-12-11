ALTER TABLE store_products ADD COLUMN stock_units INTEGER NOT NULL DEFAULT 0 CHECK (stock_units BETWEEN 0 AND 999999 AND typeof(stock_units)='integer');
