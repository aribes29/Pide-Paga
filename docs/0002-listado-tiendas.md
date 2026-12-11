# Decisión 002: una sesión de cuenta, una lista de membresías
Google devuelve identidad con el flujo OIDC; no decide autorización. La sesión se guarda por identificador estable de Google y la lista consulta membresías vigentes. Se vuelve a comprobar la membresía al abrir cada tienda o sus recursos. La invitación inicial a NOCTIVA solo se reclama con el correo verificado configurado; no transfiere una membresía que ya pertenecía a otro identificador. No hay cuentas de prueba en producción y se conserva la visibilidad privada de Sites.

Verificado: compilación estricta, 12 pruebas, incluidas OAuth simulado, filtrado para dos comerciantes, baja de permisos y acceso directo por URL. Google en vivo exige registrar el cliente y guardar sus credenciales en el servidor. Callback HTTPS exacto: https://pide-paga.example/auth/google/callback. No se fuerza el selector de cuentas; Google puede pedir inicio de sesión o consentimiento.

## Comprobación en el sitio publicado
El retorno de Google llegaba al servidor, pero fallaba su solicitud saliente. El intercambio usa un POST explícito en formato de formulario y gestión manual de redirecciones compatible con Workers. No se sigue ninguna redirección: nunca se reenvían las credenciales de cliente. Los diagnósticos registran solo la fase del fallo, no códigos, secretos, tokens ni datos de cuenta.
