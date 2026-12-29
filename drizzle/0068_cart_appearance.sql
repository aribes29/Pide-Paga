-- Optional non-commercial appearance, independent of delivery/settings.
CREATE TABLE store_cart_appearance (
  store_slug TEXT PRIMARY KEY REFERENCES stores(slug) ON DELETE CASCADE,
  icon TEXT NOT NULL CHECK (icon IN ('fine','thick','solid','rounded','geometric','bag','wheels','curved','basket','modern','classic','fun'))
);
