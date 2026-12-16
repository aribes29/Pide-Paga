# Experiencia de compra de NOCTIVA

La marca conserva la noche ciruela y su portada original. La crema de las fichas separa visualmente el alimento del entorno de gestión. El acento salvia señala la compra; los colores de las etiquetas distinguen los cultivos aunque compartan el mismo tarro. Las fichas desconocidas mantienen su descripción real; no se deducen cepas, precio, peso, fecha o lote para otros productos.

- La carta y la ficha leen precio, peso, disponibilidad e imagen del catálogo. La cifra «Quedan…» es la disponibilidad para la venta, no una reserva. La ficha y el carrito recalculan los importes de los extras; el servidor valida disponibilidad y total al pedir.
- El carrito permite ajustar una variante o recuperar una línea quitada. Un ajuste comprueba la cantidad anterior y las existencias de todas las variantes juntas. Recuperar no duplica una línea que ya volvió a añadirse. Nada se cobra ni se descuenta stock hasta que el servidor registra el pedido de prueba; no hay pasarela de pago.
- Si la tienda ofrece puntos de recogida o entrega a domicilio, hay que elegir una opción. Una mesa identificada por QR ya cuenta como el punto. El horario que muestra el carrito pertenece a la tienda, no a cada comercio colaborador, del cual no se guarda horario.
- En la gestión se prioriza densidad en escritorio y controles táctiles en móvil. El horario conserva las mismas reglas y formato de datos; copiar el lunes reemplaza martes a viernes, no el fin de semana.
- No hay migraciones ni cambios a productos, pedidos, fotos ni configuraciones en los datos existentes. El despliegue de pruebas va solo a staging, con bases, accesos y demo privada separados.

Validación: `npm run build`, `npm test` y `npm run test:e2e`. Las pruebas de navegador usan datos ficticios y comprueban geometría, edición, carrito, entrega y navegación en distintos tamaños.
