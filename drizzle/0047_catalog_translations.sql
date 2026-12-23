-- Merchant-reviewed display-only translations, never copied into order snapshots.
CREATE TABLE store_catalog_translations (
  store_slug TEXT NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  entity_kind TEXT NOT NULL CHECK(entity_kind IN ('product','extra','product_extra')),
  entity_id TEXT NOT NULL CHECK(length(entity_id) BETWEEN 1 AND 100),
  language TEXT NOT NULL CHECK(language IN ('es','ca','en','fr','de','nl')),
  data TEXT NOT NULL CHECK(json_valid(data) AND json_type(data)='object' AND length(data)<=12000),
  PRIMARY KEY(store_slug,entity_kind,entity_id,language)
);
--> statement-breakpoint
CREATE TRIGGER catalog_translations_product_delete AFTER DELETE ON store_products
BEGIN
  DELETE FROM store_catalog_translations WHERE store_slug=OLD.store_slug
    AND ((entity_kind='product' AND entity_id=OLD.id)
      OR (entity_kind='product_extra' AND substr(entity_id,1,length(OLD.id)+1)=OLD.id||':'));
END;
--> statement-breakpoint
CREATE TRIGGER catalog_translations_extra_delete AFTER DELETE ON store_extras
BEGIN
  DELETE FROM store_catalog_translations WHERE store_slug=OLD.store_slug AND entity_kind='extra' AND entity_id=OLD.id;
END;


--> statement-breakpoint
CREATE TRIGGER catalog_translations_product_extra_delete AFTER DELETE ON store_product_extras
BEGIN
  DELETE FROM store_catalog_translations WHERE store_slug=(SELECT store_slug FROM store_products WHERE id=OLD.product_id)
    AND entity_kind='product_extra' AND entity_id=OLD.product_id||':'||OLD.id;
END;
