# Controles automáticos para el registro npm

Un solo repositorio con tres ramas. El workflow **Seguridad de dependencias npm** pide únicamente `contents: read`, utiliza Actions fijadas a commits completos y no requiere secretos de la aplicación.

## En cada PR a develop, staging o main

1. **Revisar avisos de dependencias del PR:** GitHub Dependency Review falla si se introducen dependencias con avisos conocidos, desde severidad baja e incluyendo desarrollo. Pide-Paga es público; la acción no requiere licencia de Code Security para ese tipo de repositorio.
2. **Verificar versiones en el registro npm:** compara los dos lockfiles desde los SHA del PR, sin instalar dependencias. Comprueba los paquetes nuevos y cambios de URL o de huella, incluidos los transitivos. Una versión que no está disponible, un origen fuera del registro público o una huella distinta de la publicada producen error. Una versión publicada hace menos de 72 horas o deprecada se señala para revisión; la novedad por sí sola no prueba un ataque.

Para que GitHub **impida fusionar** con un fallo, configura ambos jobs como comprobaciones obligatorias en las reglas de las ramas después de ver su primera ejecución. Protege también los cambios a workflows y scripts de seguridad; el control no se ejecuta con `pull_request_target`.

## Una tarea diaria

Se programa a las **05:37 UTC** y solo empezará a ejecutarse automáticamente cuando el workflow llegue a la rama por defecto, **main**. También admite ejecución manual desde Actions cuando esté disponible allí. Lee el lockfile de cada rama remota y consulta una vez por versión, salvo reintentos. Indica en el resumen qué ramas usan cada versión afectada.

- **No disponible**: dos respuestas 404 o 410 del registro oficial para ese paquete y esa versión.
- **No verificado**: varios fallos de red, 429/5xx o metadatos incoherentes. La tarea falla para hacer visible que la comprobación no se completó, sin clasificarlo como retirada.
- **Deprecado**: aviso, sin bloqueo solo por estar obsoleto.

Los resultados aparecen en GitHub Actions, sin implicar a la web ni al asistente. Para recibir correo, activa las notificaciones de workflows fallidos en tu cuenta de GitHub. La vigilancia de disponibilidad no reemplaza a Dependabot ni a CodeQL; tampoco sustituye al SBOM por release. Las ejecuciones programadas en repos públicos pueden desactivarse tras 60 días sin actividad en el repositorio.

Pruebas sin depender de npm: `node --test test/npm-dependencies.test.mjs`.
