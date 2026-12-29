# Plantillas y editor visual experimental

## Acceso y funcionamiento

En **Mis tiendas → Mi cuenta → Plantillas**, el administrador puede ver los perfiles neutros NOCTIVA (heladerías/fermentos), Brasa & Barrio (hamburgueserías), bar/coctelería, cafetería, restaurante, pastelería y general. No se copian catálogos ni imágenes privadas de los comercios de ejemplo. Desde el menú **Diseño** de su tienda, el encargado con rol propietario puede editar su copia particular. Los empleados no reciben permisos nuevos.

En el editor, la chincheta fija o desancla los bloques existentes: identidad de cabecera, categorías y catálogo. Se pueden arrastrar, ajustar mediante flechas y cambiar su orden de capas. Hay posiciones independientes para escritorio y móvil. Se permiten solapamientos, con aviso, y un selector de bloque permite seleccionar incluso un bloque tapado. El subtítulo y título del catálogo son texto plano editable. No se admite HTML ni CSS de usuario. Los bloques esenciales de identidad, categorías y catálogo no se pueden eliminar para no suprimir funciones básicas. Los límites (horizontal hasta el 40% del ancho del elemento, vertical hasta 200 px, capas 0–8) son deliberadamente conservadores.

**Guardar borrador** no modifica el catálogo activo; **Publicar diseño** confirma la versión. Una edición desde otro dispositivo invalida la revisión anterior. El encargado edita solo su tienda, y el administrador solo una plantilla maestra; la autorización se valida además en la escritura.

## Versiones y datos

Migración aditiva 0054: tablas de plantillas maestras con versión y revisión, y copias por tienda. Un disparador registra nuevas tiendas y copia la versión de plantilla publicada correspondiente al insertar configuración operativa; no enlaza dinámicamente las ediciones posteriores. Tiendas que existían antes de esta migración conservan su apariencia y pueden inicializar su copia neutra al guardar por primera vez. Las funciones base de CSS y las ilustraciones son compartidas; el encabezado real sigue usando los datos y la marca del comercio.

La vista de biblioteca utiliza contenido ficticio, las mismas reglas de paleta y componentes principales de la carta. No equivale todavía a una reproducción píxel a píxel de la tienda real: el editor utiliza tarjetas sintéticas, no pedidos ni stock real, y su modo móvil es una vista acotada. Las reglas de posición se aplican al catálogo público real mediante CSS parametrizado y no cambian formularios, precios, inventario ni carrito. El editor y la biblioteca utilizan las seis lenguas de la plataforma, con etiquetas fijas traducibles y textos comerciales conservados. La vista previa del alta se enlaza a la versión maestra publicada correspondiente a la categoría, como se detalla a continuación. No autoriza desplegar ni cambiar producción.

## Pruebas

- `npm run build`, `npm run check:sql`
- `node --test test/store-design.test.mjs`: límites e inyección CSS, versiones, borrador, publicación, revisión obsoleta, origen, aislamiento y texto escapado.
- `CHROMIUM_EXECUTABLE=/ruta/chromium node --test --test-force-exit test/e2e/store-design.test.mjs`: pin, edición y guardado, vista móvil, copia de nueva tienda.

## Vista previa en alta progresiva v2

El asistente autenticado obtiene exclusivamente las versiones publicadas de las plantillas maestras al leer `/modo` (no los borradores del administrador). La categoría confirmada determina el motivo: no hay selector de plantilla arbitrario en el asistente experimental. La vista previa muestra el nombre y versión de la plantilla, posiciones y capas de escritorio/móvil, textos publicados, paleta y estructuras comunes del catálogo, con el nombre, color y las imágenes comerciales autorizadas. No se muestran los productos pendientes en la carta simulada; sus nombres se muestran aparte como revisión privada. Las acciones de pedido son ilustrativas y no envían pedidos.

La petición de creación del asistente lleva identificador y versión vistos. Si el administrador actualizó la plantilla después de la vista previa, la inserción atómica se rechaza sin crear la tienda y se solicita revisar de nuevo. Repetir una publicación ya realizada conserva el mismo identificador y versión. El alta tradicional y clientes antiguos mantienen compatibilidad sin el campo de versión. Las capturas son de diseño común, no una comparación píxel a píxel de toda la tienda: disponibilidad real, barra de carrito e información del comercio usan sus componentes normales ya publicados. Los extras globales incompletos siguen bloqueando la publicación por seguridad hasta revisarlos; no se inventan precios ni se descartan silenciosamente.

Prueba HTTP adicional: `node --test test/onboarding-template-master.test.mjs` comprueba versión, motivo correcto, snapshot, CSS y textos publicados, rechazo de versión obsoleta y repetición segura. Prueba E2E: `test/e2e/onboarding-template-master.test.mjs` comprueba vista móvil/escritorio y creación real en DB de pruebas.


## Caja de herramientas (aproximación posterior, experimental)

Al desanclar con la chincheta, el icono **Herramientas** abre un panel al lado del lienzo en escritorio; en móvil aparece de manera compacta sobre él. Se pueden añadir hasta 24 elementos propios: botón, texto, campo de entrada e imagen. Cada uno tiene identidad, etiqueta propia y geometría (posición horizontal relativa al ancho, vertical en píxeles, ancho relativo, alto y capa) independiente para escritorio/móvil. Se mueve arrastrando; las cuatro esquinas redimensionan. El elemento seleccionado tiene papelera y el selector permite elegirlo incluso cuando queda tapado. Deshacer restaura hasta 30 cambios de elementos propios, antes de guardar. Con teclado se pueden mover con flechas, cambiar tamaño desde un tirador enfocado con flechas y borrar con Supr. Las capas y solapamientos no se corrigen automáticamente.

La etiqueta es parte del botón, no un texto suelto. Se puede editar la etiqueta básica. Los nuevos botones sin acción son marcadores deshabilitados, las imágenes son marcadores sin archivo, y un campo permite escribir localmente sin enviar ni persistir la entrada. Configurar acciones, subir imágenes propias, colores, propiedades avanzadas y nuevos tipos de elementos son fases posteriores. El editor usa datos de ejemplo; los controles de compra reales solo funcionan en la tienda pública. Bloquear el pin elimina los tiradores y desactiva la edición; guardar/publicar siguen siendo explícitos.

No requiere migración adicional: los elementos viven en el JSON versionado que ya existe. Versiones anteriores sin elementos siguen siendo válidas. Las plantillas maestras solo se copian al crear tiendas nuevas; el propietario puede editar y publicar su copia sin actualizar la maestra. La vista del alta y la carta pública muestran la misma geometría; la última obtiene CSS parametrizado por identificadores y coordenadas validados en el servidor, sin relajar CSP ni ejecutar HTML/JS del comercio. Se rechazan identificadores repetidos, tipos desconocidos, posiciones y tamaños fuera de límites; las etiquetas se escapan. Los campos nuevos no envían datos, y la caja de herramientas no aparece en la carta pública.

La prueba E2E del editor comprueba añadir los cuatro tipos, cambiar etiqueta, arrastrar y redimensionar, eliminar y deshacer, bloquear, escribir en un campo sin enviarlo, guardar, publicar, heredar la versión y editar una copia individual; también verifica la geometría publicada con CSP. La prueba E2E de alta comprueba que las posiciones móvil y escritorio se respetan en la vista previa y el JSON copiado.

## Carta de consulta (plantillas con diseño v2)

Al pausar pedidos QR, la carta sigue mostrando los productos y sus precios desde el propio QR, sin cesta ni controles de pedido. En el diseño visual de las siete plantillas, la navegación de consulta (Volver a tiendas y Cerrar sesión) se coloca después del catálogo, sin barra flotante que tape precios o fichas. Al reactivar pedidos se restablece la barra fija del carrito. El selector nativo de idioma dispone de ancho para los seis nombres completos incluso a 320 px. No se modifican los datos operativos, el QR ni las reglas de pedido. `test/e2e/template-consultation-layout.test.mjs` comprueba siete comercios ficticios, tres anchos, ambos temas, todos los idiomas, precios visibles y vuelta de la barra fija al reactivar.
