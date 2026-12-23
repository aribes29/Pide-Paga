-- Browser Run free-tier accounting, independent from merchant data.
CREATE TABLE browser_run_reservations (
  reservation_id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL CHECK(length(account_id)=32),
  day_start INTEGER NOT NULL CHECK(day_start>=0 AND day_start%86400000=0),
  started_at INTEGER NOT NULL CHECK(started_at>=day_start AND started_at<=day_start+86340000),
  charged_ms INTEGER NOT NULL DEFAULT 60000 CHECK(charged_ms>=1000 AND charged_ms<=60000),
  settled INTEGER NOT NULL DEFAULT 0 CHECK(settled IN (0,1))
);
--> statement-breakpoint
CREATE INDEX browser_run_reservations_account_day ON browser_run_reservations(account_id,day_start,started_at);
--> statement-breakpoint
CREATE TABLE browser_run_daily_blocks (
  account_id TEXT NOT NULL CHECK(length(account_id)=32),
  day_start INTEGER NOT NULL CHECK(day_start>=0 AND day_start%86400000=0),
  PRIMARY KEY(account_id,day_start)
);
