# Revisión de CodeRabbit · 29 de diciembre de 2026

## Alcance

La PR de integración es [#65](https://github.com/aribes29/Pide-Paga/pull/65), de `develop` a `staging`. Para respetar el máximo de 100 archivos por revisión se abrieron tres PR auxiliares en borrador, exclusivamente para análisis, que no deben fusionarse:

| Bloque | Archivos | Avisos del revisor |
| --- | ---: | ---: |
| [#66 Núcleo y adaptadores](https://github.com/aribes29/Pide-Paga/pull/66) | 90 | 20 (2 importantes) |
| [#67 Alta, dominio y migraciones](https://github.com/aribes29/Pide-Paga/pull/67) | 85 | 27 (7 importantes) |
| [#68 Pruebas](https://github.com/aribes29/Pide-Paga/pull/68) | 97 | 3 |

Son 50 avisos del revisor, no 50 vulnerabilidades. También se tuvieron en cuenta los comentarios de la revisión parcial anterior de #65, agrupando los duplicados. Se contrastaron con el código de `c8868ab` y se corrigieron los defectos vigentes sin activar pagos ni cambiar la configuración de los entornos. No se fusionó ninguna PR ni se publicaron los Sites.

## Correcciones

| Área | Comportamiento protegido o corregido |
| --- | --- |
| Invitaciones | Vincular la inspección y la aceptación a la misma prueba de identidad que muestra la página. Cambiar de cuenta en otra pestaña invalida la confirmación anterior; se mantienen la caducidad, la revocación y el canje atómico. |
| Editor y mesas | Exportación explícita de cambios en conflicto sin sobrescribir el diseño actual; permitir mover identidad solo al desbloquear, proteger la colocación pendiente y conservar el indicador de cambios al navegar mediante anclas o abrir otra ventana. |
| Alta progresiva | Reanudar la instantánea sincronizada más reciente; ofrecer recuperación local descargable ante conflictos; confirmar horarios del editor; mantener avisos de discrepancia y exigir nueva confirmación tras modificar precios; mostrar nuevos productos en el borrador bajo filtros coherentes. |
| Importación HTML, SVG y OCR | Lecturas acotadas sin búsqueda repetitiva de sufijos; atributos duplicados, referencias vacías, bloques inertes y selectores ambiguos rechazados; mantener divisas originales, nombres con decimales y estructura de filas/precios/recortes OCR. Los horarios discrepantes no pierden su estado. |
| Catálogo y pedidos | Búsqueda sin distinción de mayúsculas y acentos de los idiomas soportados (incluidos caracteres descompuestos), antes de paginar; mantener productos de consulta al retirar otros, sin confundirlos con agotados; distinguir precio pendiente; propagar recogida para llevar al detalle y conservar selección vacía tras validación. |
| Localidades | Conservar nombre completo, comas, barras y consultas al volver a usar el selector; admitir alias bilingües sin perder coincidencias ni limitar poblaciones válidas a las primeras 12. Se mantiene el archivo original de GeoNames y se añade un índice auxiliar pequeño. |
| Sesiones y cuotas | Conservar los tres valores editados al fallar la validación de una fila, con el control incorrecto identificado; comprobar la ventana temporal antes de invocar transcripción y liberar únicamente las reservas no utilizadas. No se cambian por defecto las políticas de sesión ni la configuración de facturación. |
| Interfaz e idiomas | Aplicar paletas y modo oscuro, filtrar plantillas por categoría, mantener traducciones al navegar internamente y validar horarios, traducir categorías/contadores nuevos, conservar texto de solicitudes y bloqueo de envío, reflejar errores asociados a campos, conservar foco y alternativa sin JavaScript. Calcular el cierre de una apertura continua. |
| Pruebas | Esperar confirmación real del POST de recogida, eliminar dependencia de la hora de ejecución y sincronizar las pruebas de sesión con el registro del siguiente temporizador. |
| Documentación | Alinear el alta única y precios pendientes, las restricciones de la importación y el alcance real de las excepciones y gráfico de horarios. |

CodeRabbit omitió `src/data/es-localities.json` por tamaño. Se comprobó de forma independiente que el JSON de 4.187.984 bytes contiene 35.254 claves de localidad y 11.150 códigos postales, sin filas malformadas, claves duplicadas dentro de un grupo ni coordenadas inválidas. Su SHA-256 se mantiene (`f9b21751b454c8a85fa7d3fb394ee5d1d4e3c48a4e34b6bb9f2f2f6f8f86d96e`). El nuevo índice auxiliar contiene 446 alias normalizados; todos apuntan a localidades existentes y conserva coincidencias directas y ambiguas. No se afirma que estas comprobaciones validen geodésicamente cada dato de origen.

## Validación

- Compilación: correcta.
- `npm run check:sql`: 289 consultas preparadas comprobadas.
- `npm test`: 313/313 pruebas unitarias y de integración superadas, sin saltos.
- Formato: todos los archivos TS/MJS editados pasan Prettier; la comprobación global ya señalaba un fichero E2E de OCR sin formato en el commit de partida. No se reformatea ese fichero para evitar ruido ajeno a esta revisión.
- Pruebas de regresión añadidas para cambio de cuenta, conflicto del editor, cruce de cuota, búsquedas, horarios, sesiones, recuperación de borradores y HTML/SVG seguro. Las pruebas utilizan fixtures; no se consultan proveedores de pago ni datos de comercios reales.

### Batería de navegador ampliada

Se ejecutaron los archivos E2E también fuera del conjunto habitual de CI, con Chromium de pruebas. En la primera ejecución: 84 casos, 74 aprobados, 8 fallidos, 1 cancelado por tiempo y 1 omitido por configuración. Se reprodujeron siete problemas en el commit de partida con el mismo navegador: navegación HTTPS local del fixture de fotos, detalle de producto, contador desactualizado de plantillas, posición inicial del puntero sobre un tooltip, precio provisional esperado incorrectamente como vacío, flujo de foco de Ajustes y geometría tipográfica de la portada.

Dos defectos detectados durante la integración se corrigieron antes de la entrega: el contador accesible del catálogo se convertía indebidamente en una notificación transitoria, y la revisión de productos pendientes de NOCTIVA mostraba dos selectores de idioma. Las nuevas regresiones E2E prueban retirada/reaparición de un producto con otro disponible para consulta y selección de idioma única. También se actualizaron las comprobaciones obsoletas de ocho plantillas (incluido el filtro conjunto de Restaurante V1/V2) y de precio pendiente 0 €, y la prueba del tooltip comienza con el puntero fuera de la zona activadora: las cuatro pruebas de esos tres archivos pasaron al repetirlas.

Los cuatro problemas preexistentes restantes no se ocultan ni se eliminan de la batería. Deben contrastarse con el navegador local y GitHub Actions antes de cualquier fusión. No se presenta la ejecución ampliada como íntegramente aprobada ni se cambia la interfaz solo para satisfacer selectores históricos.

## Segunda ronda: revisión del commit 6c101b3 (#69)

La CI de la primera ronda (incluidos CodeQL y dependencias) terminó correctamente. CodeRabbit revisó primero 448bf7e y después el HEAD exacto 6c101b3: 19 avisos abiertos, 3 importantes y 16 menores (14 de la revisión anterior y 5 adicionales, sin contarlos dos veces). Alberto autorizó contrastar y corregir todos los avisos válidos. Se reprodujeron los defectos en un checkout aislado, sin credenciales ni datos de clientes y sin activar proveedores.

| Grupo | Avisos | Corrección y cobertura |
| --- | ---: | --- |
| Persistencia durante el alta y extras | 5 | Separar capturas pendientes de las confirmadas para preservar cambios en cola; eliminar el panel si la copia coincide con lo confirmado, traducirlo al cambiar idioma y mantener recuperación descargable sin reemplazar el borrador remoto. Límites de nombre: 80 caracteres para extras comunes, 100 para los del producto, también cuando se recupera uno pendiente. |
| Extracción de carta e identidad | 7 | No convertir intervalos de precios ambiguos en un precio único; invalidar identidad HTML ambigua; respetar límites de cadenas, declaraciones, comentarios, reglas independientes y !important del CSS sin ejecutarlo; retirar el diagnóstico de ausencia de productos cuando la alternativa OCR textual tiene éxito. |
| Diseño y ajustes | 4 | Cancelar a los 30 s un envío sin respuesta, conservar texto y reactivar controles; no reintentar automáticamente ni afirmar que no se registró; deshabilitar etiqueta durante la colocación; conservar errores de imagen del modo correspondiente; asociar los errores de pago a su identificador sin perder las otras descripciones accesibles. |
| Catálogo, localidades y cuotas | 3 | Conservar coincidencias exactas de nombres y descripciones además del plegado de acentos; distinguir las comas de los paréntesis en nombres de localidades; intentar liberar ambas reservas cuando no se ha llamado al proveedor, aunque falle el borrado de la reserva de voz. |

La confirmación de recepción de una solicitud de mejora sigue siendo incierta si se pierde la respuesta de red: no se añade idempotencia a ese endpoint ni se reintenta automáticamente. Se advierte expresamente al usuario que compruebe el registro antes de volver a enviar. Las pruebas nuevas de navegador de alta, editor y ajustes quedan incorporadas a la CI junto con las existentes. No se modifica la autenticación, las políticas predeterminadas de sesión, la configuración de proveedores ni la base de datos real.

Validación del código integrado 047791bbcc5f36b040692b4c8dd92b43f73f4e75:

- Compilación, 289 consultas preparadas y Prettier en los 28 archivos TS/MJS editados: correctos.
- 321/321 pruebas unitarias/de integración (0 fallos, 0 omitidas).
- 12/12 E2E Chromium dirigidas: recuperación de captura/borrador incluida la carrera A→B→A, OCR real de fotos/PDF en los dos orígenes simulados, importación de carta, edición, apariencia y pagos. Sin proveedores pagados.
- En la ejecución adicional de catálogo y directorio en Chromium headless, el catálogo superó su caso y el directorio falló por la geometría de texto de la cabecera. El mismo fallo y las mismas coordenadas exactas se reprodujeron en el HEAD de partida 6c101b3 con el mismo navegador. Se conserva esa prueba; la validación del navegador normal de CI sigue pendiente.

## Tercera ronda: revisión del commit 3098b3e (#69)

CodeRabbit señaló dos incidencias nuevas (una importante, una menor). Alberto autorizó contrastar y corregir ambas y verificar los cinco hilos anteriores aún abiertos. Ambas se reprodujeron antes de corregirlas.

- **Capturas pendientes entre pestañas:** el contenido remoto idéntico no demuestra que la generación local haya sido aceptada. La confirmación de la petición asociada a esa generación exacta es necesaria para retirar por sincronización su copia recuperable. La regresión reproduce la lectura de la segunda pestaña entre dos guardados, el error 503, la descarga del dato pendiente tras recargar y su retirada al confirmar el reintento. Si no consta el reconocimiento (incluidas las capturas antiguas), se conserva la copia por prudencia.
- **CSS de cartas web:** se ignoran los delimitadores históricos `<!--` y `-->` únicamente entre reglas de nivel superior, sin eliminar el contenido encerrado ni alterar cadenas, valores, reglas anidadas o selectores ambiguos. Se mantienen los controles de identidad, consentimiento y URL; no se ejecuta CSS ni se descargan hojas externas.

### Comprobación de los cinco hilos anteriores

| Hilo | Evidencia |
| --- | --- |
| [Captura más reciente](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5085069871) | E2E: B se acepta, C falla; C permanece descargable y el remoto conserva B. |
| [Retirar copia sincronizada](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5085069878) | E2E: reintento correcto retira panel; una copia distinta permanece recuperable. |
| [Validador de pagos con varias descripciones accesibles](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5085069913) | E2E de Ajustes: Bizum e IBAN, visibilidad de errores y conservación de `aria-describedby` con dos identificadores, sin errores JavaScript. |
| [Diagnóstico OCR](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5085764338) | Regresión de extracción textual: se retira solo el diagnóstico de ausencia de productos cuando se recupera Sopa; se conservan las demás dudas y el fallo legítimo. |
| [Reglas CSS independientes](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5085764346) | Regresiones con `@import` y `@media`; se conserva la foto asociada sin descargar CSS externo. |

Validación del código integrado, en Windows con Node 24.22.0: compilación correcta, 289 consultas SQL, Prettier en los cuatro archivos de código y pruebas editados, 323/323 pruebas unitarias/de integración (reporter dot, salida 0), 40/40 dirigidas de importación web y OCR y 7/7 E2E dirigidas en Microsoft Edge (captura, revisión, dos casos de carta enlazada, dos de variante de menú y pagos). No es una batería completa de Edge. Pruebas con fixtures aislados, sin proveedores de pago, cuentas ni datos reales. Las comprobaciones de CI y la nueva revisión de CodeRabbit quedan pendientes tras la subida del nuevo HEAD. No se modifica la autenticación, las bases de datos reales ni staging/main.
## Cuarta ronda: revisión del commit 26d9f13 (#69)

La CI exacta del commit anterior terminó en verde (323 unitarias/integración y 42 E2E Chromium en cada ejecución PR/push, CodeQL y dependencias). CodeRabbit identificó cinco avisos adicionales; Alberto autorizó contrastar y corregir los válidos. Se reprodujeron los cinco y se verificó la misma familia de pérdidas en tres pestañas.

| Hallazgo | Corrección y cobertura |
| --- | --- |
| [Borrador y revisión antigua](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089095192) | La lectura de una instantánea atrasada y un 409 ya no pueden eliminar una copia de recuperación de otra pestaña. IndexedDB conserva las copias independientes por pestaña, migra la versión antigua y las retira por sincronización únicamente tras aceptar una petición que había observado esa generación y el contenido exacto. Un nuevo guardado fallido de la misma pestaña sustituye su recuperación anterior; los cambios distintos de otras pestañas quedan descargables. |
| [Capturas legadas](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089095203) | Migrar las claves antiguas incluso si el contenido coincide con el remoto, sin sustituir el pendiente más reciente. Las claves de captura son inmutables e independientes por generación: la confirmación no puede borrar una generación nueva ni la captura distinta de otra pestaña. Una clave malformada no oculta otras copias. Tanto la actualización del panel como la descarga exigen una lectura completa de IndexedDB y del almacenamiento local. Si falla, una copia completa anterior sigue disponible sin reemplazarla por una parcial; el aviso accesible advierte que puede faltar algún cambio reciente y permite reintentar la lectura. Si todavía no hay una copia completa, el aviso ofrece reintentar sin descargar un subconjunto. Los registros JSON malformados se ignoran de forma individual. |
| [Idioma del horario inválido](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089095183) | Localizar el día de la semana con el idioma seleccionado; regresión en los seis idiomas. |
| [Envío incierto](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089095171) | Indicar que se consulte a un administrador de Pide-Paga antes de reintentar. Se conserva el texto, se reactivan los controles y no se cambia ningún permiso ni se reintenta automáticamente. Seis idiomas comprobados. |
| [Dudas OCR duplicadas](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089095219) | Distinguir las líneas realmente asociadas por geometría de texto sin resolver, conservando las dudas de metadatos, horarios, precios y coincidencias ambiguas. Se evita ocultar duplicados no consumidos; no se cambia la propuesta ni la confirmación de los productos. |

La descarga de recuperación sigue siendo local, JSON compatible con los campos principales previos, con `additionalDrafts` y `additionalCaptures` cuando existen otras copias independientes. La recuperación pendiente de otra pestaña o una versión previa no se descarta solo por abrir una pantalla o cambiar de captura. No es un historial de versiones por pestaña: una captura posterior almacenada sustituye la anterior de esa misma pestaña, y un nuevo fallo de borrador sustituye su copia anterior al persistirse. Las pruebas verifican respuesta 503, conflicto 409, reintento parcial y una generación coincidente creada después de iniciar el POST. No se cambia el contrato del servidor ni se sustituyen automáticamente los datos remotos. Si la escritura de almacenamiento local no puede completarse (por ejemplo, cuota de navegador), no se garantiza recuperar una edición no persistida; las copias ya conservadas no se eliminan por una lectura fallida.

**Validación del código integrado** (Node 24.24.0, copia aislada cloud, Chromium 143.0.7499.0, desde 26d9f13):
- Build y 289 consultas SQL correctos; Prettier en los archivos TS/MJS editados y `git diff --check` correctos.
- **328/328 unitarias/de integración**, sin fallos ni omisiones. 44/44 dirigidas OCR y lectores, incluidas cinco regresiones nuevas (subconjunto, no sumar).
- **16/16 E2E Chromium dirigidas**: seis de recuperación/revisión/idioma, diez de OCR real en los dos orígenes simulados, importación, carta enlazada, variantes de menú, editor/solicitud, apariencia y pagos. Nueva regresión de recuperación incorporada a CI.
- Se reprodujeron antes de corregir: pérdida de borrador en 409, pérdida de captura legacy, persistencia de día español en inglés, aviso OCR redundante y falta de indicación de administrador; también dos capturas pendientes distintas que antes se sobrescribían. Las regresiones redefinen el retiro por sincronización de copias independientes para exigir confirmación específica, en lugar de descartar las de otras pestañas o versiones previas al editar o recargar.
- Windows estaba desconectado; no se afirma haber instalado este cuarto conjunto en el ordenador ni haberlo probado en Edge. Fixtures sin datos reales y sin servicios de pago. No se han alterado bases reales, autenticación ni publicación de entornos. CI y revisión incremental de la versión final pendientes de la subida.

## Quinta ronda: revisión incremental de 255ef3f (#69)

La CI exacta de 255ef3f superó 328/328 unitarias/de integración, 289 SQL y 46/46 E2E Chromium en PR y push; CodeQL y dependencias correctas. Se sincronizó y compiló Windows y se superaron 9/9 E2E Edge dirigidas del mismo SHA. Los hilos de las rondas anteriores se cerraron tras contrastar sus regresiones.

CodeRabbit señaló dos avisos menores, sin nuevas incidencias importantes. Alberto autorizó corregir ambos y subir los cambios a develop y a la rama auxiliar #69:
- [Precisión documental](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089786739): se distingue el retiro por sincronización de una recuperación independiente de la sustitución deliberada de una copia anterior por una nueva edición o fallo en la misma pestaña. No se convierte la recuperación en historial de versiones.
- [Error de acceso en modo estricto](https://github.com/aribes29/Pide-Paga/pull/69#discussion_r5089786753): reproducido en Edge con borrador y dos capturas visibles; acceso a una captura falla después de mostrar el panel y el respaldo descargado omitía esa captura. Se propagan los errores de acceso a almacenamiento local al solicitar lectura estricta para descargar, utilizándose la copia completa ya mostrada. Los JSON malformados permanecen aislados y los errores de migración de escritura conservan la alternativa previa.

Validación en Windows, copia aislada de 255ef3f con estos cambios: build correcto, Prettier en los dos archivos de código/pruebas editados, 289 SQL, diff-check y **7/7 E2E Edge dirigidas** (nuevo fallo de lectura, conflicto de borrador, captura legacy/JSON corrupto, independencia de capturas entre pestañas, localización del día inválido en los seis idiomas, captura anterior y revisión). Sin fallos ni omisiones, 97,11 s. El nuevo caso se incluye automáticamente en la CI de recuperación. No es una batería completa de Edge. Sin modificar permisos, configuración, DB real ni activar proveedores; CI del nuevo commit pendiente tras el push, no se fusiona staging/main.
