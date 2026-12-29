# Foco de validación del Panel de Administración global

En `/mis-tiendas/pide-paga`, un control obligatorio vacío o inválido recibe el foco al intentar enviar; las respuestas 422 y las incompatibilidades específicas 409 identifican el control en la sección abierta. Se conserva el dato introducido para corregirlo y se mantiene el aviso junto al campo. La edición y la vista previa no cambian de foco mientras se escribe. El nombre de confirmación de papelera usa el foco nativo y se conserva si no coincide.

## Inventario

| Subsección  | Validación / aviso que requiere completar                               | Foco                                              |
| ----------- | ----------------------------------------------------------------------- | ------------------------------------------------- |
| Seguridad   | Correo obligatorio y sintaxis de correo de la consulta                  | Correo del usuario                                |
| Seguridad   | Confirmar revocación: correo obligatorio, válido e igual al consultado  | Confirmación del correo                           |
| Tiendas     | Correo de Google del nuevo encargado obligatorio y válido               | Correo de invitación                              |
| Tiendas     | Tarifa en euros: obligatorio, formato y decimales admitidos             | Tarifa                                            |
| Tiendas     | Radio máximo: obligatorio, entero entre 1 y el máximo de plataforma     | Radio máximo                                      |
| Tiendas     | Radio propuesto incompatible con radio ya guardado de otra tienda       | Radio máximo si se confirma el conflicto          |
| Tiendas     | Confirmación del nombre exacto de la tienda antes de archivarla         | Nombre de confirmación                            |
| Apariencia  | Cada HEX de ambas paletas; contraste del texto y del acento sobre ficha | Selector de color correspondiente al error y modo |
| Consumo API | Presupuesto mensual obligatorio, formato decimal e intervalo permitido  | Presupuesto                                       |

El selector de tienda solo ofrece opciones existentes y se envía al elegir; las peticiones manipuladas, parámetros internos (acción, tienda, fecha de archivo, etc.), permisos, sesiones, protección de cuenta, tienda ya archivada y fallos generales no señalan campos de entrada ajenos. El informe de rendimiento, auditoría y consumo, o un aviso de que no existe una cuenta, no piden completar un obligatorio y no mueven el foco.

## Seguridad

No se modifican las validaciones de autorización, las comprobaciones del servidor, los límites económicos ni las operaciones de archivo/recuperación. En apariencia se conserva el borrador seguro: solo valores HEX completos y validados llegan a controles y CSS de la vista previa. El color inválido se sustituye por el valor anterior, no se refleja el texto no confiable; un fallo de contraste permite ver y corregir el borrador pero no lo publica. Se mantiene la comprobación atómica de radios en el servidor.

## Pruebas

- `test/platform-admin-focus.test.mjs`: 38 errores de campo mediante las rutas HTTP reales, más protección de cuenta y petición duplicada sin foco indebido. Comprueba el campo exacto, el borrador y que no cambian tarifa, radio, presupuesto, paleta, tienda, bloqueos ni auditoría.
- Los permisos, cálculo de tarifa, límite de reparto, consumo de API, revocación y papelera siguen cubiertos por sus regresiones existentes.
- `test/e2e/platform-admin-focus.test.mjs`: recorrido Edge aislado con campos obligatorios vacíos, errores de servidor, conflicto de radio y cuatro combinaciones de contraste. No modifica datos reales ni utiliza APIs externas.
