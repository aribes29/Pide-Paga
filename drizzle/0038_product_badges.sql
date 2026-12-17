-- Add optional, merchant-editable product labels without changing the catalog or inventory.
ALTER TABLE store_products ADD COLUMN short_name TEXT
  CHECK (short_name IS NULL OR length(short_name) <= 24);
ALTER TABLE store_products ADD COLUMN badge_color TEXT
  CHECK (badge_color IS NULL OR (length(badge_color)=7 AND substr(badge_color,1,1)='#' AND trim(substr(badge_color,2),'0123456789ABCDEFabcdef')=''));

UPDATE store_products
SET short_name=CASE lower(trim(name))
    WHEN 'yocool premium' THEN '4 cultivos'
    WHEN 'yocool mixto' THEN '4 cultivos'
    WHEN 'yocool helveticus' THEN 'Helveticus'
    WHEN 'yocool shirota' THEN 'Shirota'
    WHEN 'yocool gasseri' THEN 'Gasseri'
    ELSE 'Reuteri' END,
    badge_color=CASE lower(trim(name))
    WHEN 'yocool premium' THEN '#A46A17'
    WHEN 'yocool mixto' THEN '#A46A17'
    WHEN 'yocool helveticus' THEN '#7654AD'
    WHEN 'yocool shirota' THEN '#48749F'
    WHEN 'yocool gasseri' THEN '#4D7848'
    ELSE '#A25C29' END
WHERE store_slug='noctiva' AND short_name IS NULL
  AND lower(trim(name)) IN ('yocool premium','yocool mixto','yocool helveticus','yocool shirota','yocool gasseri',
    'yocool original','yocool original reuteri','yocool gastrus');
