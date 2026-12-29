-- Store-specific pause of QR table ordering. Existing stores keep their current behavior.
ALTER TABLE stores ADD COLUMN table_orders_enabled INTEGER NOT NULL DEFAULT 1 CHECK(table_orders_enabled IN (0,1));
