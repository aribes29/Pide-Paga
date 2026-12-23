# Estrategia de pruebas de Pide-Paga

Pide-Paga combina lógica de negocio, permisos por tienda, persistencia en SQLite/D1 y recorridos en navegador. La estrategia elige el nivel más sencillo que detecte cada fallo. La pirámide es una orientación, no una cuota: se priorizan el riesgo cubierto, la rapidez y la estabilidad sobre la proporción de casos.

| Tipo | Qué comprueba | Ejemplos del proyecto |
| --- | --- | --- |
| Unitarias | Reglas y componentes aislados, sin levantar el servidor ni usar la base de datos. Se simulan las dependencias externas cuando corresponde. | Validar precio y stock, calcular el envío, interpretar horarios y excepciones. |
| Integración | Cómo colaboran rutas, sesiones, permisos y persistencia. Se usa SQLite en memoria con migraciones y datos de prueba. Google y otros servicios se simulan cuando corresponde. | Confirmar un pedido y descontar stock una sola vez; impedir que dos clientes compren la última unidad; aislar datos y acciones entre tiendas; revocar sesiones. |
| E2E | Flujos completos desde la perspectiva del usuario, con Playwright en Chromium contra una aplicación de prueba. | Catálogo y gestión, directorio de tiendas, papelera de administración y recuperación, expulsión de una sesión y un pedido a domicilio. |

Las regresiones se añaden al nivel más bajo que pueda reproducir el fallo. Se reserva Playwright para recorridos completos o comportamientos que dependen del navegador; no se repite allí cada variante ya cubierta por unitarias o integración.

## Ejecución y comprobaciones

- Con Node 24, desde Git Bash o Bash: `npm ci`, `npm run check:sql`, `npm run build` y `npm test`. `npm test` reúne las unitarias y las de integración; el total del comando no las separa.
- `.github/workflows/ci.yml` ejecuta la comprobación SQL, la compilación, `npm test` y los bloques de navegador al hacer push a `develop` y en PR hacia `develop`, `staging` o `main`. Tras compilar, `npm run test:e2e` cubre catálogo y gestión; CI ejecuta además administración, revocación y reparto como pasos separados. Para repetirlo en local, seguir los mismos pasos del workflow e instalar Chromium para Playwright.
- Las comprobaciones estáticas (TypeScript, política SQL, CodeQL y controles de dependencias, cuando se ejecutan) se documentan aparte: no se suman al número de pruebas funcionales. Una consulta SQL revisada no equivale a una prueba adicional.
- Las E2E de CI no abren el Site publicado ni validan Google OAuth, Maps o la infraestructura real. Antes de promover una versión, comprobar en staging los recorridos afectados y las integraciones reales que correspondan, con datos de prueba; si no se ha hecho, indicarlo como pendiente. Las pruebas optativas, como `npm run test:e2e:onboarding`, solo se incluyen en el resultado de una entrega si se han ejecutado y hay evidencia.

## Evidencia para la memoria del TFM

Durante el desarrollo no se mantiene un recuento fijo por PR. GitHub Actions conserva los resultados de cada ejecución. Al congelar la versión que se entregará:

1. Identificar la etiqueta si existe y el SHA de la revisión entregada. Guardar el enlace directo a la ejecución de GitHub Actions que corresponda a esa revisión, no a otra PR.
2. Separar las unitarias de las de integración según lo que comprueba cada caso y verificar que su suma cuadra con el resumen de `npm test`. Obtener las E2E de los resúmenes de Playwright de todos los bloques aplicables, sin contar intentos repetidos ni duplicar casos.
3. En la memoria, incluir una tabla con tipo, casos ejecutados, aprobados, fallidos y omitidos (si los hay), un ejemplo de riesgo cubierto por nivel y la evidencia. Anotar qué entorno y navegador se usaron, y separar las comprobaciones manuales de staging.

### Notas específicas de NOCTIVA

#### Acceso privado a NOCTIVA
- Se comprueba el cambio Cliente/Tienda; se conserva el flujo de cliente.
- Las pruebas de integración usan SQLite y un intercambio OIDC simulado: sin credenciales, cuenta ajena, invitación, sesión, reutilización de callback, expiración, acceso a recursos y cierre. No sustituyen la prueba con Google real.
- La portada es una adaptación de los dos WebP originales del usuario. Mantiene posición 75% al centro, fundido y botón día/noche. No modifica el HTML original ni publica datos comerciales de ejemplo.
- En Google Cloud: cliente OAuth de tipo aplicación web, URI exacta https://pide-paga.example/auth/google/callback. En Sites: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y NOCTIVA_OWNER_EMAIL como valores de servidor, nunca en el repositorio. Activar solo después de comprobar el flujo con Google real y la cuenta autorizada.

#### Registros y latencia
- Pruebas unitarias: rutas normalizadas, latencia y código HTTP, omisión de consultas/cabeceras y de mensajes de excepciones.
- Pruebas de integración: arranque y cierre de sesión de prueba, casos de Google simulado y acceso a tiendas con SQLite. Comprobación publicada: apertura de la portada y confirmación de los eventos en Sites.
- En los registros privados de Sites, buscar `pide-paga.request`: método, ruta normalizada, HTTP, resultado y milisegundos del servidor. Los registros de Cloudflare incluyen identificador de solicitud, tiempo total de ejecución (wall time) y CPU; usar esos campos para correlacionar el aviso de OAuth y para medir la ejecución total. El reloj dentro del Worker avanza al hacer E/S, por lo que rutas sin E/S pueden indicar 0 ms; no es una medida de carga en el navegador.
- No se añaden cookies, analítica en el navegador ni destinos externos. La aplicación no copia consultas, correos, credenciales, cookies, tokens ni cuerpos a sus registros. La infraestructura mantiene sus propios metadatos de solicitud. No exportar registros brutos.
- Se usa la ventana nativa de Sites (consulta de hasta 7 días; no se añade una copia en la base de datos). Con tráfico suficiente, revisar p95 por ruta y errores 5xx sin mezclar el 4xx esperado con fallos internos.
