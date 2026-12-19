ALTER TABLE stores ADD COLUMN platform_trashed_at INTEGER
  CHECK(platform_trashed_at IS NULL OR (slug<>'pide-paga' AND platform_trashed_at>=0));
--> statement-breakpoint
CREATE INDEX stores_platform_trash ON stores(platform_trashed_at DESC,slug)
  WHERE platform_trashed_at IS NOT NULL;
