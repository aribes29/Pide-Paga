# Modalidades de pedidos

La modalidad pertenece al comercio. Las tiendas existentes conservan `full` por defecto. El campo `digital_orderable` pertenece al producto, no a las existencias ni al estado de publicación. Una tienda puede mostrar un producto con cero unidades cuando su catálogo lo marca visible.

- Solo carta digital (`catalog`): no ofrece carrito ni pedidos digitales; la carta y los detalles públicos muestran los datos confirmados sin reclamar «Agotado» por falta de existencias.
- Carta y pedidos (`full`): comportamiento anterior; todos los productos visibles utilizan las comprobaciones normales de stock.
- Pedidos parciales (`partial`): el comercio selecciona productos por separado o por categoría; los demás se muestran con «Pedir al camarero» y no se pueden añadir al pedido.

El titular accede a Ajustes → Modalidad de pedidos, o al enlace del mismo nombre en cada ficha de producto. Las modificaciones no cambian precios, stock ni visibilidad. El servidor comprueba permisos de propietario y origen HTTP en cada cambio. La vista `store_digital_products` se usa para autorizar atómicamente adiciones, incrementos y confirmaciones de pago/pedido; el carrito anterior queda no disponible y la reconciliación elimina las líneas retiradas de pedidos digitales. Los pedidos históricos quedan intactos.

La comprobación de disponibilidad también detecta cambios de modalidad y productos en la pantalla abierta: recarga la carta cuando termina una mutación pendiente, para mostrar sus controles correctos sin introducir estados ambiguos. Esta recarga excepcional se produce por cambios administrativos, no por una fluctuación del stock.

Pruebas: `node --test test/order-modes.test.mjs`, `CHROMIUM_EXECUTABLE=... node --test --test-force-exit test/e2e/order-modes.test.mjs`. La prueba cubre catálogo sin stock, modo parcial por categoría y por producto, transición a modalidad completa, petición directa de cesta bloqueada, pedidos anteriores al cambio, aislamiento y origen. Se usan cuentas ficticias y SQLite en memoria.
En modo parcial o de consulta, un producto nuevo manual queda inicialmente sin pedidos digitales; el propietario puede activarlo explícitamente desde el detalle o la modalidad. En modo completo se conserva el comportamiento anterior.
