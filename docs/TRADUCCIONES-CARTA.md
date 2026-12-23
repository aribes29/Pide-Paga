# Traducciones de la carta (desarrollo)

La plataforma distingue interfaz de textos de cada comercio. El original y los
identificadores de productos/extras nunca se modifican por cambiar de idioma.
Los nombres, descripciones, ingredientes y nombres cortos de extras se pueden
revisar por el propietario para los seis idiomas de la plataforma, con fallback al
original si faltan o han cambiado los datos. No hay traducción automática externa,
coste ni envío de cartas a terceros.

- **Productos:** abrir la ficha de edición del producto → Traducciones → elegir
  idioma y revisar nombre, descripción, ingredientes. Los extras específicos del
  producto están enlazados en esta pantalla.
- **Extras de tienda:** abrir edición del extra → Traducciones → elegir idioma,
  revisar nombre y nombre corto. Al guardar se exige confirmar revisión.
- El cliente cambia idioma en la ficha, catálogo, selección y resumen de extras,
  y carrito sin cambiar importes, ID, disponibilidad ni contenido de pedidos.
- La traducción se guarda asociada a tienda, entidad, idioma y fuente exacta;
  si cambia un campo original no se reutiliza su anterior traducción.
- Para NOCTIVA, los textos exactos conocidos del catálogo demo tienen ejemplos
  revisables, limitados a NOCTIVA y a los extras/variedades identificados o a
  coincidencias exactas de la lista de ingredientes de PREMIUM. Los nombres de
  cultivos y marca se preservan. Otras cartas necesitan su revisión, no se traducen
  por sustitución de palabras aisladas. Los resúmenes propios de las variedades
  NOCTIVA son etiquetas de plantilla; el resto de datos comerciales quedan
  editables. El texto y los alérgenos deben confirmarse por el comercio.
- La migración `drizzle/0047_catalog_translations.sql` es aditiva. Aplicar primero
  la migración en el entorno de desarrollo correspondiente, después compilar el
  bundle. Si no está aplicada, la lectura permanece compatible y el editor
  devuelve una explicación al intentar guardar. No aplicar al entorno de
  producción sin validar y autorizar el despliegue. Ninguna base activa fue
  modificada durante estas pruebas.

