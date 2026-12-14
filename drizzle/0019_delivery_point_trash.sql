CREATE INDEX customer_orders_delivery_point_ref ON customer_orders(delivery_point_id) WHERE delivery_point_id IS NOT NULL;
--> statement-breakpoint
-- Keep the delivery label recorded at purchase, but forget the lookup ID of a permanently deleted point.
CREATE TRIGGER forget_archived_delivery_point BEFORE DELETE ON delivery_points
WHEN OLD.active=0
BEGIN
  UPDATE customer_orders SET delivery_point_id=NULL WHERE delivery_point_id=OLD.id;
END;
