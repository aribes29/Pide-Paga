-- A bearer link is limited to one employee role in NOCTIVA; only its digest is stored.
CREATE TABLE noctiva_team_invitation_links (
  id TEXT PRIMARY KEY NOT NULL,
  store_slug TEXT NOT NULL DEFAULT 'noctiva' REFERENCES stores(slug) CHECK(store_slug='noctiva'),
  token_hash TEXT UNIQUE NOT NULL CHECK(length(token_hash)=43),
  role TEXT NOT NULL CHECK(role IN ('kitchen','waiter','cleaning','courier')),
  issuer_subject TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at>issued_at),
  revoked_at INTEGER,
  revoked_by TEXT,
  accepted_at INTEGER,
  accepted_subject TEXT,
  accepted_email TEXT,
  CHECK((revoked_at IS NULL)=(revoked_by IS NULL)),
  CHECK((accepted_at IS NULL)=(accepted_subject IS NULL)),
  CHECK((accepted_at IS NULL)=(accepted_email IS NULL)),
  CHECK(revoked_at IS NULL OR accepted_at IS NULL)
);
--> statement-breakpoint
CREATE INDEX noctiva_team_invitation_links_expiry ON noctiva_team_invitation_links(expires_at);
--> statement-breakpoint
CREATE INDEX noctiva_team_invitation_links_issued ON noctiva_team_invitation_links(issued_at);
--> statement-breakpoint
-- The special Google login has no ordinary merchant permissions before redemption.
ALTER TABLE store_login_flows ADD COLUMN team_invitation INTEGER NOT NULL DEFAULT 0 CHECK(team_invitation IN (0,1));
--> statement-breakpoint
CREATE TABLE noctiva_team_invitation_auth (
  token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=43),
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX noctiva_team_invitation_auth_expiry ON noctiva_team_invitation_auth(expires_at);
--> statement-breakpoint
CREATE TRIGGER noctiva_team_invitation_link_created AFTER INSERT ON noctiva_team_invitation_links BEGIN
  INSERT INTO noctiva_team_audit(happened_at,actor,target,action)
    VALUES(NEW.issued_at,NEW.issuer_subject,NEW.id,'crear enlace de invitación');
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_team_invitation_link_revoked AFTER UPDATE OF revoked_at ON noctiva_team_invitation_links
WHEN OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL BEGIN
  INSERT INTO noctiva_team_audit(happened_at,actor,target,action)
    VALUES(NEW.revoked_at,NEW.revoked_by,NEW.id,'revocar enlace de invitación');
END;
--> statement-breakpoint
-- Only the guarded single UPDATE transitions the link. The existing team
-- INSERT trigger creates the staff membership; all three writes are atomic.
CREATE TRIGGER noctiva_team_invitation_link_accepted AFTER UPDATE OF accepted_at ON noctiva_team_invitation_links
WHEN OLD.accepted_at IS NULL AND NEW.accepted_at IS NOT NULL BEGIN
  INSERT INTO noctiva_team_people(email,subject,role,status,expires_at,actor,changed_at,action)
    VALUES(NEW.accepted_email,NEW.accepted_subject,NEW.role,'active',0,NEW.accepted_subject,NEW.accepted_at,'aceptar enlace de invitación');
  DELETE FROM noctiva_team_invitation_auth WHERE subject=NEW.accepted_subject;
END;
--> statement-breakpoint
-- An invitation from a former owner must not revive if ownership later returns.
CREATE TRIGGER noctiva_team_invitation_link_owner_deleted AFTER DELETE ON store_memberships
WHEN OLD.store_slug='noctiva' AND OLD.access_role='owner' BEGIN
  UPDATE noctiva_team_invitation_links
    SET revoked_at=CAST(strftime('%s','now') AS INTEGER)*1000,revoked_by=OLD.google_subject
    WHERE issuer_subject=OLD.google_subject AND accepted_at IS NULL AND revoked_at IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_team_invitation_link_owner_changed AFTER UPDATE OF access_role,store_slug,google_subject ON store_memberships
WHEN OLD.store_slug='noctiva' AND OLD.access_role='owner'
  AND (NEW.store_slug<>OLD.store_slug OR NEW.access_role<>OLD.access_role OR NEW.google_subject<>OLD.google_subject) BEGIN
  UPDATE noctiva_team_invitation_links
    SET revoked_at=CAST(strftime('%s','now') AS INTEGER)*1000,revoked_by=OLD.google_subject
    WHERE issuer_subject=OLD.google_subject AND accepted_at IS NULL AND revoked_at IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_team_invitation_link_issuer_blocked AFTER INSERT ON platform_blocked_subjects BEGIN
  UPDATE noctiva_team_invitation_links SET revoked_at=NEW.blocked_at,revoked_by=NEW.google_subject
    WHERE issuer_subject=NEW.google_subject AND accepted_at IS NULL AND revoked_at IS NULL;
  DELETE FROM noctiva_team_invitation_auth WHERE subject=NEW.google_subject;
END;
--> statement-breakpoint
CREATE TRIGGER noctiva_team_invitation_link_store_trashed AFTER UPDATE OF platform_trashed_at ON stores
WHEN NEW.slug='noctiva' AND NEW.platform_trashed_at IS NOT NULL AND OLD.platform_trashed_at IS NULL BEGIN
  UPDATE noctiva_team_invitation_links SET revoked_at=NEW.platform_trashed_at,revoked_by=issuer_subject
    WHERE accepted_at IS NULL AND revoked_at IS NULL;
END;
