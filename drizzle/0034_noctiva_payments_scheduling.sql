-- Optional NOCTIVA payment and scheduling preferences. Legacy orders keep a NULL snapshot.
ALTER TABLE store_operating_settings ADD COLUMN payment_json TEXT CHECK (payment_json IS NULL OR (json_valid(payment_json) AND json_type(payment_json)='array'));
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN exceptions_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(exceptions_json) AND json_type(exceptions_json)='array');
--> statement-breakpoint
ALTER TABLE customer_orders ADD COLUMN payment_snapshot TEXT CHECK (payment_snapshot IS NULL OR (json_valid(payment_snapshot) AND json_type(payment_snapshot)='object'));
