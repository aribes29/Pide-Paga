-- Requests are text only. Recordings must never be persisted.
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
CREATE INDEX design_improvements_by_status ON design_improvement_requests(status,created_at DESC);
