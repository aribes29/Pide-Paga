# Usuarios y accesos

El administrador puede buscar un correo exacto en **Administración → Seguridad → Usuarios y accesos**. Se consultan roles asignados, invitaciones pendientes, sesiones vigentes, fechas de autenticación y hasta 25 registros recientes de pantallas generalizadas. La búsqueda usa POST: no se incluye el correo buscado en la URL.

La identidad se vincula al correo verificado por Google. Se recuperan los correos de comercios que ya constaban como verificados. Los clientes anteriores sin correo registrado no se podrán identificar hasta su siguiente inicio de sesión. El historial de pantallas empieza con este cambio. No se guardan IP, contenido de pedidos ni parámetros de URL en esta vista. La actividad se agrupa en intervalos de cinco minutos por usuario y ruta; se depura a los 30 días.

**Revocar acceso y cerrar sesiones** pide confirmar el correo. Una única transacción invalida las sesiones de cliente y comercio, bloquea nuevos inicios de sesión por correo y los identificadores verificados que estén asociados en ese momento, y registra el cambio en Auditoría. El administrador de plataforma está protegido. Se conservan el historial, los pedidos y la asignación del encargado, sin permitir a la cuenta bloqueada usarlos. Si es necesario, el administrador puede asignar un nuevo encargado de la tienda.

La comprobación de sesión no depende de SSE. De forma predeterminada, una pestaña abierta comprueba cada 4,5–5,5 segundos si sigue autorizada, y vuelve a comprobar al recuperar conexión o visibilidad. No expulsa por un error de red. Las peticiones protegidas quedan bloqueadas desde la revocación del servidor.

Hay un canal persistente SSE opcional, activable mediante `PLATFORM_SESSION_SSE=1`. Usa comprobaciones de la sesión en D1 como señal compartida entre instancias; no es pub/sub. Al dejar de recibir el stream, el navegador vuelve a comprobaciones breves. Está desactivado por defecto: no se presupone que el proxy de Sites transmita y mantenga abierta una respuesta SSE. Antes de activarlo allí, verificar desde la URL publicada que entrega el primer evento, mantiene los latidos sin acumularlos y comunica la revocación a un segundo navegador.
