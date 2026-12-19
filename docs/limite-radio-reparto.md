# Radio máximo de reparto de la plataforma

En **Administración de Pide-Paga → Tiendas** se puede guardar el radio máximo general entre 1 y 500 km enteros. El valor inicial es 500 km. Solo la administración puede guardarlo; cada cambio queda auditado.

Es un límite de configuración de reparto, no el radio de búsqueda del directorio. No se modifican los radios existentes, la cobertura de ofertas ya configuradas ni los pedidos. Si hay una tienda (incluso en la papelera) con un radio guardado superior al propuesto, primero hay que ajustar ese radio. Así no se cambia la cobertura silenciosamente y se puede recuperar una tienda sin infringir el límite.

Ajustes aplica el tope al control y al guardar en el servidor. Las dos escrituras (tope y radio de tienda) comprueban la regla dentro de su propia sentencia en D1. Una tienda importada empieza a un máximo de 3 km sin activar el reparto, o menos si el límite general es menor.

La migración 0045 adapta el directorio y amplía el techo técnico de la tabla de tiendas a 500 km; la 0046 crea únicamente la tabla de configuración global y no modifica las filas de tiendas ni de pedidos.
