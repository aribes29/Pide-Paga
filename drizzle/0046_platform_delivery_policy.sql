CREATE TABLE platform_delivery_policy (
  id INTEGER PRIMARY KEY CHECK(id=1),
  max_km INTEGER NOT NULL CHECK(typeof(max_km)='integer' AND max_km BETWEEN 1 AND 500)
);
