CREATE TABLE platform_rate_limits (
  action TEXT NOT NULL,
  key_digest TEXT NOT NULL,
  next_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(action,key_digest)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX platform_rate_limits_expiry ON platform_rate_limits(expires_at);
