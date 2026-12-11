ALTER TABLE customer_cart_items ADD COLUMN name_at_add TEXT;
--> statement-breakpoint
UPDATE customer_cart_items AS cart SET name_at_add =
  (SELECT p.name FROM store_products p WHERE p.id=cart.product_id AND p.store_slug=cart.store_slug
    AND p.deleted_at IS NULL AND p.sale_units>0);
