CREATE TABLE platform_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  per_order_fee_cents INTEGER NOT NULL
    CHECK(typeof(per_order_fee_cents)='integer' AND per_order_fee_cents BETWEEN 0 AND 99999999)
);
