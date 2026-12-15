# Extras por tienda

En modo tienda, **Extras → + Nuevo extra** permite guardar nombre, nombre corto, precio unitario, estado y foto opcional. Editar o desactivar un extra lo actualiza en todos los productos de esa tienda, también en productos nuevos. Al seleccionar la foto, el navegador recorta el centro en cuadrado y guarda una imagen de hasta 320 × 320 px en WebP o JPEG, sin enviar el archivo original. La miniatura se presenta en círculo. Se aceptan JPEG, PNG y WebP; el servidor mantiene su límite de 1,5 MB para el recorte enviado.

En modo cliente, los extras se seleccionan desde la tira **Extras**, visible por defecto en el detalle del producto. La cantidad, la tira horizontal y el botón «Añadir» comparten fila. Cada extra se aplica por unidad y se suma en el subtotal. El servidor comprueba disponibilidad y precio cruzando tienda y producto; retirar un extra deja las líneas que lo usan no disponibles hasta que el cliente corrija el carrito. El pedido conserva el nombre y precio de cada extra en el momento de crearse. Los modificadores históricos por producto se mantienen.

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

La migración 0027 distingue el lino dorado de la chía moteada y usa una miel más luminosa. Mantiene calabaza y todas las fotos personalizadas. Los recortes WebP provienen de:

- Lino dorado: [Golden Flaxseed, Commodity Image Library, p. 46](https://www.ams.usda.gov/sites/default/files/media/FGISVirtualReferenceImages.pdf#page=345), USDA/Federal Grain Inspection Service, obra federal estadounidense, enero de 2015.
- Chía moteada: [Salvia hispanica seeds](https://commons.wikimedia.org/wiki/File:Salvia_hispanica_seeds.jpg), MaRoKa, CC0 1.0.
- Miel: [Honey Drizzle from Wooden Dipper on Yellow Background](https://www.pexels.com/photo/honey-drizzle-from-wooden-dipper-on-yellow-background-28714404/), Liv Rae, [licencia Pexels](https://www.pexels.com/license/). Esta licencia, no la del código, se aplica a la fotografía.

Al sustituir una foto, cambia su versión en los enlaces de la lista, del editor y del cliente. El navegador pide la miniatura nueva sin recargar la página; los cambios de nombre o precio no alteran la versión de la foto. En escritorio el formulario muestra nombre, nombre corto y precio unitario en una fila.

**Agotado** oculta temporalmente el extra en el modo cliente sin cambiar la activación general. Se puede desmarcar al reponerlo. La papelera de la lista pide confirmar y elimina el extra directamente, sin enviarlo a una papelera recuperable. Ninguna de estas acciones modifica pedidos ya realizados.
