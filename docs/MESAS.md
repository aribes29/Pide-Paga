# Gestión de mesas (Develop Cloud)

Disponible a los titulares de comercios de hostelería por categoría declarada o con un punto de entrega de tipo mesa activo. Mesas permite añadir figuras, situarlas con ratón, táctil o flechas, indicar capacidad, enlazarlas a un QR existente y guardar el plano. El aspecto y la posición son datos privados de gestión, no una nueva fuente de identidad de pedido.

Una figura vinculada muestra el **código real del punto de entrega** (por ejemplo MESA7). El número independiente es solo una referencia del plano cuando aún no hay QR. El enlace «Crear un punto de entrega / QR» lleva al flujo de QR existente, que emite un identificador propio y único. Al escanear el QR se usa la ruta existente con ese identificador, y la comanda conserva el mismo código de mesa en su snapshot. Quitar la figura no borra el QR ni altera pedidos. Un QR archivado se marca como no disponible para que el titular lo desvincule o escoja otro activo.

El plano se guarda solo de forma explícita. Migración aditiva 0060 sin datos nuevos preexistentes; una fila privada por tienda y revisión compare-and-swap. Cada asociación se valida en una única escritura con autorización de titular, tienda activa y QR activo de tipo mesa de esa misma tienda, sin duplicados. Límite 100 figuras, capacidad 1–100 y coordenadas normalizadas al contenedor. No existen cambios de reglas de pedidos, pagos, stock ni seguridad de QR.

## Pausa temporal de pedidos mediante QR de mesa

En Ajustes → Modalidad de pedidos, el titular puede pausar o reanudar los pedidos por QR de mesa, independientemente de Solo carta digital, Carta y pedidos y Pedidos parciales. La pausa conserva la carta, precios y detalles, pero no presenta controles de pedido; los códigos QR impresos no cambian. Las otras vías de pedido mantienen sus propias reglas, y los pedidos previos permanecen accesibles y gestionables. El estado se comprueba al abrir la carta, en cada acción de pedido y en la escritura atómica de la comanda; una pestaña abierta se actualiza al detectar el cambio. Migración aditiva 0063: valor predeterminado activo, sin cambios de comportamiento de las tiendas existentes.
