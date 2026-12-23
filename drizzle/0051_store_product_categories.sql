CREATE TABLE store_product_categories (
  store_slug TEXT NOT NULL REFERENCES stores(slug) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
  PRIMARY KEY(store_slug,name)
);

UPDATE store_products SET catalog_category=CASE WHEN store_slug='noctiva' THEN 'Fermentos lácticos' ELSE 'Sin categoría' END
WHERE catalog_category IS NULL OR trim(catalog_category)='';
INSERT INTO store_product_categories(store_slug,name)
SELECT DISTINCT store_slug,catalog_category FROM store_products WHERE catalog_category IS NOT NULL;
INSERT OR IGNORE INTO store_product_categories(store_slug,name)
SELECT slug,'Fermentos lácticos' FROM stores WHERE slug='noctiva';

-- Imported menus register their own category labels in the same transaction.
CREATE TRIGGER store_product_category_insert AFTER INSERT ON store_products
WHEN NEW.catalog_category IS NOT NULL
BEGIN
  INSERT INTO store_product_categories(store_slug,name)
  SELECT NEW.store_slug,NEW.catalog_category WHERE NOT EXISTS (
    SELECT 1 FROM store_product_categories WHERE store_slug=NEW.store_slug AND name=NEW.catalog_category
  );
END;
CREATE TRIGGER store_product_category_update AFTER UPDATE OF catalog_category ON store_products
WHEN NEW.catalog_category IS NOT NULL
BEGIN
  INSERT INTO store_product_categories(store_slug,name)
  SELECT NEW.store_slug,NEW.catalog_category WHERE NOT EXISTS (
    SELECT 1 FROM store_product_categories WHERE store_slug=NEW.store_slug AND name=NEW.catalog_category
  );
END;
CREATE TRIGGER store_product_category_rename AFTER UPDATE OF name ON store_product_categories
BEGIN
  UPDATE store_products SET catalog_category=NEW.name WHERE store_slug=OLD.store_slug AND catalog_category=OLD.name;
END;
