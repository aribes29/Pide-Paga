CREATE TABLE platform_identities (
  google_subject TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  customer_login_at INTEGER,
  merchant_login_at INTEGER
);
--> statement-breakpoint
CREATE INDEX platform_identity_email ON platform_identities(email);
--> statement-breakpoint
INSERT INTO platform_identities(google_subject,email)
  SELECT subject,lower(trim(email)) FROM noctiva_verified_merchant_emails;
--> statement-breakpoint
CREATE TABLE platform_user_blocks (
  email TEXT PRIMARY KEY NOT NULL,
  blocked_at INTEGER NOT NULL,
  actor TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE platform_blocked_subjects (
  google_subject TEXT PRIMARY KEY NOT NULL,
  blocked_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE platform_user_activity (
  google_subject TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  mode TEXT NOT NULL,
  route TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY(google_subject,bucket,mode,route)
);
--> statement-breakpoint
CREATE INDEX platform_user_activity_retention ON platform_user_activity(seen_at);
--> statement-breakpoint
CREATE TRIGGER platform_revoke_user AFTER INSERT ON platform_user_blocks BEGIN
  INSERT INTO platform_blocked_subjects(google_subject,blocked_at)
    SELECT google_subject,NEW.blocked_at FROM platform_identities WHERE email=NEW.email ON CONFLICT DO NOTHING;
  DELETE FROM merchant_account_sessions WHERE google_subject IN (SELECT google_subject FROM platform_identities WHERE email=NEW.email);
  DELETE FROM customer_sessions WHERE google_subject IN (SELECT google_subject FROM platform_identities WHERE email=NEW.email);
  DELETE FROM store_sessions WHERE google_subject IN (SELECT google_subject FROM platform_identities WHERE email=NEW.email);
  INSERT INTO platform_audit(happened_at,actor,action,target,result)
    VALUES(NEW.blocked_at,NEW.actor,'Acceso global revocado',NEW.email,'Aplicado');
END;
--> statement-breakpoint
CREATE TRIGGER platform_merchant_session_block BEFORE INSERT ON merchant_account_sessions
WHEN EXISTS(SELECT 1 FROM platform_blocked_subjects WHERE google_subject=NEW.google_subject)
  OR EXISTS(SELECT 1 FROM platform_identities i JOIN platform_user_blocks b ON b.email=i.email WHERE i.google_subject=NEW.google_subject)
BEGIN SELECT RAISE(IGNORE); END;
--> statement-breakpoint
CREATE TRIGGER platform_customer_session_block BEFORE INSERT ON customer_sessions
WHEN EXISTS(SELECT 1 FROM platform_blocked_subjects WHERE google_subject=NEW.google_subject)
  OR EXISTS(SELECT 1 FROM platform_identities i JOIN platform_user_blocks b ON b.email=i.email WHERE i.google_subject=NEW.google_subject)
BEGIN SELECT RAISE(IGNORE); END;
