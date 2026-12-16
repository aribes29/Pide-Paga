# Experiencia de compra de NOCTIVA

La marca conserva la noche ciruela y su portada original. La carta usa tarjetas crema en ambos modos, con la misma superficie que la ficha. Las etiquetas centradas sobresalen por encima de la foto y usan colores más intensos para distinguir los cultivos. El acento salvia señala la compra; los colores de las etiquetas distinguen los cultivos aunque compartan el mismo tarro. Las fichas desconocidas mantienen su descripción real; no se deducen cepas, precio, peso, fecha o lote para otros productos.

- La carta y la ficha leen precio, peso, disponibilidad e imagen del catálogo. La cifra «Quedan…» es la disponibilidad para la venta, no una reserva. La ficha y el carrito recalculan los importes de los extras; el servidor valida disponibilidad y total al pedir.
- El carrito permite ajustar una variante o recuperar una línea quitada. Un ajuste comprueba la cantidad anterior y las existencias de todas las variantes juntas. Recuperar no duplica una línea que ya volvió a añadirse. Nada se cobra ni se descuenta stock hasta que el servidor registra el pedido de prueba; no hay pasarela de pago.
- Si la tienda ofrece puntos de recogida o entrega a domicilio, hay que elegir una opción. Una mesa identificada por QR ya cuenta como el punto. El horario que muestra el carrito pertenece a la tienda, no a cada comercio colaborador, del cual no se guarda horario.
- En la gestión se prioriza densidad en escritorio y controles táctiles en móvil. El horario conserva las mismas reglas y formato de datos; copiar el lunes reemplaza martes a viernes, no el fin de semana.
- No hay migraciones ni cambios a productos, pedidos, fotos ni configuraciones en los datos existentes. El despliegue de pruebas va solo a staging, con bases, accesos y demo privada separados.

Validación: `npm run build`, `npm test` y `npm run test:e2e`. Las pruebas de navegador usan datos ficticios y comprueban geometría, edición, carrito, entrega y navegación en distintos tamaños.

## Ficha de compra
En móvil se apilan la foto a sangre, datos y compra; en escritorio la compra queda a la derecha, con la misma superficie crema. Los extras usan las fotos del catálogo y casillas accesibles, con dos columnas en móvil. El resumen calcula el precio por línea en céntimos según la cantidad y los extras. El navegador no reserva existencias: el servidor vuelve a validar el inventario al añadir al carrito y al confirmar el pedido. La confirmación en el botón solo aparece tras una respuesta exitosa; sin JavaScript sigue funcionando el formulario normal. Los datos de conservación y elaboración se muestran solo en las variedades Yocool identificadas, sin inventar fechas de lote.

## Carrito
NOCTIVA mantiene el diálogo del carrito: en móvil los artículos y la entrega se apilan, mientras que en escritorio el resumen queda a la derecha. Foto, peso y extras salen del catálogo de la tienda; el precio por línea y sus extras provienen del mismo cálculo del servidor que valida el pedido. Las tarjetas de entrega son opciones nativas y solo muestran puntos registrados o reparto habilitado. Al cambiar una cantidad se conserva la opción y la dirección mientras sigan disponibles. El modo de prueba no cobra, ni presupone que una dirección está dentro del radio.

En móvil, la cabecera de cliente es más baja y la salida se muestra como un icono con etiqueta accesible. Las tarjetas conservan foco de teclado sin subrayado, los botones de cantidad son círculos de 44 px y la acción ocupa todo el ancho de compra. El carrito usa el nombre corto configurado para cada extra y solo muestra el precio unitario cuando la línea contiene más de una unidad.

## Disponibilidad mientras la carta está abierta
La carta consulta cada 12 segundos los productos de la página y, en la ficha, los extras del producto. No consulta pestañas ocultas y comprueba al volver, si hace falta. La petición no renueva la sesión ni trae precios. Un agotado se puede seguir viendo, pero no se puede añadir; un extra agotado se atenúa, se desmarca y deja de contar para el importe. Una retirada desaparece de la carta o deshabilita la compra en la ficha abierta. Se anuncia el cambio una sola vez en verde, sin sustituir el DOM de la compra ni tocar el carrito guardado. Los controles del servidor en el momento de comprar siguen siendo los definitivos.
