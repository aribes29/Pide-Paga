CREATE TABLE stores (slug TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO stores(slug,name) VALUES ('noctiva','NOCTIVA');
--> statement-breakpoint
CREATE TABLE store_memberships (store_slug TEXT NOT NULL REFERENCES stores(slug), google_subject TEXT NOT NULL, access_role TEXT NOT NULL CHECK (access_role IN ('owner','staff')), PRIMARY KEY(store_slug, google_subject));
--> statement-breakpoint
CREATE UNIQUE INDEX one_store_owner ON store_memberships(store_slug) WHERE access_role='owner';
--> statement-breakpoint
CREATE TABLE store_login_flows (flow_hash TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL, nonce TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX store_flow_expiry ON store_login_flows(expires);
--> statement-breakpoint
CREATE TABLE store_sessions (token_hash TEXT PRIMARY KEY NOT NULL, store_slug TEXT NOT NULL, google_subject TEXT NOT NULL, idle INTEGER NOT NULL, absolute INTEGER NOT NULL, FOREIGN KEY(store_slug,google_subject) REFERENCES store_memberships(store_slug,google_subject) ON DELETE CASCADE);
--> statement-breakpoint
CREATE INDEX store_session_expiry ON store_sessions(idle);
