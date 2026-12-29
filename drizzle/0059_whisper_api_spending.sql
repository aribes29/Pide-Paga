-- Expand the existing budget ledger's enum without losing previous reservations.
ALTER TABLE platform_api_spend RENAME TO platform_api_spend_before_whisper;
--> statement-breakpoint
CREATE TABLE platform_api_spend (
  reservation_id TEXT PRIMARY KEY,
  service TEXT NOT NULL CHECK(service IN ('browser','translation','maps','whisper')),
  period INTEGER NOT NULL CHECK(period>=0),
  reserved_micros INTEGER NOT NULL CHECK(reserved_micros BETWEEN 1 AND 999999990000),
  created_at INTEGER NOT NULL CHECK(created_at>=0)
);
--> statement-breakpoint
INSERT INTO platform_api_spend(reservation_id,service,period,reserved_micros,created_at)
SELECT reservation_id,service,period,reserved_micros,created_at FROM platform_api_spend_before_whisper;
--> statement-breakpoint
DROP TABLE platform_api_spend_before_whisper;
--> statement-breakpoint
CREATE INDEX platform_api_spend_period ON platform_api_spend(period,service);
