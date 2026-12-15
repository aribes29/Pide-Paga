-- Keep the image URL distinct after a real photo change so existing lists and
-- product details cannot reuse an old thumbnail. Price/title edits do not change it.
ALTER TABLE store_extras ADD COLUMN photo_revision INTEGER NOT NULL DEFAULT 1 CHECK(photo_revision>=1);
--> statement-breakpoint
CREATE TRIGGER store_extra_photo_revision AFTER UPDATE OF photo ON store_extras
WHEN OLD.photo IS NOT NEW.photo
BEGIN
  UPDATE store_extras SET photo_revision=OLD.photo_revision+1
  WHERE store_slug=NEW.store_slug AND id=NEW.id;
END;
