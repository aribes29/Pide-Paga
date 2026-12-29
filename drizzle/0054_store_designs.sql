-- Identity-free template snapshots. A published master only affects newly created shops.
CREATE TABLE design_templates (
  id TEXT PRIMARY KEY CHECK(id IN ('noctiva','brasa','cocktail','cafe','restaurant','pastry','general')),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
  draft_revision INTEGER NOT NULL DEFAULT 1 CHECK(draft_revision>0),
  published_json TEXT NOT NULL CHECK(json_valid(published_json)),
  draft_json TEXT NOT NULL CHECK(json_valid(draft_json))
);
--> statement-breakpoint
INSERT INTO design_templates(id,published_json,draft_json)
SELECT value,'{"blocks":{},"subtitle":"","catalogTitle":""}','{"blocks":{},"subtitle":"","catalogTitle":""}'
FROM json_each('["noctiva","brasa","cocktail","cafe","restaurant","pastry","general"]');
--> statement-breakpoint
CREATE TABLE store_designs (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug) ON DELETE CASCADE,
  template_id TEXT NOT NULL REFERENCES design_templates(id),
  template_version INTEGER NOT NULL CHECK(template_version>0),
  uses_template INTEGER NOT NULL DEFAULT 1 CHECK(uses_template IN (0,1)),
  draft_revision INTEGER NOT NULL DEFAULT 1 CHECK(draft_revision>0),
  published_json TEXT NOT NULL CHECK(json_valid(published_json)),
  draft_json TEXT NOT NULL CHECK(json_valid(draft_json))
);
--> statement-breakpoint
CREATE TABLE new_design_stores(store_slug TEXT PRIMARY KEY REFERENCES stores(slug) ON DELETE CASCADE);
--> statement-breakpoint
CREATE TRIGGER mark_new_design_store AFTER INSERT ON stores
BEGIN INSERT INTO new_design_stores VALUES(NEW.slug); END;
--> statement-breakpoint
CREATE TRIGGER snapshot_new_design AFTER INSERT ON store_operating_settings
WHEN EXISTS(SELECT 1 FROM new_design_stores WHERE store_slug=NEW.store_slug)
BEGIN
  INSERT INTO store_designs(store_slug,template_id,template_version,published_json,draft_json)
  SELECT NEW.store_slug,id,version,published_json,published_json
  FROM design_templates
  WHERE id=CASE NEW.directory_category
    WHEN 'Heladerías' THEN 'noctiva' WHEN 'Fermentos' THEN 'noctiva'
    WHEN 'Hamburgueserías' THEN 'brasa' WHEN 'Bar / coctelería' THEN 'cocktail'
    WHEN 'Cafeterías' THEN 'cafe' WHEN 'Restaurantes' THEN 'restaurant'
    WHEN 'Pastelerías' THEN 'pastry' ELSE 'general' END;
  DELETE FROM new_design_stores WHERE store_slug=NEW.store_slug;
END;
