# Política de sesiones de Pide-Paga

El panel Pide-Paga → **Sesiones** permite a un administrador modificar tres perfiles de acceso independientes.

| Perfil | Inactividad inicial | Máximo total inicial | Consulta inicial |
|---|---:|---:|---:|
| Cliente normal | 120 min | 1440 min | 600 s |
| Cliente «Recordarme» | 11520 min (8 días) | 43200 min (30 días) | 600 s |
| Tienda (empleado o administrador) | 30 min | 480 min | 5 s |

Los máximos y la duración por inactividad se fijan en cada nuevo inicio de sesión; el máximo absoluto no se renueva. Las sesiones preexistentes conservan sus plazos y comportamiento anterior. Las nuevas sesiones de tienda amplían su plazo por inactividad al navegar por páginas autorizadas o completar acciones de escritura del mismo origen, sin superar el máximo absoluto. Las consultas pasivas, archivos y peticiones fallidas no renuevan este plazo. La duración de la cookie persistente de cliente recordado queda limitada al máximo absoluto del inicio de sesión.

El intervalo de consulta de cada perfil se comunica en la respuesta de `/sesion/estado`, sin renovar la sesión. Cliente comprueba al entrar y cada 10 minutos inicialmente, no sondea mientras la pestaña está oculta y comprueba inmediatamente al volver al foco. Los pedidos y demás peticiones protegidas siempre validan la sesión en el servidor, sin esperar al próximo sondeo. Tienda mantiene el sondeo rápido; si el entorno ya tiene `PLATFORM_SESSION_SSE=1`, utiliza adicionalmente SSE con comprobaciones cada 3 s y el intervalo configurado para la alternativa de sondeo. El canal SSE no se habilita en cliente.

Todos los cambios de configuración requieren una sesión administrativa válida y una petición del mismo origen; la escritura vuelve a comprobar los permisos y queda auditada dentro de la transacción. Se exigen enteros positivos, la inactividad no puede superar el máximo total, y los límites máximos son 1440 min para tienda, 10080 min para cliente normal y 43200 min para cliente recordado. El intervalo se admite entre 5 y 60 s para tienda, y entre 60 y 1800 s para cliente.

La migración aditiva `0069_platform_session_policies.sql` requiere aplicarse antes de iniciar la versión. No cambia datos ni plazos registrados en las sesiones existentes. Los nuevos registros almacenan su duración por inactividad; la configuración de una fila ausente usa los valores iniciales. La política afecta al flujo Google real y al adaptador privado de pruebas de Sites. No modifica los endpoints históricos de demostración aislados `/api/login`, `/api/session`, etc.
