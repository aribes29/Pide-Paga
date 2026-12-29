-- Existing sessions retain their original lifetime rules; only new logins store a new idle duration.
CREATE TABLE platform_session_policies (
  kind TEXT PRIMARY KEY NOT NULL CHECK (kind IN ('customer','remembered','merchant')),
  idle_minutes INTEGER NOT NULL CHECK (typeof(idle_minutes)='integer' AND idle_minutes>=1 AND idle_minutes<=absolute_minutes),
  absolute_minutes INTEGER NOT NULL CHECK (typeof(absolute_minutes)='integer' AND absolute_minutes BETWEEN 1 AND CASE kind WHEN 'merchant' THEN 1440 WHEN 'customer' THEN 10080 ELSE 43200 END),
  poll_seconds INTEGER NOT NULL CHECK (typeof(poll_seconds)='integer' AND poll_seconds BETWEEN CASE kind WHEN 'merchant' THEN 5 ELSE 60 END AND CASE kind WHEN 'merchant' THEN 60 ELSE 1800 END)
);
--> statement-breakpoint
INSERT INTO platform_session_policies VALUES ('customer',120,1440,600),('remembered',11520,43200,600),('merchant',30,480,5);
--> statement-breakpoint
ALTER TABLE customer_sessions ADD COLUMN idle_duration_ms INTEGER CHECK (idle_duration_ms IS NULL OR (typeof(idle_duration_ms)='integer' AND idle_duration_ms BETWEEN 60000 AND 2592000000));
--> statement-breakpoint
ALTER TABLE merchant_account_sessions ADD COLUMN idle_duration_ms INTEGER CHECK (idle_duration_ms IS NULL OR (typeof(idle_duration_ms)='integer' AND idle_duration_ms BETWEEN 60000 AND 86400000));
