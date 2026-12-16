# Navegación sin recargar el documento

Pide-Paga sigue renderizando las pantallas en el servidor. Dentro de cada
tienda, `espacio-dinamico.js` intercepta los enlaces y formularios internos
admitidos. Usa las mismas rutas que el formulario normal y aplica en el DOM
solo la vista devuelta. La cabecera, el tema y la barra de tienda permanecen
montados mientras se cambia de opción. Cada vista vuelve a conectar sus
controles; se cancelan los temporizadores y peticiones antiguas de pedidos.

- **Productos:** las existencias y el precio actualizan solo el formulario de
  la tarjeta guardada. No se pisan los cambios sin guardar en otras tarjetas.
  El alta y la edición conservan la preparación de la foto en el navegador.
- **Puntos de entrega:** al guardar o borrar, se pide únicamente el fragmento
  del panel, sin cambiar de vista. La vista de impresión es independiente.
- **Cliente:** la carta, el detalle y el pedido conservan la cabecera. La
  confirmación actualiza la carta, los totales y el recibo de una sola vez. Las
  reglas de inventario y los identificadores de pedido siguen en el servidor.
- **Administración:** la lista, el formulario de alta y los permisos cambian
  dentro del panel. Entrar a otra tienda arranca su propio espacio de trabajo.

Sin JavaScript, los enlaces y formularios funcionan con navegación normal.
El acceso y cierre de sesión, el cambio de tienda y las descargas conservan
esa navegación. Una escritura que no se pudo confirmar no se reenvía sola:
se muestra un mensaje para comprobar el resultado. Una lectura que no
puede mostrarse dentro de la vista conserva el enlace normal.

Las pruebas de Playwright comprueban que la página conserva un marcador de
la cabecera al guardar stock y confirmar un pedido, y que la barra inferior
sigue disponible en Puntos de entrega.

## Papelera de puntos de entrega

El icono al final de cada fila desactiva el punto y su QR. Desde la sección
«Puntos de entrega borrados» de la papelera, recuperar devuelve el mismo punto
y el mismo QR. Si el código ya tiene otro punto activo, no se modifica ninguno.

La cruz abre una confirmación (con página alternativa sin JavaScript). Solo
el propietario puede confirmar el borrado definitivo y solo para puntos ya
archivados. Se elimina el punto, no los datos de entrega registrados en pedidos
anteriores. La migración 0019 conserva esos datos y desvincula su referencia al
punto eliminado.

Las pruebas de integración cubren el QR antes y después, los códigos repetidos,
los permisos y el historial de pedidos. Playwright cubre enviar a la papelera,
recuperar, cancelar la confirmación y confirmar el borrado.

## Papelera de pedidos

El titular puede archivar un pedido desde su fila y recuperarlo en la papelera
de su tienda. No es una cancelación: no modifica existencias, el histórico ni
el recibo del cliente. El contador visible solo incluye pedidos activos; el
aviso sonoro se basa en los pedidos registrados en total, por lo que recuperar
un pedido no genera otro aviso. La primera página solo recibe las filas si cambia el total histórico o la
revisión de archivo de su tienda, incluso si el contador visible no cambia.

La confirmación de borrado definitivo es común para productos, puntos y pedidos.
La cruz de un pedido solo aparece en la papelera y solo el titular puede
confirmar la eliminación. El pedido desaparece de la gestión y no se puede
recuperar, pero se conserva el recibo y la referencia para que un reintento no
duplique el pedido. No cambia el inventario ni se cancela el pedido.
Tras confirmar, la fila desaparece sin añadir un mensaje de éxito. Si se borra
un producto archivado, su ficha, foto y opciones se eliminan; los pedidos ya
realizados conservan sus líneas históricas. La pestaña Productos sigue accesible
desde la barra de opciones de la papelera.

## Avisos de respuesta

Un único componente presenta los mensajes de respuesta de tienda y cliente en
el lateral, sin mover el contenido. Los avisos laterales duran tres segundos, con texto y borde verdes para las confirmaciones
y rojos para los errores. Al retirar una línea del carrito se muestra «Producto
eliminado.» sin cerrar el carrito ni recargar la página. Los errores de otros formularios conservan los detalles que ayudan a corregirlos. Tras confirmar un pedido, el carrito se cierra, la carta se actualiza y la confirmación solo aparece en el lateral.
Se respeta la preferencia del dispositivo de reducir el movimiento. Sin
JavaScript se conserva la respuesta visible en la propia página.

Si falta la dirección para reparto, el error se anuncia una sola vez en el aviso lateral. El campo queda enfocado y marcado como inválido hasta que se corrija.

El historial guarda las vistas, no los avisos de una acción. Atrás desde la ficha vuelve a la carta de esa tienda sin abrir el carrito ni repetir la confirmación. Se conservan el punto de entrega, la categoría, la página y la pestaña correspondiente.
