# Ubicación, reparto y horario de cada tienda

El titular guarda en Ajustes su dirección, un punto fijado en el mapa (o las
coordenadas escritas) y el horario semanal local. Se pueden informar dos
franjas ordenadas por día, que pueden terminar al día siguiente. Las tiendas nuevas no
ofrecen reparto por defecto. Para activarlo hacen falta dirección y coordenadas;
el radio es de 1 a 30 km en línea recta, no distancia por carretera.

## Horario nocturno (24 horas)

Cada franja pertenece a la fecha local de apertura (Europe/Madrid). Por ejemplo,
el domingo 20:00–02:00 (+1) termina el lunes a las 02:00: marcar lunes «Cerrado»
significa que no comienza una nueva franja el lunes, no que se interrumpe la
del domingo. El gráfico de horario de NOCTIVA reparte la franja entre ambos días. Las
horas representan el reloj civil local, incluidos los cambios de hora estacional,
no una duración fija en UTC. Los extremos iguales no implican 24 horas y se
rechazan; la segunda franja debe empezar en la misma fecha de apertura, sin
solaparse con la primera ni con la franja del día anterior, incluido domingo/lunes.

El editor de excepciones solo está disponible actualmente en Ajustes de NOCTIVA. Una excepción de calendario sustituye el horario de apertura de su fecha: una
excepción distinta el lunes interrumpe el horario nocturno del domingo al llegar
a medianoche; cerrar el domingo mediante excepción también elimina su prolongación.
Una excepción de horario especial que cubre varias fechas conserva su propia
franja entre fechas contiguas del mismo rango. Al terminar el rango, la prolongación
puede alcanzar el día ordinario siguiente si no solapa su apertura. Los rangos
de excepciones no se pueden solapar.

No hay migración: se mantiene el formato HH:MM de los horarios almacenados y
cada cierre menor que su apertura indica el día siguiente. Los horarios ordinarios
se interpretan como antes. La disponibilidad visible utiliza esas reglas, pero
no modifica el cálculo de antelación ni impide recibir pedidos fuera del horario.

## Google Maps

- Para staging, generar una [Maps Demo Key](https://developers.google.com/maps/demo-key)
  con la cuenta del titular y guardarla en la variable `GOOGLE_MAPS_BROWSER_KEY`
  del Site, no en Git ni en el chat. La clave demo no requiere facturación y tiene
  límites de prueba. **No es el secreto de OAuth.**
- Si se pasa a producción, usar una clave de navegador restringida al origen
  publicado y solo a Maps JavaScript API, con la facturación y las cuotas
  aprobadas por el titular. Es una clave cliente visible en la petición, no una
  credencial de servidor.
- La web no carga Google hasta pulsar «Cargar Google Maps»; el mapa vive en un
  iframe con scripts permitidos, origen aislado y sin acceso al DOM del panel.
  Solo intercambia las coordenadas del marcador y los metros del círculo, no
  la dirección. No hay geocodificación ni rastreo de geolocalización.
- Sin clave o si Google no carga, las coordenadas y el horario se pueden guardar
  igualmente; se muestra un esquema del radio y un enlace a Google Maps.

## Carrito

Cuando el reparto está activado, «A domicilio» aparece junto a los puntos de
recogida. Un QR de mesa conserva su comportamiento. El cliente escribe una
dirección para solicitar el reparto; la tienda debe confirmar cobertura y
entrega. No se geocodifica la dirección ni se verifica automáticamente si
queda dentro del radio. Los horarios no bloquean la recepción de pedidos.
