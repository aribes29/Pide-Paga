-- Global recurring monthly budget, independent of particular provider billing.
CREATE TABLE platform_api_budget (
  id INTEGER PRIMARY KEY CHECK(id=1),
  monthly_cents INTEGER NOT NULL CHECK(monthly_cents BETWEEN 0 AND 99999999)
);
--> statement-breakpoint
INSERT INTO platform_api_budget(id,monthly_cents) VALUES(1,0);
--> statement-breakpoint
CREATE TABLE platform_api_spend (
  reservation_id TEXT PRIMARY KEY,
  service TEXT NOT NULL CHECK(service IN ('browser','translation','maps')),
  period INTEGER NOT NULL CHECK(period>=0),
  reserved_micros INTEGER NOT NULL CHECK(reserved_micros BETWEEN 1 AND 999999990000),
  created_at INTEGER NOT NULL CHECK(created_at>=0)
);
--> statement-breakpoint
CREATE INDEX platform_api_spend_period ON platform_api_spend(period,service);
