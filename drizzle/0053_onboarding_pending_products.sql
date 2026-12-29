CREATE TABLE store_onboarding_pending_products (
  store_slug TEXT NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  id TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK(length(payload_json)<=1500000),
  PRIMARY KEY(store_slug,id)
);
