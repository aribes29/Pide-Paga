-- El titular ya verificado de NOCTIVA gestiona también el restaurante de prueba.
-- No concede acceso a personal, a identidades nuevas ni al registro de clientes.
INSERT INTO store_memberships(store_slug,google_subject,access_role)
SELECT target.slug,source.google_subject,'owner'
FROM stores AS target
JOIN store_memberships AS source ON source.store_slug='noctiva' AND source.access_role='owner'
WHERE target.slug='brasa-y-barrio'
ON CONFLICT DO NOTHING;
