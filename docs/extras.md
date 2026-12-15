# Extras por tienda

En modo tienda, **Extras → + Nuevo extra** permite guardar nombre, nombre corto, precio unitario, estado y foto opcional. Editar o desactivar un extra lo actualiza en todos los productos de esa tienda, también en productos nuevos. La foto original no se recorta: la miniatura circular es una presentación CSS. Formatos permitidos: JPEG, PNG y WebP (hasta 1,5 MB).

En modo cliente, los extras se seleccionan desde el desplegable **Extras** del detalle del producto. Cada extra se aplica por unidad y se suma en el subtotal. El servidor comprueba disponibilidad y precio cruzando tienda y producto; retirar un extra deja las líneas que lo usan no disponibles hasta que el cliente corrija el carrito. El pedido conserva el nombre y precio de cada extra en el momento de crearse. Los modificadores históricos por producto se mantienen.

## Datos del piloto de NOCTIVA

La migración 0025 añade, sin sobrescribir, Lino, Chía, Calabaza y Miel. En el piloto de staging cuestan 0 €. Revisar precios (o excluir/desactivar esta carga de prueba) antes de promover a producción. Las imágenes son ilustrativas.

Todas las fotos se dedican al dominio público con [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); se adaptaron a miniaturas WebP.

- Lino: [Flax seeds (1)](https://commons.wikimedia.org/wiki/File:Flax_seeds_(1).jpg), Fumikas Sagisavas.
- Chía: [WHITE CHIA SEEDS](https://commons.wikimedia.org/wiki/File:WHITE_CHIA_SEEDS.jpg), Ranjithkumar Murugesan.
- Calabaza: [Pumpkin seeds in a glass container](https://commons.wikimedia.org/wiki/File:Pumpkin_seeds_in_a_glass_container.jpg), KaoneChombo.
- Miel: [Honey dipper](https://commons.wikimedia.org/wiki/File:Honey_dipper.jpg), Matankic.
