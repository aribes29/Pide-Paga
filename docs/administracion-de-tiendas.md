# Acceso y borrado de tiendas desde Administración

**Actualización:** el borrado definitivo descrito a continuación se sustituyó por la [papelera reversible](papelera-de-tiendas.md). Este documento queda como registro histórico de la implementación anterior.

Pide-Paga es el panel de administración de la plataforma, no un comercio que se pueda eliminar. El identificador reservado `pide-paga` se protege en la interfaz, el servidor y la base de datos de la operación. El permiso de administrador se comprueba en cada solicitud y no se asigna ni transfiere la propiedad de una tienda al entrar.

## Uso

- En **Mis tiendas → Pide-Paga · Administración**, cada comercio tiene el enlace **Entrar**. Si el administrador ya tiene permisos en esa tienda, se conservan; si no, accede a una vista de consulta con inventario y resumen, sin poder editar precios, pedidos ni ajustes.
- **Borrar tienda** abre una pantalla de confirmación. Hay que escribir el nombre exacto de la tienda antes de confirmar. Abrir la pantalla no elimina nada.
- El borrado es definitivo. En la misma transacción se eliminan el catálogo, extras, pedidos, carritos, puntos de entrega, configuración, permisos y borradores ya publicados de esa tienda. Las cuentas y las demás tiendas no se modifican. Para NOCTIVA también se retiran los registros de su equipo, sin borrar cuentas compartidas.
- La escritura requiere una sesión de administrador vigente y una solicitud del mismo origen. Una revocación del permiso se respeta incluso si la pantalla de confirmación ya estaba abierta.

## Verificación local

Crear una tienda ficticia y, desde una cuenta distinta con el rol de administrador de plataforma, comprobar que se puede entrar. Intentar primero con un nombre incorrecto y después con el exacto; verificar que el comercio desaparece y que otro comercio permanece accesible. No usar tiendas reales para probar. La función no borra ninguna tienda hasta que se confirma manualmente.
