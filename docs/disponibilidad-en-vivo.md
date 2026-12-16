# Disponibilidad en vivo en Pide-Paga

La carta y la ficha consultan `GET /comprar/:tienda/disponibilidad` con los identificadores visibles y, tras la primera respuesta, la última versión aplicada. La ruta comparte las reglas de acceso del modo cliente y no envía precios ni existencias internas. El servidor responde con cambios, una instantánea completa si hace falta recuperar el estado, o `304` si la versión sigue vigente.

El cliente aplica las respuestas de forma incremental, sin navegación. Una versión ya procesada no se aplica otra vez. Si una respuesta incluye varios cambios de la misma entidad, se aplica su último estado. Los avisos verdes agrupan cambios, se anuncian sin mover el foco y tienen cierre manual o automático (4,5 s). Se conserva la selección que siga siendo válida. Los valores que ya se estaban mostrando de la carta o la ficha se mantienen aunque cambien los precios del catálogo.

El respaldo consulta cada 9–15 segundos (base 12 s y dispersión ±3 s). Ante fallos espera 24, 48 y finalmente 60 segundos. No consulta en segundo plano ni sin conexión y vuelve a comprobar al recuperar visibilidad o conexión. Un fallo del canal no deshabilita la compra. Añadir y confirmar son operaciones separadas y siguen usando la disponibilidad y las reglas de precio del servidor.

## Por qué no se activa SSE en este despliegue

[Cloudflare Workers admite respuestas SSE](https://developers.cloudflare.com/agents/runtime/routing/http-sse/). Esto no confirma que el dominio privado de [ChatGPT Sites](https://help.openai.com/es-419/articles/20001339-crear-y-usar-chatgpt-sites) deje los eventos salir inmediatamente ni mantenga la conexión abierta. Sus capacidades ofrecidas para este alojamiento son D1 y R2, sin un canal de difusión entre instancias. Un mapa de conexiones en memoria del Worker no es fiable entre peticiones; abrir un flujo por cliente y consultar la BD desde cada flujo tampoco es difusión real. No se ha demostrado que el proxy lo bloquee: se mantiene sin verificar porque no se publicó una prueba hospedada. Esta versión no usa SSE ni WebSockets.

Antes de habilitar SSE, probar un flujo autenticado de 2–5 minutos en un entorno de prueba autorizado: recibir el primer evento mientras la respuesta siga abierta, recibir latidos cada ~25 s, provocar una transición desde otra petición y verificar que se entrega a dos clientes independientes. Cerrar y reconectar, comprobando que se recupera el estado. Si pasa la prueba de transporte, utilizar un difusor compartido (por ejemplo un Worker propio con Durable Object por tienda o un servicio gestionado con SSE) y emitir solo después de confirmar la escritura. Reutilizar la versión de D1 para resincronizar con `Last-Event-ID` o una instantánea y conservar el polling como respaldo automático. Validar permisos de la tienda al conectar y acotar la vida de las conexiones a la sesión. No añadir precios al flujo.

## Comprobarlo en staging cuando se autorice publicar

1. Abrir la gestión de NOCTIVA en una ventana y la carta o ficha en otra sesión cliente; usar datos de prueba. Seleccionar un extra y añadir un producto al carrito.
2. Agotar y reponer producto y extra. En la ventana cliente, sin recargar, comprobar la tarjeta, el límite de cantidad, el extra desmarcado, el subtotal y un solo aviso verde. Cambiar solo el precio y comprobar que la vista abierta no cambia.
3. Retirar el extra y el producto. Verificar que se retiran del carrito y que la ficha no permite comprar. Restaurar los datos de prueba.
4. Ocultar la pestaña o simular que no hay red y volver. Debe ponerse al día sin mostrar errores técnicos ni repetir avisos. Con polling, mantener ambas ventanas visibles permite observar el intervalo normal de 9–15 s; volver a la pestaña cliente comprueba de inmediato.

## Límites deliberados

- D1 guarda hasta 128 eventos por tienda en la misma transacción que cambia la disponibilidad; un cursor anterior al historial vuelve a la instantánea. Los eventos de stock llevan unidades a la venta, no inventario total. No se genera evento por un cambio de precio.
- `POST /comprar/:tienda/carrito/reconciliar` revisa solo el carrito de la sesión actual. El servidor retira productos ya no publicados y elimina de las variantes los extras retirados. La actualización pasiva conserva el precio ya mostrado de lo que queda; el servidor lo revalida al confirmar. Ni la lectura de disponibilidad ni esta reconciliación alargan una sesión inactiva.
- Si se publica una ficha totalmente nueva, no se inventa una tarjeta ni un precio desde un evento de disponibilidad. Aparece al volver a cargar la carta. Una tarjeta que ya estaba en pantalla sí se puede reactivar con el estado disponible.
