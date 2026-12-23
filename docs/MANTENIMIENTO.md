# Mantenimiento de Pide-Paga

## Estado al 19 de diciembre de 2026

- [Inventario dinámico de staging en n8n](https://pide-paga.app.n8n.cloud/workflow/SsBVqHLPcFLwwHKm): borrador manual, no publicado. Consulta el commit de la rama staging en GitHub, descarga el package-lock.json de ese commit y verifica las versiones exactas en npm. La ejecución procesó 32 entradas y devolvió un resumen. Una respuesta 404/410 se marca como «no encontrada»; otros errores o respuestas incoherentes, como «no verificada». La marca deprecated no equivale a una vulnerabilidad.
- [Prueba fija del PR 62](https://pide-paga.app.n8n.cloud/workflow/1Mr0hEMyZmZU1H5m): 32 de 32 versiones disponibles y ninguna marcada como deprecated en aquella ejecución manual. No es un análisis de vulnerabilidades.
- Dependabot está conectado al disparador manual en el nodo «Alertas abiertas de Dependabot». GitHub devolvió HTTP 200 y una lista vacía de alertas abiertas del repositorio. La ejecución conjunta del inventario npm de staging y Dependabot terminó correctamente. No hay avisos automáticos, copias remotas ni horario activo en n8n. Producción no se tocó.

## Revisar dependencias

1. Abrir el flujo dinámico y pulsar Execute. Verificar el commit, el total y las incidencias en Resumen npm. Investigar un fallo de consulta; nunca interpretarlo como ausencia de vulnerabilidades.
2. Para Dependabot, crear un token de GitHub fine-grained con caducidad, limitado al repositorio aribes29/Pide-Paga y a Dependabot alerts: Read. En n8n guardar el token en una credencial Header Auth (nombre Authorization, valor Bearer seguido del token), no en los parámetros del nodo ni en el JSON. No guardar secretos en Git ni en el chat.
3. Para repetir la prueba manual, ejecutar el flujo y abrir «Alertas abiertas de Dependabot». Confirmar HTTP 200; una respuesta vacía no equivale a un error de permisos. La consulta probada devuelve hasta 100 alertas por página. Antes de programarla, completar y probar la paginación y cruzar los rangos vulnerables con las versiones exactas del SBOM; las alertas del repositorio no acreditan el estado de cada versión.
4. Vincular cada publicación de Sites con el commit de GitHub y su SBOM de CI. La punta de staging no acredita por sí sola qué está desplegado. Gestionar alertas nuevas o agravadas con un identificador estable y deduplicación, avisar de los fallos de lectura y evitar que el flujo actualice dependencias por sí solo. El aviso en panel requiere una integración restringida a registrar avisos; no está implementado.

## Copias y restauración

- Destino local provisional: backup/ en la raíz de TFM- Pide-Paga. Se excluye mediante .gitignore. Esto no es una copia y no protege ante pérdida o fallo del mismo disco. No guardar allí datos sin cifrar; mantener otra copia cifrada en un soporte distinto.
- n8n Cloud no puede escribir directamente en una carpeta del ordenador. Para automatizar allí, usar un proceso local o n8n autohospedado, con ejecución bajo una cuenta restringida y el ordenador encendido en el horario previsto. No abrir el equipo a Internet para resolverlo.
- Para una copia de Sites, primero habilitar un método soportado que capture de forma coherente base de datos y ficheros asociados. No copiar una SQLite activa como archivo suelto ni extraer los datos navegando por el panel. Identificar entorno, versión, fecha y artefactos en un manifiesto, excluir secretos de despliegue y evitar volcar datos personales en los registros de n8n.
- Cifrar antes de guardar con una herramienta mantenida, por ejemplo age con una clave pública. Mantener la clave privada fuera de n8n y de la carpeta de copias. Registrar solo el resultado, fecha, tamaño, duración y verificación; avisar si la copia falta o falla.
- Primero hacer una prueba con datos ficticios. Restaurar en un entorno desechable y comprobar integridad, recuentos, referencias, fotos y que la aplicación lee los registros. No sobrescribir staging ni producción para comprobar una restauración. Acordar retención y frecuencia antes de automatizar el borrado de copias; una semana entre copias significa que se puede perder hasta una semana de cambios.

## Migrar fuera de n8n Cloud

Exportar los flujos como JSON y revisarlos antes de compartirlos (cabeceras, credenciales referenciadas y datos de prueba). Importar en la nueva instancia, volver a asociar las credenciales, fijar Europe/Madrid y hacer otra prueba manual. Activar horarios solo tras verificar GitHub, entrega de avisos y restauración; evitar dos instancias activas al mismo tiempo.

Referencias: [exportar e importar en n8n](https://docs.n8n.io/workflows/export-import/), [API de Dependabot](https://docs.github.com/en/rest/dependabot/alerts), [datos y copias en ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites).


## Copia local manual verificada

Desde la raíz del proyecto y con la versión de Node del proyecto:

    node scripts/backup-local.mjs --local-sin-cifrar

El script solo acepta la base local D1 en el directorio estándar de Wrangler/Miniflare. Si detecta más de una base, no adivina cuál copiar. Utiliza el mecanismo de copia en línea de SQLite, no copia el fichero activo a mano. Escribe una carpeta nueva en backup/ (excluida de Git) con la SQLite y un manifiesto de integridad, fecha, entorno, recuentos y SHA-256. Antes de declarar la copia válida, la restaura en otra SQLite temporal, ejecuta las comprobaciones de integridad y referencias y compara los recuentos, incluidas las fotos guardadas en la base. No se toca la base activa ni la remota.

Primera prueba, 19 de diciembre de 2026: 2 tiendas, 10 productos, 4 extras, 2 puntos de entrega y 3 pedidos; se comprobaron también las 14 fotos incorporadas en SQLite. El respaldo es de toda la base local, no de ficheros externos, cachés ni configuraciones secretas como .dev.vars. No confundirlo con una copia de Sites. Para comprobar un respaldo existente, comparar Get-FileHash -Algorithm SHA256 con el manifiesto y probar restauración en una base o instancia local desechable, nunca sobre la activa.

Esta excepción sin cifrado es solo para el entorno local y para la prueba manual. No enviar el fichero ni subirlo a la nube. El respaldo cifrado de Sites, la copia en un segundo soporte y el horario automático siguen pendientes.

