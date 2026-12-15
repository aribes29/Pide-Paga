# Extras por tienda

En modo tienda, **Extras → + Nuevo extra** permite guardar nombre, nombre corto, precio unitario, estado y foto opcional. Editar o desactivar un extra lo actualiza en todos los productos de esa tienda, también en productos nuevos. Al seleccionar la foto, el navegador recorta el centro en cuadrado y guarda una imagen de hasta 320 × 320 px en WebP o JPEG, sin enviar el archivo original. La miniatura se presenta en círculo. Se aceptan JPEG, PNG y WebP; el servidor mantiene su límite de 1,5 MB para el recorte enviado.

En modo cliente, los extras se seleccionan desde el desplegable **Extras** del detalle del producto. Cada extra se aplica por unidad y se suma en el subtotal. El servidor comprueba disponibilidad y precio cruzando tienda y producto; retirar un extra deja las líneas que lo usan no disponibles hasta que el cliente corrija el carrito. El pedido conserva el nombre y precio de cada extra en el momento de crearse. Los modificadores históricos por producto se mantienen.

## Datos del piloto de NOCTIVA

La migración 0025 añade, sin sobrescribir, Lino, Chía, Calabaza y Miel. En el piloto de staging cuestan 0 €. Revisar precios (o excluir/desactivar esta carga de prueba) antes de promover a producción. Las imágenes son ilustrativas.

Todas las fotos se dedican al dominio público con [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); se adaptaron a miniaturas WebP.

- Lino: [Flax seeds (1)](https://commons.wikimedia.org/wiki/File:Flax_seeds_(1).jpg), Fumikas Sagisavas.
- Chía: [WHITE CHIA SEEDS](https://commons.wikimedia.org/wiki/File:WHITE_CHIA_SEEDS.jpg), Ranjithkumar Murugesan.
- Calabaza: [Pumpkin seeds in a glass container](https://commons.wikimedia.org/wiki/File:Pumpkin_seeds_in_a_glass_container.jpg), KaoneChombo.
- Miel: [Honey dipper](https://commons.wikimedia.org/wiki/File:Honey_dipper.jpg), Matankic.

La migración 0026 cambia las miniaturas del piloto a primeros planos. Solo reemplaza las fotos iniciales que no se han editado. Usa recortes más cerrados de las mismas fotos de lino y chía; los nuevos primeros planos de calabaza y miel también son CC0:

- Calabaza: [GREEN PUMPKIN SEEDS](https://commons.wikimedia.org/wiki/File:GREEN_PUMPKIN_SEEDS.jpg), Ranjithkumar Murugesan.
- Miel: [Honey dripper load](https://commons.wikimedia.org/wiki/File:Honey_dripper_load.jpg), Matankic.
