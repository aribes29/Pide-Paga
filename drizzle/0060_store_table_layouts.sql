-- Optional owner-authored floor plans; delivery point identities and orders are unchanged.
CREATE TABLE store_table_layouts (
  store_slug TEXT PRIMARY KEY NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647),
  layout_json TEXT NOT NULL CHECK(length(layout_json)<=48000 AND json_valid(layout_json) AND json_type(layout_json)='array')
);
