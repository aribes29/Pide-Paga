ALTER TABLE customer_orders ADD COLUMN home_delivery_address TEXT
  CHECK (home_delivery_address IS NULL OR (
    delivery_point_id IS NULL AND home_delivery_address = trim(home_delivery_address)
    AND length(home_delivery_address) BETWEEN 1 AND 240
  ));
