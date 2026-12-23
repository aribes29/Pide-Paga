# Traducción automática de la carta — diseño en develop

El texto de un producto o extra no forma parte del código de la web. Con el
servicio activado, una descripción nueva se traduce una vez por idioma en
segundo plano y se guarda en D1; al seleccionar idioma, el navegador muestra
datos ya persistidos. No necesita recompilar ni contactar Google al leer.

## Flujo y consentimiento

En la tienda → Ajustes → Idiomas de la carta → Traducción automática, el
propietario elige el idioma original entre español, catalán, inglés, francés,
alemán y neerlandés; declara marcas/nombres que deben conservarse y autoriza
enviar a Google **sólo los campos de su carta que prepara para publicar**, incluso
borradores. La opción está desactivada por defecto. El selector es deliberado:
no se adivina el idioma original porque muchos nombres de platos son mixtos o
nombres propios. Si el idioma elegido no era correcto, corregirlo cambia la
revisión de configuración y regenera automáticamente las traducciones. Los
cinco idiomas distintos del original se preparan en la cola. Las traducciones
manuales exactas tienen prioridad y no se sobrescriben; si el original cambia,
el editor avisa que la revisión manual anterior está desactualizada y la
traducción antigua deja de mostrarse. Podrá usarse la nueva traducción
automática pendiente de revisión; si aún no llegó, se conserva el original.

Se mantienen originales, IDs, precio, stock, pedidos y snapshots. Los ingredientes
automáticos muestran también el texto original; los alérgenos declarados no
se reemplazan por inferencias. El proveedor de traducción puede equivocarse:
la tienda debe revisar el resultado y puede editarlo. Las marcas declaradas,
la denominación de tienda y algunos identificadores científicos/acrónimos
quedan protegidos por marcadores. Las traducciones de nombres propios no
reconocidos requieren que el propietario los añada a su lista de exclusión.
Si el proveedor modifica un marcador, se descarta la traducción. No se envían
campos de cliente, sesión, fotos, direcciones privadas, pedidos o pagos; los
textos con patrones de e-mail, URL o teléfono se rechazan conservadoramente.

## Control de costes y recuperación

El puerto `CatalogTranslationPort` desacopla la aplicación del adaptador
Google Cloud Translation Basic v2 NMT REST. Los tests usan un proveedor ficticio.
Se registra una cola persistente y se concilia el catálogo vigente después
de guardar/editar una ficha, un extra, las preferencias o de importar una carta,
y en cada ejecución del cron. No se bloquea el guardado si el proveedor falla.
El hash de fuente+idiomas+protecciones funciona como caché por comercio, sin
reutilizar textos entre tiendas. Guardar sin cambios no regenera trabajos;
revertir a un texto anterior reutiliza caché. Los trabajos se procesan de cinco
en cinco bajo bloqueo global, con timeout de 6 segundos y reserva previa de
caracteres. Si la respuesta se pierde, no se reintenta automáticamente porque
podría haberse facturado; el comercio puede autorizar explícitamente el
reintento, dentro de los límites. Se reintenta 429 con retroceso acotado.

Límites conservadores de la aplicación: 100.000 caracteres enviados por comercio
y mes UTC y 250.000 globales por D1/mes UTC, incluidos marcadores y todos los
idiomas destino, incluso solicitudes fallidas. El cupo restante se recupera el
mes siguiente. Con cartas muy grandes el trabajo queda pendiente y continuará
en segundo plano (no se suben los límites automáticamente). La caché sin
actualizaciones se limpia a los 90 días. La cuota de Google debe limitarse
separadamente en su proyecto, especialmente si comparten credencial varios
entornos. A fecha de comprobación 23/12/2026, Google anuncia crédito mensual
equivalente a los primeros 500.000 caracteres NMT y 20 USD por millón después.
Así, 250.000 caracteres son 5 USD teóricos si el crédito ya se agotó fuera de
esta aplicación. No se ha habilitado facturación ni se garantiza gratuidad
si cambia la tarifa o se utiliza el proyecto para otras aplicaciones.

Fuentes oficiales:
- https://docs.cloud.google.com/translate/docs/reference/rest/v2/translate
- https://cloud.google.com/products/translate/pricing?hl=es

## Activación futura (no realizada)

1. Aplicar primero migraciones 0047 y 0048 en la base de desarrollo adecuada.
2. Configurar Cloud Translation API en un proyecto autorizado, revisar su
   facturación, cuotas, privacidad y tratamiento de datos (Basic usa endpoint
   global; si se necesita residencia UE, evaluar Advanced regional antes de
   habilitar). Crear una credencial exclusiva de servidor, restringida a la API
   de traducción, nunca reutilizar Google Maps u OAuth. No compartirla por chat,
   no copiarla en Git, HTML, logs ni JS cliente. Guardarla como secreto
   `GOOGLE_TRANSLATION_API_KEY` y activar separadamente
   `CATALOG_TRANSLATION_ENABLED=1` sólo tras autorización. Sin los dos valores
   el adaptador no realiza solicitudes de red.
3. Configurar un Cron Trigger de Worker cada minuto que ejecute `scheduled`
   (o probarlo localmente con Wrangler `--test-scheduled` y evento manual).
   Pide-Paga ya implementa el manejador, pero no se ha provisionado un cron
   real; verificar que el hosting Sites permite enlazarlo o utilizar Worker
   autorizado. El guardado dispara además una tanda en segundo plano, el cron
   vacía la cola incluso si nadie sigue editando.
4. Activar por comercio con consentimiento. Probar primero en develop con
   textos de prueba, verificar cuota, latencia, recuperación y originales
   conservados. No activar producción sin revisión y autorización.

No se ejecutó una migración en la base activa ni se enviaron datos a Google.


**Control de presupuesto (23/12):** `GOOGLE_TRANSLATION_FREE_VERIFIED=1` es también requisito para activar la traducción real. Solo marcarlo después de verificar crédito, cuotas exclusivas del proyecto, consumo externo y facturación. No es una comprobación automática del proveedor. El presupuesto global de la plataforma no convierte resultados no medidos en gratuitos ni habilita un plan de pago. Si no se acredita la cuota gratuita, mantener la API desactivada.
