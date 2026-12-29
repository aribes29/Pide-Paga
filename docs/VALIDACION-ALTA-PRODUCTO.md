# Foco de validación en el alta manual de productos

En cualquier tienda, al intentar guardar un producto nuevo, Guardar permanece accesible. La aplicación comprueba todos los controles y bloquea el envío si hay un dato obligatorio vacío o erróneo. El primer campo inválido por orden del formulario recibe el foco y queda identificado por el mensaje. La validación no cambia el foco mientras se escribe en otro campo. Se mantienen los datos, incluso la foto elegida, en un envío mejorado rechazado; si el navegador realiza un envío HTML normal, vuelve a seleccionar la foto por las restricciones de los campos de archivo.

## Inventario campo a campo

| Campo          | Validación                                                                                       | Foco                                |
| -------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------- |
| Nombre         | Obligatorio, no solo espacios, máximo 120 caracteres                                             | Nombre                              |
| Nombre corto   | Opcional, máximo 24 caracteres, sin controles                                                    | Nombre corto                        |
| Color de fondo | HEX completo si se envía distintivo                                                              | Selector de color                   |
| Categoría      | Obligatoria, válida y pertenece a la tienda                                                      | Categoría                           |
| Descripción    | Obligatoria, no solo espacios, máximo 1000 caracteres                                            | Descripción                         |
| Ingredientes   | Opcionales, máximo 1000 caracteres                                                               | Ingredientes                        |
| Cantidad       | Opcional; positiva, hasta tres decimales; unidades enteras si corresponde                        | Cantidad                            |
| Unidad         | Válida si se indica cantidad                                                                     | Unidad                              |
| Precio         | Obligatorio, mayor que cero, formato decimal y máximo anterior del dominio                       | Precio                              |
| Inventario     | Entero no negativo, máximo 999 999; campo obligatorio en el formulario visual                    | En inventario                       |
| A la venta     | Entero no negativo y no superior al inventario; campo obligatorio en el formulario visual        | A la venta                          |
| Foto           | Opcional, JPEG/PNG/WebP real, no vacía, límite de subida; preparación local cuando supera 1,5 MB | Botón visible para seleccionar foto |

El formulario de las tiendas genéricas coloca la foto antes de cantidad/precio; NOCTIVA coloca la foto después de existencias. La API elige el primer error según esa distribución en el alta y mantiene la regla anterior del dominio para los consumidores de `validateProduct`. Los formularios antiguos que omiten existencias conservan el valor cero por compatibilidad de servidor; la interfaz sigue exigiendo los valores cuando presenta dichos campos. El alta no contiene un bloque de extras: se administran por separado.

## Alcance y seguridad

Los errores de autorización, origen, sesión, red o concurrencia sin campo identificable conservan el mensaje y no asignan foco a campos que no tienen culpa. La respuesta JSON incluye el nombre de campo, nunca los valores del formulario. No se toca el archivo de imagen ni se guarda ningún producto hasta superar las validaciones del servidor. La edición compartida conserva su política previa de deshabilitar Guardar cuando no hay cambios o hay errores, y puede identificar el campo de un rechazo de servidor.

## Pruebas

- `test/product-focus.test.mjs`: 25 rechazos 422 individuales (o con varios campos simultáneos) en cada plantilla, más 413 por foto, 403 de origen, conservación del borrador HTML y ausencia de escritura.
- `test/e2e/product-focus.test.mjs`: ambas plantillas en Edge, controles vacíos en secuencia, formato de precio/cantidad, unidad fraccionaria, stock y venta, fotografía inválida y orden foto/existencias diferente, edición de otro campo sin robo de foco, y recuperación del rechazo de fotografía enviado al servidor conservando los valores.
- Regresiones existentes de precio, definición, inventario, categorías, permisos, alta, edición, borrado y foto. Variantes no editables directamente en el navegador (por ejemplo, HEX inválido o unidad inexistente) se prueban mediante la ruta HTTP.
