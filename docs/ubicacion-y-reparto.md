# Ubicación, reparto y horario de cada tienda

El titular guarda en Ajustes su dirección, un punto fijado en el mapa (o las
coordenadas escritas) y el horario semanal local. Se pueden informar dos
franjas ordenadas por día, sin cruces de medianoche. Las tiendas nuevas no
ofrecen reparto por defecto. Para activarlo hacen falta dirección y coordenadas;
el radio es de 1 a 30 km en línea recta, no distancia por carretera.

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
