-- Exhaustion is independent of the permanent activation switch.
ALTER TABLE store_extras ADD COLUMN sold_out INTEGER NOT NULL DEFAULT 0 CHECK(sold_out IN (0,1));
--> statement-breakpoint
DROP VIEW store_available_product_extras;
--> statement-breakpoint
CREATE VIEW store_available_product_extras AS
  SELECT p.store_slug,e.product_id,e.id,e.name,e.name AS label,e.price_cents,0 AS has_photo
    FROM store_product_extras e JOIN store_products p ON p.id=e.product_id
  UNION ALL
  SELECT x.store_slug,p.id,x.id,x.name,x.label,x.price_cents,x.photo_type IS NOT NULL
    FROM store_extras x JOIN store_products p ON p.store_slug=x.store_slug
    WHERE x.active=1 AND x.sold_out=0;
