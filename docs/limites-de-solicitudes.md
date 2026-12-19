# Límites de acciones costosas

Se aplican en el servidor, antes de consultar Google Maps, ejecutar OCR o crear un pedido. Los contadores son atómicos y compartidos por todas las instancias del Worker. Se usa una huella de la cuenta verificada (común a todas sus sesiones y tiendas). No se usa ni se registra la IP.

| Acción | Ráfaga inicial | Se libera 1 intento cada |
| --- | ---: | ---: |
| Iniciar sesión con Google | 8 | 37,5 s |
| Intentar confirmar pedido | 8 | 7,5 s |
| Consultar cobertura mediante el geocodificador del servidor | 5 | 24 s |
| Analizar carta, incluido OCR | 4 | 75 s |
| Publicar comercio desde el borrador | 5 | 60 s |

Antes de identificarse no existe una cuenta que pueda usarse como clave: el inicio de sesión se limita por una cookie técnica opaca del navegador, con validez de un día. Es útil contra ráfagas normales, pero no identifica a una persona ni sustituye a la protección del proveedor frente a tráfico anónimo. El retorno OAuth sigue exigiendo una sesión de inicio válida y de un solo uso.

Las respuestas de límite llevan HTTP **429** y `Retry-After`, contado en segundos. La interfaz avisa sin reenviar la operación ni vaciar el carrito o el borrador. Repetir un pedido que ya se confirmó devuelve el comprobante original y no consume cuota ni llama a Google. Si no puede comprobarse la cuota, se devuelve **503** sin iniciar la acción. Los 429 aparecen agrupados por ruta en **Administración → Seguridad**, sin datos personales. No se restringe la lectura de la carta ni los QR y no se cambia el mapa que usa Google directamente en el navegador.

Migración aditiva `0044_platform_rate_limits.sql`. Los contadores caducan y se limpian durante el uso normal de la plataforma. Los números son un punto de partida que se puede ajustar tras observar tráfico real.
