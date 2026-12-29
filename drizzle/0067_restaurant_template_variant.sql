-- Independent visual restaurant variant. Verify every existing master, store snapshot and request before removing old tables.
DROP TRIGGER snapshot_new_design;
--> statement-breakpoint
DROP INDEX design_improvements_by_status;
--> statement-breakpoint
ALTER TABLE design_templates RENAME TO design_templates_before_v2;
--> statement-breakpoint
ALTER TABLE store_designs RENAME TO store_designs_before_v2;
--> statement-breakpoint
ALTER TABLE design_improvement_requests RENAME TO design_improvement_requests_before_v2;
--> statement-breakpoint
CREATE TABLE design_templates (
  id TEXT PRIMARY KEY CHECK(id IN ('noctiva','brasa','cocktail','cafe','restaurant','restaurantv2','pastry','general')),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
  draft_revision INTEGER NOT NULL DEFAULT 1 CHECK(draft_revision>0),
  published_json TEXT NOT NULL CHECK(json_valid(published_json)),
  draft_json TEXT NOT NULL CHECK(json_valid(draft_json))
);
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
CREATE TABLE design_improvement_requests (
  id TEXT PRIMARY KEY NOT NULL,
  store_slug TEXT REFERENCES stores(slug) ON DELETE CASCADE,
  template_id TEXT REFERENCES design_templates(id) ON DELETE CASCADE,
  element_id TEXT NOT NULL,
  element_type TEXT NOT NULL CHECK(element_type IN ('button','input','select','checkbox','radio','date')),
  element_label TEXT NOT NULL CHECK(length(element_label) BETWEEN 1 AND 120),
  request_text TEXT NOT NULL CHECK(length(request_text) BETWEEN 1 AND 2000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','review','resolved')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK((store_slug IS NULL) <> (template_id IS NULL))
);
--> statement-breakpoint
INSERT INTO design_templates SELECT * FROM design_templates_before_v2;
--> statement-breakpoint
INSERT INTO store_designs SELECT * FROM store_designs_before_v2;
--> statement-breakpoint
INSERT INTO design_improvement_requests SELECT * FROM design_improvement_requests_before_v2;
--> statement-breakpoint
CREATE TABLE template_v2_migration_verify(ok INTEGER NOT NULL CHECK(ok=1));
--> statement-breakpoint
INSERT INTO template_v2_migration_verify SELECT CASE WHEN NOT EXISTS(SELECT * FROM design_templates_before_v2 EXCEPT SELECT * FROM design_templates) AND NOT EXISTS(SELECT * FROM design_templates EXCEPT SELECT * FROM design_templates_before_v2) THEN 1 ELSE 0 END;
--> statement-breakpoint
INSERT INTO template_v2_migration_verify SELECT CASE WHEN NOT EXISTS(SELECT * FROM store_designs_before_v2 EXCEPT SELECT * FROM store_designs) AND NOT EXISTS(SELECT * FROM store_designs EXCEPT SELECT * FROM store_designs_before_v2) THEN 1 ELSE 0 END;
--> statement-breakpoint
INSERT INTO template_v2_migration_verify SELECT CASE WHEN NOT EXISTS(SELECT * FROM design_improvement_requests_before_v2 EXCEPT SELECT * FROM design_improvement_requests) AND NOT EXISTS(SELECT * FROM design_improvement_requests EXCEPT SELECT * FROM design_improvement_requests_before_v2) THEN 1 ELSE 0 END;
--> statement-breakpoint
DROP TABLE design_improvement_requests_before_v2;
--> statement-breakpoint
DROP TABLE store_designs_before_v2;
--> statement-breakpoint
DROP TABLE design_templates_before_v2;
--> statement-breakpoint
DROP TABLE template_v2_migration_verify;
--> statement-breakpoint
INSERT INTO design_templates(id,published_json,draft_json) VALUES('restaurantv2','{"blocks":{},"subtitle":"","catalogTitle":"","menuStyle":{"palette":"sage"}}','{"blocks":{},"subtitle":"","catalogTitle":"","menuStyle":{"palette":"sage"}}');
--> statement-breakpoint
CREATE INDEX design_improvements_by_status ON design_improvement_requests(status,created_at DESC);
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
