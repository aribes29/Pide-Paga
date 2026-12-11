# Catálogo privado: alta de productos (primer incremento)

## Qué se aprovechó de Scandiweb
La tienda PHP separa el formulario de alta, el handler, la fábrica de productos y la persistencia. Conservamos la separación de responsabilidades y las consultas parametrizadas. No copiamos su modelo DVD/libro/mueble ni la duplicación del modelo de producto y la validación entre PHP y JavaScript. Por ahora basta un formulario nativo y una regla central en TypeScript. No se modificó el proyecto de referencia.

## Decisiones para Pide-Paga
- Desde Mis tiendas → NOCTIVA → Nuevo producto. El formulario tiene foto, nombre, descripción, ingredientes, cantidad por producto con unidad y precio en EUR. La cantidad no representa inventario. No publica el producto para clientes ni cambia los pedidos o pagos.
- La sesión de comercio debe pertenecer al propietario actual; el filtro por tienda, rol y sesión se vuelve a aplicar en las consultas de escritura y lectura. El POST requiere el mismo origen. Las cadenas de usuario se escapan al renderizar.
- Los precios y cantidades se representan con enteros (céntimos y milésimas de la unidad). Una misma escritura guarda datos y foto; las fotos JPEG, PNG y WebP se limitan a 1,5 MB y se comprueba su firma. Se sirven por un enlace privado que comprueba la tienda, sin depender del nombre del fichero ni del MIME declarado por el navegador. No se añaden fotos públicas.
- D1 basta para este piloto con su límite de fila de 2 MB; si el catálogo crece, pasar fotos a almacenamiento de objetos antes de admitir archivos grandes o varias fotos. Referencia: https://developers.cloudflare.com/d1/platform/limits/
- Los logs registran la operación por nombre de ruta, HTTP y duración, sin nombres de tiendas, fotos, ID ni datos del formulario.

## Pruebas
- `npm run build && npm test`: 19 pruebas verdes. Nuevas: decimales, unidad, duplicados, alta y recuperación de foto, tamaño y formato, validación de origen, separación por tienda y revocación.
- Un recorrido Playwright en `test/e2e/catalogo.test.mjs`: móvil, sesión de prueba sobre SQLite temporal, ir desde Mis tiendas, seleccionar foto, guardar y comprobar el enlace privado. Intercepta el tráfico; no toca la web publicada ni Google real. Ejecutar con Playwright Core y Chromium disponibles: `PLAYWRIGHT_MODULE=/ruta/playwright-core/index.mjs CHROMIUM_EXECUTABLE=/ruta/chromium CATALOG_CAPTURE_DIR=/ruta/capturas node --test test/e2e/catalogo.test.mjs`. En el entorno de despliegue no arrancó Chromium porque solo estaba el lanzador, sin su ejecutable; no se generaron capturas.
- Verificación publicada: comprobar redirección al acceso de tienda sin sesión y autorización de formulario con una sesión real. Nunca crear un producto ficticio en NOCTIVA para probar sin avisar.

## Segundo incremento: catálogo y corrección del envío móvil
- Un POST real llegó al servidor y obtuvo 403. El formulario heredaba `no-referrer`, que puede hacer que una navegación POST envíe `Origin: null` ([estándar Fetch](https://fetch.spec.whatwg.org/#origin-header)). Se usa `same-origin` solo en la respuesta del formulario; sigue sin enviarse referente a otros dominios y el servidor mantiene la comprobación estricta de origen, sesión y rol. Los rechazos del formulario muestran una explicación, no una pantalla vacía.
- Solo nombre, descripción y precio son obligatorios. La migración conserva filas y fotos anteriores; los campos que falten se guardan como NULL. Tras guardar: redirección a la tienda, confirmación y tarjeta con foto (o «Sin foto») y nombre. La ficha y la miniatura requieren pertenecer a esa tienda, y el alta sigue reservada a su propietario.
- Se añadieron pruebas de envío con los tres campos, migración con conservación de foto, separación de fichas entre tiendas, acceso del personal autorizado y cabeceras de origen. Se amplió el recorrido Playwright para comprobar el origen real del POST, el retorno a la tienda y la ficha.
- Resultado del segundo incremento: 21 pruebas unitarias/de integración y 1 E2E Playwright en Chromium con viewport 390 × 844. El navegador envió Origin válido, recibió 303, regresó al catálogo, mostró la tarjeta y abrió la ficha. El E2E usa un servidor HTTPS temporal de loopback y SQLite en memoria; traduce únicamente el origen local al origen lógico del Worker. No utiliza datos reales ni verifica una cuenta Google en producción. Capturas guardadas: formulario, catálogo tras guardar y ficha.

## Tercer incremento: fotos grandes sin perder el formulario
- El envío mejorado conserva los seis campos en el documento actual cuando falla la foto, el servidor rechaza la petición o no se puede confirmar el resultado. No crea borradores ni usa almacenamiento del navegador. La restauración no abarca cerrar o recargar la página.
- Sin servicios externos. Solo si la imagen original supera 1,5 MB, Chromium y los navegadores compatibles la decodifican con createImageBitmap, respetando la orientación habitual, y la recomprimen como JPEG en Canvas. Empieza por 1600 píxeles en el lado mayor y no amplía la imagen. Se elimina el contenido auxiliar de la imagen al reexportarla; el original no se modifica. Límites locales: 30 MB y 60 megapíxeles.
- Se mantiene el límite y la validación del servidor. El envío mejorado devuelve JSON; el formulario nativo conserva su redirección. Permisos y verificación de origen sin cambios.
- Resultado: 24 pruebas unitarias/de integración y un recorrido Playwright en Chromium móvil 390 × 844. Se comprobó que tras un 422 siguen nombre, descripción, ingredientes, cantidad, unidad y precio. Una foto PNG original de más de 1,5 MB se redujo a JPEG por debajo del límite, se guardó una sola vez y se abrió su ficha. Se guardaron capturas del rechazo con los datos aún visibles, el formulario, el catálogo y la ficha con datos ficticios.

## Miniaturas estables desde el primer producto
- La cuadrícula del catálogo reserva columnas según el espacio disponible, no según la cantidad de fotos. Las tarjetas conservan la proporción 4:3 y tienen un ancho máximo de 10 rem. La foto de la ficha no cambia.
- Pasaron 24 pruebas unitarias/de integración. Playwright comparó ancho y alto de la primera miniatura con uno y dos productos y los de la segunda tarjeta, a 320, 360, 390 y 800 px. Capturas del catálogo con uno y con dos productos guardadas.

## Precio, modificación y papelera
- El precio aparece a la derecha del nombre, sin agrandar la miniatura. La portada de NOCTIVA ya no contiene «VISTA PREVIA · TIENDA».
- El propietario puede modificar los campos o conservar, sustituir o quitar la foto. «Borrar producto» cambia su estado a papelera; no elimina datos ni imágenes. Los borrados se excluyen del catálogo, las fichas y los enlaces de foto. «Recuperar» reactiva el mismo producto con sus últimos datos y su foto.
- La papelera se abre desde el icono inferior derecho. La papelera y las escrituras exigen rol de propietario de esa tienda, sesión vigente y, en los POST, verificación de origen. Se conserva el acceso de lectura del personal autorizado a las fichas activas.
- 26 pruebas unitarias/de integración y un recorrido móvil Playwright en Chromium. Comprobados precio a la derecha, icono, edición, borrado, recuperación, foto persistente y separación de permisos. Capturas del detalle y la papelera guardadas con productos de prueba.

## Stock e inventario
- «Cerrar sesión de tienda» y «Papelera» comparten la barra inferior de la tienda. Guardar una modificación vuelve al catálogo, no a la ficha.
- En la ficha se muestra el stock disponible. El propietario introduce unidades enteras positivas en «Cantidad» y elige «Añadir stock» o «Quitar stock». El ajuste es atómico, con comprobación de tienda, sesión, rol, origen y estado activo. No se puede bajar de 0 ni superar 999 999 unidades, ni siquiera con solicitudes simultáneas. Se limita también el tamaño del cuerpo de la petición. Los avisos de stock aparecen debajo de «Cantidad» y devuelven el foco a ese campo para que pueda corregirse el valor. El stock es independiente de la cantidad por producto (g, ml, etc.).
- La vista de inventario se muestra bajo Productos y comparte su paginación. Los productos existentes empiezan con 0; editar no altera el stock y recuperar de la papelera conserva las unidades.
- Pasaron 28 pruebas unitarias/de integración y el recorrido Chromium móvil con Playwright: barra y formulario alineados, validación de vacío, edición y retorno a tienda, suma y retorno al inventario, conservación tras papelera y cierre de sesión. Se guardaron capturas con datos de prueba.

- El recuadro STOCK separa el total de existencias de las unidades puestas a la venta. Los productos existentes empiezan con 0 a la venta sin modificar su stock. Por ejemplo, si hay 8 disponibles y se ponen 3 a la venta, el stock total sigue siendo 8. Para bajar de 3 existencias habría que retirar primero unidades de la venta. Ambos límites se verifican atómicamente y en la base de datos. No se habilitan pagos. Los pedidos de prueba se gestionan por separado.

## Piloto de cliente

- El acceso Cliente comparte la configuración OAuth de Google, pero usa una sesión y un carrito separados de Tienda. La modalidad queda ligada al estado de inicio de sesión en el servidor. No crea una membresía ni guarda el correo del comprador.
- Una sesión de cliente ve todas las tiendas declaradas. Su catálogo, las fichas y las fotos se limitan a productos activos con unidades a la venta. No hay acceso al inventario ni a acciones del propietario. El sitio conserva el acceso privado de la demo.
- «Añadir al carrito» admite unidades enteras positivas y comprueba la cantidad acumulada con el cupo a la venta. El servidor calcula los subtotales con los precios vigentes, no con los que envía el navegador. El carrito va separado por tienda y sesión; no reserva existencias y se pierde al cerrar sesión. «Realizar pedido» se habilita con un carrito válido. Al confirmar, guarda un pedido de prueba, fija el precio y nombre de cada línea, descuenta las unidades pedidas y vacía el carrito. No se cobra, no se envía correo y no se simula un envío.
- Pruebas: `npm run build && npm test` (sesiones, catálogo, límites, privacidad y totales) y `test/e2e/catalogo.test.mjs` en Chromium móvil (selector de acceso, carrito, total, pedido y detalle de tienda). El intercambio OAuth usa una identidad simulada en las pruebas; el proveedor real conserva la URI registrada.

- El propietario ve «Número de pedidos» en la portada, con navegación a la lista y al detalle privado. La confirmación es atómica; un reenvío del mismo formulario no duplica el pedido y dos carritos no pueden vender las mismas últimas unidades. NOCTIVA conserva el tema visual día/noche al pasar del catálogo cliente a la ficha.

## Avisos de pedidos y roturas de stock

- En las vistas de gestión se consulta el número de pedidos cada 5 segundos mientras la pestaña está visible; al volver, la comprobación es inmediata. Se actualiza la lista de pedidos recientes sin recargar la página. El detalle que se está consultando no cambia. El aviso es visual y opcionalmente sonoro.
- «Activar y probar sonido» habilita un timbre de tres campanillas sintetizado sin servicios ni archivos externos. El control de volumen y el del dispositivo permiten adaptarlo a la cocina. Algunos navegadores requieren un toque tras navegar; no es una notificación con la web cerrada.
- La confirmación del pedido y el descuento de todas sus líneas siguen siendo una sola operación atómica. Si otra compra deja un producto sin unidades, se rechaza el pedido completo y se indica el producto agotado o las unidades restantes. Se guarda el nombre visto al añadir el producto al carrito para poder identificarlo aunque ya no se muestre en el catálogo.

### Carta de cliente: diseño táctil
La carta y ficha usan el tema del prototipo: portada contenida, imágenes de día y noche de NOCTIVA, tarjetas con foto/descripcion/precio, categorías reales y barra fija de carrito con enlace a su resumen. En tiendas sin categorías no aparecen filtros artificiales. El panel de tienda, sesiones, precios, carrito, validaciones de compra y pago no cambian. Sin categorías nuevas en el editor, los productos no clasificados aparecen en «Todo».

Las migraciones 0011 y 0012 añaden una categoría opcional y sustituyen el catálogo activo de NOCTIVA por cuatro productos ilustrados de prueba (Natural, Vainilla, Dúo para compartir y Cacao). Los productos anteriores se mueven a la papelera, conservan existencias y pueden recuperarse; no se alteran pedidos históricos ni otras tiendas. Cacao queda con cero unidades como en la demo, por lo que aparece en el panel pero no en la carta de cliente hasta ponerlo a la venta.

### Compra directa y personalización
Cada tarjeta enlaza a su ficha y tiene una acción independiente «+ Añadir» (una unidad sin extras). La carta conserva posición y categoría al añadir con JavaScript; sin JavaScript sigue funcionando por formulario. «Ver pedido» abre el carrito modal, con enlace navegable como alternativa. El modo día usa un fondo casi blanco. Los artículos publicados sin unidades se muestran «Agotado»; los borradores nunca puestos a la venta y la papelera permanecen ocultos.

La ficha de Natural ofrece Canela (+0,30 €) y Mezcla de semillas (+0,60 €), como en la demo. La cantidad y los extras actualizan el subtotal; el servidor calcula el precio real y valida los extras. El carrito permite líneas distintas para un mismo producto con y sin extras. Los pedidos guardan los extras y sus precios y descuentan el stock agregado dentro de la misma operación atómica. No cambia la configuración de cobros.

### Diseño de gestión de NOCTIVA
El modo tienda comparte cabecera, portada contenida y colores día/noche con la carta de cliente. La preferencia del tema se conserva al pasar entre portada, fichas, formularios, papelera y pedidos. Se mantienen los controles de inventario, avisos y gestión; no se añade carrito al panel ni cambia el permiso de tienda. Cerrar sesión y Papelera comparten una barra inferior sólida, con espacio al pie del contenido para no tapar el final de la página.
En modo cliente, los enlaces que regresan a la carta ya no dibujan un marco en el título. Al realizar el pedido, el foco pasa al aviso de confirmación dentro del carrito; los indicadores de teclado se mantienen en controles interactivos.
La portada del panel en modo día tiene un degradado crema, texto oscuro y la escena iluminada; el fondo y degradado nocturnos no cambian.
En el panel de NOCTIVA, la portada mantiene altura, recorte y composición al alternar día/noche. «Avisos» (campana) y «Núm. pedidos» comparten fila; el alta «+ Añadir producto» se sitúa junto al título Productos. El ajuste no afecta a los permisos ni desactiva avisos.
Brasa & Barrio es un restaurante de prueba separado de NOCTIVA. Las migraciones 0014 y 0015 incorporan los cinco platos ilustrados, sus categorías, disponibilidad y extras de la demo, y dan acceso al titular ya verificado de NOCTIVA, sin incluir al personal. La carta y el panel reutilizan el diseño crema/verde y la ilustración original. No se activan pagos, QR de mesas ni envíos; los pedidos de prueba, el carrito y las existencias quedan separados por tienda.
La campanita, la prueba del sonido y el volumen están solamente en la pantalla principal de cada tienda. La lista se sigue actualizando y el detalle sigue mostrando avisos cuando llegan pedidos; se respeta el sonido activado en la misma pestaña, sujeto a las restricciones de audio del navegador.

### Mesas y puntos con QR
El titular registra el código de cada mesa o el código/nombre de un comercio colaborador, con dirección opcional. El código es único entre los puntos activos de cada tienda. Cada punto tiene un QR imprimible y descargable, generado en el servidor sin terceros. No se crean puntos de ejemplo ni se contacta con comercios. «+ Añadir punto de entrega» abre el alta desde el panel. Al borrar un punto se retira de la lista y se invalida su QR, sin perder el historial. Si se reutiliza el código se genera un QR nuevo.

El QR abre la carta con el punto, incluso al volver de Google. El cliente también puede elegir un comercio de recogida en el carrito. Al confirmar, el servidor liga el punto activo a la tienda y guarda sus datos en el pedido de forma atómica; el panel muestra la mesa o el comercio. Los pedidos de prueba sin QR siguen disponibles. Esto no activa pagos, repartos, asociaciones comerciales ni modifica quién puede entrar al sitio.
Al abrir Avisos en la portada, los ajustes ocupan todo el ancho útil por debajo de la fila. El botón «Núm. pedidos» permanece en su sitio. Este botón y «+ Añadir producto» mantienen margen respecto al borde derecho.
La campanita dorada muestra una raya diagonal roja si el sonido está desactivado o el volumen está a cero. Esto no quita los avisos visuales.
En NOCTIVA y Brasa & Barrio los accesos del titular se agrupan en «Consulta» (pedidos con contador, puntos de entrega) y «Añadir» (producto, punto de entrega). Los botones de ambas filas tienen el mismo color. Sobre ellas, tocar la campanita o «Avisos» activa o silencia el sonido y muestra u oculta el volumen en esa misma línea. No aparece un panel de ajustes debajo.

### Contraste del cartel QR al imprimir

- El cartel usa un PNG opaco con módulos negros y margen blanco; «Descargar QR» conserva el SVG vectorial. Los dos codifican el mismo enlace y mantienen los permisos de la tienda.
- Pruebas: inspección y decodificación del PNG sin invertir colores, y acceso al cartel de ambas tiendas. El recorrido Playwright emula modo oscuro automático y medio de impresión, comprueba los píxeles blanco y negro y, con `CATALOG_CAPTURE_DIR`, guarda un PDF ISO B6 de prueba. La previsualización nativa de Android debe comprobarse en el dispositivo.

### Avisos y accesos de puntos de entrega

- El panel reproduce la campanita al activar Avisos o al confirmar un volumen mayor que cero. No suena al desactivar, al bajar a cero ni al restaurar la preferencia al navegar.
- «Puntos de entrega» abre la lista sin el formulario. «+ Punto Entrega» abre el formulario sin la lista y, tras guardar, muestra el enlace al cartel QR.
- Integración: ambas tiendas cubren rutas separadas, altas y errores. Playwright prueba las notas programadas al activar y al cambiar el volumen, el silencio al desactivar o elegir cero, y la navegación lista/formulario/QR en móvil.

- Papelera: el enlace de vuelta queda tras los productos y la paginación, o tras el aviso si está vacía. La integración comprueba el orden y Playwright comprueba su posición y destino en móvil.

### Enlaces de vuelta

Las tiendas y el modo cliente comparten el enlace de navegación secundario al pie de las pantallas: flecha izquierda decorativa, nombre del destino y área táctil de al menos 44 px. Usa los colores de cada tema y respeta el punto de entrega, la consulta y el ancla al navegar. La salida del carrito sigue cerrando el diálogo sin recargar. Las pruebas verifican la estructura del enlace y el recorrido móvil en catálogo, papelera, pedidos, puntos y carrito.
