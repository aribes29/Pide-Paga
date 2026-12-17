
ALTER TABLE store_operating_settings ADD COLUMN contact_phone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN contact_email TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE store_operating_settings ADD COLUMN contact_whatsapp TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE noctiva_verified_merchant_emails (
  subject TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE noctiva_team_people (
  email TEXT PRIMARY KEY NOT NULL,
  subject TEXT UNIQUE,
  role TEXT NOT NULL CHECK(role IN ('kitchen','waiter','cleaning','courier')),
  status TEXT NOT NULL CHECK(status IN ('pending','active','removed')),
  expires_at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  action TEXT NOT NULL,
  CHECK(status<>'active' OR subject IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE noctiva_team_transfers (
  id TEXT PRIMARY KEY NOT NULL,
  source TEXT NOT NULL,
  target TEXT NOT NULL,
  former_email TEXT NOT NULL,
  former_role TEXT NOT NULL CHECK(former_role IN ('kitchen','waiter','cleaning','courier')),
  status TEXT NOT NULL CHECK(status IN ('pending','accepted','cancelled')),
  expires_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL,
  CHECK(source<>target)
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_noctiva_pending_transfer ON noctiva_team_transfers(status) WHERE status='pending';
--> statement-breakpoint
CREATE TABLE noctiva_team_audit (
  id INTEGER PRIMARY KEY,
  happened_at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  target TEXT NOT NULL,
  action TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE noctiva_revoked_merchant_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL REFERENCES merchant_account_sessions(token_hash) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TRIGGER noctiva_team_create AFTER INSERT ON noctiva_team_people BEGIN
  INSERT INTO noctiva_team_audit(happened_at,actor,target,action) VALUES(NEW.changed_at,NEW.actor,NEW.email,NEW.action);
  INSERT INTO store_memberships(store_slug,google_subject,access_role)
    SELECT 'noctiva',NEW.subject,'staff' WHERE NEW.status='active' ON CONFLICT DO NOTHING;
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_team_change AFTER UPDATE ON noctiva_team_people BEGIN
  INSERT INTO noctiva_team_audit(happened_at,actor,target,action) VALUES(NEW.changed_at,NEW.actor,NEW.email,NEW.action);
  INSERT INTO store_memberships(store_slug,google_subject,access_role)
    SELECT 'noctiva',NEW.subject,'staff' WHERE NEW.status='active' ON CONFLICT DO NOTHING;
  INSERT INTO noctiva_revoked_merchant_sessions(token_hash)
    SELECT token_hash FROM merchant_account_sessions WHERE google_subject=OLD.subject AND NEW.status='removed' ON CONFLICT DO NOTHING;
  DELETE FROM store_sessions WHERE store_slug='noctiva' AND google_subject=OLD.subject AND NEW.status='removed';
  DELETE FROM store_memberships WHERE store_slug='noctiva' AND google_subject=OLD.subject AND access_role='staff' AND NEW.status='removed';
  UPDATE noctiva_team_transfers SET status='cancelled',changed_at=NEW.changed_at
    WHERE status='pending' AND target=OLD.subject AND NEW.status='removed';
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_transfer_record AFTER INSERT ON noctiva_team_transfers BEGIN
  INSERT INTO noctiva_team_audit(happened_at,actor,target,action) VALUES(NEW.changed_at,NEW.source,NEW.target,'transferir');
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_transfer_finish AFTER UPDATE OF status ON noctiva_team_transfers WHEN NEW.status<>OLD.status BEGIN
  INSERT INTO noctiva_team_audit(happened_at,actor,target,action)
    VALUES(NEW.changed_at,CASE WHEN NEW.status='accepted' THEN NEW.target ELSE NEW.source END,CASE WHEN NEW.status='accepted' THEN NEW.source ELSE NEW.target END,NEW.status);
  UPDATE store_memberships SET access_role='staff' WHERE NEW.status='accepted' AND store_slug='noctiva' AND google_subject=NEW.source;
  UPDATE store_memberships SET access_role='owner' WHERE NEW.status='accepted' AND store_slug='noctiva' AND google_subject=NEW.target;
  DELETE FROM noctiva_team_people WHERE NEW.status='accepted' AND subject=NEW.target;
  DELETE FROM noctiva_team_people WHERE NEW.status='accepted' AND (email=NEW.former_email OR subject=NEW.source);
  INSERT INTO noctiva_team_people(email,subject,role,status,expires_at,actor,changed_at,action)
    SELECT NEW.former_email,NEW.source,NEW.former_role,'active',0,NEW.target,NEW.changed_at,'traspaso'
    WHERE NEW.status='accepted';
  INSERT INTO noctiva_revoked_merchant_sessions(token_hash)
    SELECT token_hash FROM merchant_account_sessions WHERE NEW.status='accepted' AND google_subject IN (NEW.source,NEW.target)
    ON CONFLICT DO NOTHING;
  DELETE FROM store_sessions WHERE NEW.status='accepted' AND store_slug='noctiva' AND google_subject IN (NEW.source,NEW.target);
END;
