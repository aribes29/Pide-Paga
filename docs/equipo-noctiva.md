# Contacto y equipo de NOCTIVA

El contacto público se guarda en Ajustes junto al formulario habitual. El servidor valida teléfono, correo y WhatsApp. Solo se muestra lo rellenado; los correos del equipo nunca forman parte de la ficha pública. No hay envío automático de correo ni WhatsApp.

Las invitaciones se aceptan en Mis tiendas con la cuenta de Google invitada (caducan en siete días). No se abren contraseñas ni cuentas nuevas. Los cambios de equipo tienen su propia acción de guardado y registro de auditoría. Quitar a alguien revoca su acceso de NOCTIVA. La transferencia solo se completa al aceptar el empleado activo; conserva un solo encargado y requiere volver a iniciar sesión con las cuentas afectadas. No se toca el acceso de otras tiendas.

| Rol | Acceso actual |
| --- | --- |
| Encargado | Administración completa, incluidos Ajustes y Equipo. |
| Cocina | Consulta de pedidos, productos y extras, y cambio de inventario/unidades a la venta sin editar el precio. |
| Camarero | Consulta de pedidos, productos y puntos concertados. |
| Limpieza | Solo consulta de horario, sin pedidos ni precios. |
| Repartidor | Consulta de puntos concertados, sin información personal de clientes. |

No hay todavía asignación de repartidores, estados de preparación ni confirmación de cobros por personal. No se cambió la lógica de pedidos para simular esas funciones. Un futuro flujo de asignación debe mostrar únicamente la dirección y el contacto del pedido autorizado al repartidor concreto.

Para probar en una base y cuentas ficticias: en el navegador del encargado, entra en Ajustes > Contacto y gestión de personal, invita un correo y comprueba «Invitación pendiente». En un segundo perfil de navegador inicia sesión con ese correo, acepta en Mis tiendas y comprueba el rol y que Ajustes no está disponible. Alterna Cocina y Limpieza para verificar los permisos. Después prueba quitar, reinvitar y solicitar la transferencia: antes de que la segunda cuenta acepte, el primer encargado sigue siéndolo. Tras aceptar, inicia sesión de nuevo con ambas cuentas. No pruebes la transferencia con tus cuentas reales si no quieres cambiar el encargado.

Migración aditiva `0036_noctiva_team.sql`: prepara columnas de contacto, invitaciones, auditoría y revocaciones de sesión. Debe aplicarse antes de ejecutar el código nuevo, también en el entorno local.
