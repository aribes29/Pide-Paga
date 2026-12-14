# Acceso privado a NOCTIVA
- `npm ci && npm run build && npm test` (Node 24): seis comprobaciones.
- Se comprueba el cambio Cliente/Tienda; se conserva el flujo de cliente.
- Las pruebas de integración usan SQLite y un intercambio OIDC simulado: sin credenciales, cuenta ajena, invitación, sesión, reutilización de callback, expiración, acceso a recursos y cierre. No sustituyen la prueba con Google real.
- La portada es una adaptación de los dos WebP originales del usuario. Mantiene posición 75% al centro, fundido y botón día/noche. No modifica el HTML original ni publica datos comerciales de ejemplo.
- En Google Cloud: cliente OAuth de tipo aplicación web, URI exacta https://pide-paga.example/auth/google/callback. En Sites: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y NOCTIVA_OWNER_EMAIL como valores de servidor, nunca en el repositorio. Activar solo después de comprobar el flujo con Google real y la cuenta autorizada.

## Registros y latencia
- Pruebas unitarias: rutas normalizadas, latencia y código HTTP, omisión de consultas/cabeceras y de mensajes de excepciones.
- Pruebas de integración: arranque y cierre de sesión de prueba, casos de Google simulado y acceso a tiendas con SQLite. Comprobación publicada: apertura de la portada y confirmación de los eventos en Sites.
- En los registros privados de Sites, buscar `pide-paga.request`: método, ruta normalizada, HTTP, resultado y milisegundos del servidor. Los registros de Cloudflare incluyen identificador de solicitud, tiempo total de ejecución (wall time) y CPU; usar esos campos para correlacionar el aviso de OAuth y para medir la ejecución total. El reloj dentro del Worker avanza al hacer E/S, por lo que rutas sin E/S pueden indicar 0 ms; no es una medida de carga en el navegador.
- No se añaden cookies, analítica en el navegador ni destinos externos. La aplicación no copia consultas, correos, credenciales, cookies, tokens ni cuerpos a sus registros. La infraestructura mantiene sus propios metadatos de solicitud. No exportar registros brutos.
- Se usa la ventana nativa de Sites (consulta de hasta 7 días; no se añade una copia en la base de datos). Con tráfico suficiente, revisar p95 por ruta y errores 5xx sin mezclar el 4xx esperado con fallos internos.
