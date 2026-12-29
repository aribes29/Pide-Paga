# Servicio en mesa y para llevar

## Configuración de la tienda

Desde **Ajustes → Pedidos y entrega** se muestran los estados reales de servicio en mesa y para llevar. «Configurar» abre los controles de modalidad de pedidos. El servicio en mesa utiliza el ajuste de pausa del QR que ya existía (`table_orders_enabled`) y requiere mesas activas; no se crean mesas ni QR automáticamente. La pausa mantiene la carta visible y no cambia pedidos anteriores.

Para llevar empieza desactivado. El titular selecciona uno de sus puntos de recogida activos como mostrador; si no existe, lo crea desde Puntos de entrega. Es el mismo identificador que usa el QR. Al seleccionar un mostrador se reserva ese punto a la modalidad Para llevar, incluso si se pausa o desactiva; los restantes puntos concertados, sus QR y el reparto mantienen su identidad. El checkout directo solo muestra los puntos concertados ordinarios si su ajuste está activado; se conserva el comportamiento anterior de los QR ordinarios.

El cliente elige «Para llevar» desde la carta sin escanear un QR o utiliza el QR del mostrador. Ambas vías registran el identificador real del punto, su nombre y código en el pedido de recogida. No se crean puntos ficticios ni nuevos métodos de pago. Si se reemplaza/archiva el punto o se desactiva la modalidad, el pedido nuevo queda bloqueado; un pedido ya registrado conserva sus datos y puede recuperarse.

## Seguridad y pruebas

La migración 0065 es aditiva. La escritura de configuración comprueba titular, tienda activa y pertenencia/tipo/actividad del punto en SQL. La confirmación contrasta la opción esperada del formulario con el mostrador vigente y vuelve a comprobar la identidad, estado, permisos de modalidad, stock, sesión y configuración de pago en el INSERT atómico. La selección de un mostrador distinto durante un carrito no queda aceptada por una selección antigua. Los QR ordinarios conservan el comportamiento histórico; la excepción no sirve para saltarse la pausa de un mostrador reservado. El formulario no contiene ningún dato de pago ni servicio externo adicional.
