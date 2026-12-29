# Búsqueda aproximada de ciudad y código postal

Fuente: [GeoNames, códigos postales de España](https://download.geonames.org/export/zip/ES.zip), descargado el 23 de diciembre de 2026. El README del ZIP indica licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). SHA-256 del archivo: `7a48f9584c2e62cf974d2d5aa8dcc827abdfa7fa2068568df8ba64f75d4aefd2`.

La aplicación transforma las coordenadas públicas en un índice estático: promedia puntos distintos por nombre y provincia y por código postal y localidad. Se admiten nombres sin signos diacríticos, códigos de cinco cifras y `localidad, provincia`. Si existen varias coincidencias, se presentan opciones en vez de adivinar. No es geocodificación de una calle ni certifica ubicación real o cobertura de entrega; las distancias son aproximadas en línea recta. No se envían consultas a GeoNames, Google u otro tercero en tiempo de ejecución. La ruta existente `/comprar` conserva sesión, origen, límite de solicitudes y respuesta sin coordenadas privadas de tiendas.

Regeneración local: descargar manualmente el ZIP, verificar licencia y contenido, ejecutar `python scripts/generate-spanish-localities.py <ES.zip>`, revisar diferencias y realizar las pruebas de directorio. La aplicación no descarga datos ni cobra servicios por sí sola.
