-- Permanent removal from merchant management, without deleting the customer's receipt or checkout key.
ALTER TABLE customer_orders ADD COLUMN merchant_purged_at INTEGER
  CHECK (merchant_purged_at IS NULL OR merchant_trashed_at IS NOT NULL);
