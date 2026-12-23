-- Merchant opt-in and durable catalogue translation jobs; no third-party calls in migrations.
CREATE TABLE store_catalog_translation_settings (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  source_language TEXT NOT NULL DEFAULT 'es' CHECK(source_language IN ('es','ca','en','fr','de','nl')),
  protected_terms TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(protected_terms) AND json_type(protected_terms)='array' AND length(protected_terms)<=2000),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE VIEW store_catalog_translation_fields AS
  -- D1 limits the number of terms in a compound SELECT. Group fields using VALUES.
  SELECT p.store_slug,'product' AS entity_kind,p.id AS entity_id,f.column1 AS field,
    CASE f.column1 WHEN 'name' THEN p.name WHEN 'description' THEN p.description ELSE p.ingredients END AS source_text
    FROM store_products p CROSS JOIN (VALUES ('name'),('description'),('ingredients')) f WHERE p.deleted_at IS NULL
  UNION ALL SELECT e.store_slug,'extra',e.id,f.column1,
    CASE f.column1 WHEN 'name' THEN e.name ELSE e.label END
    FROM store_extras e CROSS JOIN (VALUES ('name'),('label')) f
  UNION ALL SELECT p.store_slug,'product_extra',p.id||':'||x.id,'name',x.name FROM store_product_extras x JOIN store_products p ON p.id=x.product_id WHERE p.deleted_at IS NULL;
--> statement-breakpoint
CREATE VIEW store_catalog_translation_desired AS
  SELECT f.*,lang.column1 AS language,g.source_language,g.protected_terms,g.revision,s.name AS store_name
  FROM store_catalog_translation_fields f JOIN store_catalog_translation_settings g ON g.store_slug=f.store_slug
  JOIN stores s ON s.slug=f.store_slug
  CROSS JOIN (VALUES ('es'),('ca'),('en'),('fr'),('de'),('nl')) lang
  WHERE g.enabled=1 AND s.platform_trashed_at IS NULL AND lang.column1<>g.source_language
    AND f.source_text IS NOT NULL AND length(trim(f.source_text)) BETWEEN 1 AND 1000;
--> statement-breakpoint
CREATE TABLE store_catalog_translation_jobs (
  store_slug TEXT NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  entity_kind TEXT NOT NULL CHECK(entity_kind IN ('product','extra','product_extra')),
  entity_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK(field IN ('name','label','description','ingredients')),
  source_text TEXT NOT NULL,
  language TEXT NOT NULL CHECK(language IN ('es','ca','en','fr','de','nl')),
  revision INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','done','failed')),
  value TEXT,
  claim TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  PRIMARY KEY(store_slug,entity_kind,entity_id,field,language)
);
--> statement-breakpoint
CREATE INDEX catalogue_translation_pending ON store_catalog_translation_jobs(status,next_at,store_slug);
--> statement-breakpoint
CREATE TABLE store_catalog_translation_cache (
  store_slug TEXT NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  source_hash TEXT NOT NULL,
  value TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(store_slug,source_hash)
);
--> statement-breakpoint
CREATE TABLE store_catalog_translation_usage (
  attempt TEXT PRIMARY KEY,
  store_slug TEXT NOT NULL,
  period INTEGER NOT NULL,
  characters INTEGER NOT NULL CHECK(characters BETWEEN 1 AND 4000),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX catalogue_translation_usage_period ON store_catalog_translation_usage(period,store_slug);
--> statement-breakpoint
CREATE TABLE store_catalog_translation_lock (
  id INTEGER PRIMARY KEY CHECK(id=1),
  token TEXT NOT NULL,
  expires INTEGER NOT NULL
);

