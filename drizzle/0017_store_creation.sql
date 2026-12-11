CREATE TABLE store_creators (
  google_subject TEXT PRIMARY KEY NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  platform_admin INTEGER NOT NULL DEFAULT 0 CHECK(platform_admin IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_platform_admin ON store_creators(platform_admin) WHERE platform_admin=1;
--> statement-breakpoint
CREATE TABLE store_creations (slug TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, google_subject TEXT NOT NULL);
--> statement-breakpoint
CREATE TRIGGER store_creator_membership AFTER INSERT ON store_creations
BEGIN
  INSERT INTO stores(slug,name) VALUES (NEW.slug,NEW.name);
  INSERT INTO store_memberships(store_slug,google_subject,access_role)
  VALUES (NEW.slug,NEW.google_subject,'owner');
END;
--> statement-breakpoint
CREATE TABLE managed_store_access (
  store_slug TEXT NOT NULL REFERENCES stores(slug),
  email TEXT NOT NULL,
  google_subject TEXT,
  PRIMARY KEY(store_slug,email)
);
