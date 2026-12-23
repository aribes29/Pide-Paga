# Cookies, almacenamiento local y privacidad en Pide-Paga

**Revisión:** 23/12/2026. **Entorno revisado:** rama `develop` en localhost.
**Estado:** inventario técnico inicial y criterios para la revisión previa al piloto; no es una certificación de cumplimiento ni el texto definitivo de la política de privacidad publicada.

## 1. Criterio normativo (España)

El [artículo 22.2 de la Ley 34/2002 (LSSI)](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a22) distingue los dispositivos de almacenamiento o acceso sujetos al consentimiento de los utilizados exclusivamente para transmitir una comunicación o estrictamente necesarios para prestar el servicio expresamente solicitado por el usuario.

La [Guía sobre el uso de las cookies de la AEPD](https://www.aepd.es/guias/guia-cookies.pdf), apartados 2.1 y 4.1, aclara que, si **todas** las cookies cumplen exclusivamente finalidades exentas, no es obligatorio informar específicamente de su utilización ni solicitar consentimiento por ellas. No hace falta un banner de aceptación en ese supuesto. Las etiquetas «propia», «técnica» o «de sesión» no bastan por sí solas: importa la finalidad real y la duración necesaria.

La exención puede abarcar la autenticación de sesión, seguridad del usuario y preferencias de interfaz elegidas por este (idioma, contraste), siempre que no se reutilicen para perfilado, publicidad o fines distintos. La guía también abarca tecnologías de almacenamiento equivalentes, no solo cookies.

**El deber de transparencia del RGPD es independiente**: si se tratan datos personales, debe facilitarse información sobre ese tratamiento, finalidades, base jurídica, destinatarios, conservación y derechos (art. 13 RGPD). Que no sea necesario un banner de cookies no significa que pueda omitirse la información de privacidad. Fuente: [Reglamento (UE) 2016/679, art. 13](https://eur-lex.europa.eu/eli/reg/2016/679/oj).

## 2. Cookies propias comprobadas en el código

| Nombre | Finalidad técnica prevista | Duración en el navegador |
| --- | --- | --- |
| `__Host-noctiva-merchant` | Mantener la sesión y comprobar acceso al comercio. | Sesión del navegador; además, expiración del servidor. |
| `__Host-pide-paga-customer` | Mantener sesión del cliente y acceso a pedidos/carrito. | Sesión; 30 días solo si se selecciona «Recordarme», con expiración del servidor. |
| `__Host-pide-paga-login-budget` | Limitar intentos de inicio de sesión por navegador y prevenir abuso. | 24 horas. |
| `__Host-noctiva-login-flow` | Mantener el estado transitorio del inicio de sesión con Google. | 10 minutos; se elimina al completar el flujo. |

Las tres primeras estaban presentes en la inspección de Brave (localhost). La cuarta se verificó en el código, aunque no aparecía en esa captura. Todas se construyen en `src/store-auth.ts` con `Path=/; Secure; HttpOnly; SameSite=Lax`, sin atributo Domain, y usan identificadores aleatorios; los tokens se verifican en el servidor. No guardar valores de cookies ni capturas con tokens en el repositorio. Estos atributos mejoran la seguridad, pero no deciden por sí solos la exención legal.

### Límite de la cookie de seguridad

La cookie de seguridad no contiene un contador; es un identificador aleatorio opaco. La cuota de peticiones se mantiene de forma atómica en D1 (`src/request-limits.ts`). Antes de autenticarse, la cuota de inicio de sesión se vincula al identificador de navegador; la eliminación o sustitución de la cookie permite obtener una identidad nueva y no borra el contador anterior. Por tanto, es una defensa parcial contra ráfagas normales, no una identidad fuerte ni una barrera suficiente contra automatización hostil. Después de autenticarse, se usa la cuota de la cuenta verificada, no la identidad del navegador.

La protección previa al inicio de sesión debe complementarse con límites y detección de abuso en la infraestructura perimetral (Cloudflare) y posibles desafíos adaptativos, sin penalizar de forma generalizada redes compartidas. Ver [límites de solicitudes](limites-de-solicitudes.md). No se ha modificado la implementación ni afirmado que existan reglas perimetrales configuradas en el entorno publicado.
## 3. Otros mecanismos de almacenamiento

Inventario inicial por lectura del código:

- `localStorage`: idioma elegido, tema claro/oscuro, tiendas favoritas, volumen y revisión de apariencia, datos temporales del alta.
- `sessionStorage`: selección/estado de interfaz y avisos sonoros durante la sesión.
- `IndexedDB`: borradores de alta de comercios, vinculados a la clave derivada de la identidad; permite continuar la revisión.

Revisar la finalidad, alcance por cuenta/navegador, caducidad y eliminación de cada clave. La exención de preferencias solicitadas por el usuario no permite utilizarlas para seguimiento comercial. Evitar conservar en el navegador datos innecesarios, credenciales u originales de archivos.

## 4. Hallazgo que requiere revisión

La autenticación es técnicamente necesaria, pero `collectUserRequest` en `src/store-auth.ts` también llama a `recordPlatformUse` en `src/platform-users.ts` para registrar actividad reciente de clientes/comercios autenticados. `platform_user_activity` vincula la identidad de Google, ruta normalizada, modo y hora (agrupación de 5 minutos). Existe limpieza probabilística de registros anteriores a 30 días; no garantiza una eliminación exactamente al día 30 sin nuevas peticiones.

No es publicidad ni prueba, por sí solo, de rastreo comercial. Sin embargo, antes de concluir que las cookies de sesión se utilizan **exclusivamente** para finalidades exentas, debe determinarse y justificar la necesidad del registro individual, su proporcionalidad y base jurídica. Separar auditoría de seguridad imprescindible de cualquier medición no necesaria; si se quiere medir audiencia, estudiar estadísticas agregadas sin identificación y sin reutilizar las cookies de sesión. Revisar la conservación y el acceso administrativo. No se ha modificado esa función en esta revisión.

## 5. Criterio de aceptación para el piloto

- [ ] Inventariar cookies, almacenamiento y solicitudes de red en perfiles limpios de navegador, cliente/encargado, con y sin sesión y al activar funcionalidades. Registrar nombres, finalidad, titular, duración y clasificación, nunca valores de sesión.
- [ ] Revisar Google OAuth y Google Maps/geocodificación, sus eventuales cookies, datos de terceros, cuándo se cargan y las condiciones contractuales. No asumir que lo que ocurre en localhost es idéntico en staging/producción.
- [ ] Revisar la necesidad y conservación de `platform_user_activity`, minimizar el registro y definir una retención verificable.
- [ ] Revisar borrados y caducidad de preferencias y borradores, también al cerrar sesión o cambiar de cuenta.
- [ ] Preparar una política de privacidad accesible (incluyendo información de cookies técnicas de forma transparente aun cuando no sea obligatorio un aviso específico).
- [ ] Si se introducen fines no exentos (publicidad, perfilado, analítica individual no necesaria o terceros con otros fines), impedir su activación antes de obtener consentimiento válido y ofrecer retirada sencilla. Reevaluar cada integración antes de publicarla.

**Decisión provisional:** mantener solo almacenamiento necesario y evitar un banner innecesario, condicionado a cerrar estas comprobaciones. No se declara todavía que toda la plataforma esté exenta.

Documentos relacionados: [acceso y autenticación](0001-acceso-tiendas.md), [administración de usuarios](administracion-usuarios.md), [límites de solicitudes](limites-de-solicitudes.md) e [idiomas](IDIOMAS.md).
