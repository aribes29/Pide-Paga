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
