# Papelera de tiendas

Desde **Mis tiendas → Pide-Paga · Administración → Tiendas** se selecciona una tienda y se pulsa **Borrar tienda**. La confirmación pide escribir el nombre exacto; la operación es reversible.

- En la papelera, la tienda no aparece en los listados, sus rutas de cliente y comercio quedan cerradas y no recibe pedidos. Los QR permanecen guardados, pero no se pueden usar hasta la recuperación.
- **Papelera de tiendas → Recuperar** vuelve a habilitar el mismo comercio con sus productos, fotos, extras, pedidos, datos de entrega, QR, ajustes y permisos. La dirección original queda reservada; no se puede crear otra tienda con esa misma dirección mientras esté archivada.
- Solo el administrador de la plataforma puede enviar una tienda a la papelera o recuperarla. Pide-Paga · Administración está protegida tanto en el servidor como en la base de datos. No hay un borrado definitivo en esta pantalla.
- Las dos acciones quedan registradas en Auditoría. El marcador de la papelera se actualiza en la misma transacción; no se copian ni borran las filas de la tienda. Si se intenta confirmar un pedido que estaba en curso cuando se archivó la tienda, el servidor vuelve a comprobar que sigue activa antes de crearlo.

La migración `0042_platform_store_trash.sql` es aditiva. Las tiendas y los pedidos previos no se modifican. Los controles de pruebas usan tiendas ficticias.
