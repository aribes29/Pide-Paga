CREATE TABLE platform_release_sbom (
  id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
  release TEXT NOT NULL,
  commit_sha TEXT NOT NULL,
  lock_sha256 TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  runtime_count INTEGER NOT NULL,
  complete_count INTEGER NOT NULL,
  runtime_hash TEXT NOT NULL,
  complete_hash TEXT NOT NULL,
  runtime_bom TEXT NOT NULL,
  complete_bom TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX platform_release_sbom_date ON platform_release_sbom(generated_at DESC,id);
