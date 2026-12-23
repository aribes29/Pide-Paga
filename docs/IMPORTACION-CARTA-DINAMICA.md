# Carta dinamica: Cloudflare Browser Run (experimental)
 
## Activacion (desactivada por defecto)

Se mantiene la lectura HTML local. Solo cuando no hay productos verificables, el servidor puede ofrecer el analisis renderizado de la **misma URL**, y requiere consentimiento adicional. Un comercio con web de proveedor externa debe autorizar primero esa URL como fuente independiente. No se renderiza durante visitas de clientes ni se publican datos automaticamente.

La activacion requiere verificar manualmente en el panel Cloudflare que **Workers Free** esta activo, no Workers Paid, y que Browser Run no esta compartido por aplicaciones que impidan controlar la cuota. No cambiar el plan ni adquirir extras. Crear un token exclusivo y de alcance exclusivo a la cuenta, permiso Browser Run - Edit; no enviarlo en chat, repositorio, cliente, logs ni documentos. Configuracion privada de desarrollo:

```
CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED=0
CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID=
CLOUDFLARE_BROWSER_RUN_TOKEN=
CLOUDFLARE_BROWSER_RUN_HOSTS=
```

Solo cuando todo lo anterior este comprobado cambiar el indicador a 1 y anadir exclusivamente los hosts exactos revisados (por ejemplo `r.qamarero.com`, no comodines). Es una atestacion administrativa, no una prueba automatica del plan; si cambia, apagar el indicador y revocar el token. No hay configuracion activa ni llamadas reales en las pruebas. Migracion local D1 0049 y conector OCR actualizado son precondiciones. La funcion se limita al origen HTTPS localhost:8787.

## Limites y coste

Cloudflare Free documenta 10 minutos/dia UTC y una Quick Action cada diez segundos. Pide-Paga reserva 60 segundos de cada intento antes de llamar; su tope conservador es 540 segundos/dia (9 minutos), compartido por toda la cuenta configurada en la D1 de desarrollo. Se contabiliza una unica vez el uso confirmado en la cabecera X-Browser-Ms-Used de una respuesta HTTPS correcta; si falta o falla el resultado, conservamos la reserva. No iniciamos acciones durante el ultimo minuto UTC. Si el limite diario devuelve 429 o la causa no es inequívoca, bloqueamos hasta las 00:00 UTC siguientes; un 429 de tasa explicitamente identificado espera al menos 60 segundos. No hay reintentos automaticos ni upgrade, y solo Cloudflare puede garantizar el limite de cuenta global si existen otras aplicaciones o entornos. Una cuenta Free confirmada es indispensable.

## Seguridad y alcance

- Consentimiento, sesion de creador, mismo origen, cuota por cuenta de usuario, HMAC de 15 minutos ligado a la URL exacta y sujeto.
- El conector local valida DNS IPv4 publico y fija IP para robots.txt y primera lectura HTTPS sin redirecciones. Robots restrictivo, crawl-delay o Content-Signal en grupos generales (*), propios o Cloudflare, formato o acceso incierto => no se llama al proveedor. En un empate se opta por la restriccion; no se aplican reglas exclusivas a otros bots. El agente Pide-Paga-WebImport identifica el importador, sin ocultar la firma de Cloudflare.
- Cloudflare ejecuta JavaScript en su navegador remoto, nunca en el equipo o Worker local. Quick Actions no permite fijar su DNS; por ello exigimos la lista administrativa de hosts revisados, y la regla de red solo permite el host exacto. No enviar cookies, credenciales, HTML arbitrario, scripts ni cabeceras del comercio. Se rechazan rutas de compra, archivos, tipos de recursos no esenciales y dominios secundarios. No se puede garantizar el DNS de Cloudflare ni inspeccionar cada solicitud o metodo de JavaScript: no habilitar hosts no confiables ni sitios con datos privados. No evadimos protecciones anti-bot.
- Accion acotada a 20 s, navegacion 12 s y peticion cliente 27 s. HTML maximo 1 MiB, respuesta JSON 2 MiB. Resultado solo si Cloudflare acredita URL final exacta, HTTP 200 y ausencia de cadena de redireccion. Se procesa como texto no confiable por el extractor determinista de cartas; no se entrega DOM a navegador ni se autoriza imagen remota. Solo productos explicitos con precio EUR y evidencia, nunca inferidos.
- Qamarero inicial no contiene carta en HTML. Puede requerir dependencias de dominios externos, llamadas no publicas o restricciones de robots; en esos casos este modo no funcionara, y es preferible aportar PDF, fotos o texto. El preflight publico de Qamarero (23/12/2026, https://r.qamarero.com/robots.txt y URL de carta indicada) acepta la ruta de carta sin consulta; las reglas sobre consultas y crawlers ajenos no la bloquean. No hemos verificado render real de Qamarero porque no hay credencial y plan confirmados. No se amplian permisos automáticamente.
 
## Fuentes oficiales (consultadas 23/12/2026)

- https://developers.cloudflare.com/browser-run/quick-actions/content-endpoint/
- https://developers.cloudflare.com/api/browser-run/quick-action/methods/content/
- https://developers.cloudflare.com/browser-run/limits/
- https://developers.cloudflare.com/browser-run/pricing/
- https://developers.cloudflare.com/browser-run/reference/timeouts/
- https://developers.cloudflare.com/browser-run/reference/robots-txt/
