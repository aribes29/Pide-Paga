CREATE TABLE merchant_account_sessions (token_hash TEXT PRIMARY KEY NOT NULL, google_subject TEXT NOT NULL, idle INTEGER NOT NULL, absolute INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX merchant_account_session_expiry ON merchant_account_sessions(idle);
--> statement-breakpoint
CREATE INDEX store_memberships_by_subject ON store_memberships(google_subject,store_slug);
