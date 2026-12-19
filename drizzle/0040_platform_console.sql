CREATE TABLE platform_theme (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  palette TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE platform_request_hourly (
  hour INTEGER NOT NULL,
  route TEXT NOT NULL,
  status INTEGER NOT NULL,
  bucket INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY(hour,route,status,bucket)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE platform_audit (
  id INTEGER PRIMARY KEY,
  happened_at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  result TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX platform_audit_time ON platform_audit(happened_at DESC,id DESC);
--> statement-breakpoint
CREATE TABLE platform_owner_invites (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug) ON DELETE CASCADE CHECK(store_slug<>'pide-paga'),
  email TEXT NOT NULL,
  former_subject TEXT,
  expires_at INTEGER NOT NULL,
  accepted_subject TEXT,
  accepted_at INTEGER
);
--> statement-breakpoint
CREATE INDEX platform_owner_invites_email ON platform_owner_invites(email,expires_at);
--> statement-breakpoint
CREATE TRIGGER platform_owner_invite_accept AFTER UPDATE OF accepted_subject ON platform_owner_invites
WHEN OLD.accepted_subject IS NULL AND NEW.accepted_subject IS NOT NULL
BEGIN
  DELETE FROM store_sessions WHERE store_slug=NEW.store_slug AND google_subject IN (NEW.former_subject,NEW.accepted_subject);
  DELETE FROM store_memberships WHERE store_slug=NEW.store_slug AND google_subject=NEW.former_subject AND google_subject<>NEW.accepted_subject;
  INSERT INTO store_memberships(store_slug,google_subject,access_role)
    VALUES(NEW.store_slug,NEW.accepted_subject,'owner')
    ON CONFLICT(store_slug,google_subject) DO UPDATE SET access_role='owner';
  UPDATE noctiva_team_transfers SET status='cancelled',changed_at=NEW.accepted_at
    WHERE NEW.store_slug='noctiva' AND status='pending';
  DELETE FROM noctiva_team_people WHERE NEW.store_slug='noctiva' AND subject=NEW.accepted_subject;
  DELETE FROM noctiva_revoked_merchant_sessions
    WHERE NEW.store_slug='noctiva' AND token_hash IN (SELECT token_hash FROM merchant_account_sessions WHERE google_subject=NEW.accepted_subject);
  INSERT INTO platform_audit(happened_at,actor,action,target,result)
    VALUES(NEW.accepted_at,NEW.email,'Encargo aceptado',NEW.store_slug,'Aplicado');
  DELETE FROM platform_owner_invites WHERE store_slug=NEW.store_slug;
END;
