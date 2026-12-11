# Decisión 001: separar el acceso a tienda de Google, HTTP y D1

**Estado:** aplicado en el acceso a la tienda piloto NOCTIVA.

## Qué tomamos del máster

- Ingeniería de software, clases 1 y 3 (SRP y DIP): separar motivos de cambio e invertir la dependencia para probar la política sin parches globales.
- Ingeniería de software, clase 4 (DRY, KISS y YAGNI): una sola regla para abrir la sesión; no construir aún un sistema genérico de permisos, tiendas o pagos.
- Reto Clean Architecture: caso de uso en TypeScript estricto, frontera explícita de persistencia, y entradas de datos verificadas en los adaptadores.
- Calidad en tiempos agénticos: conservar evidencia verificable, no confundir código generado con código comprobado.

## Decisión

1. Google verifica la identidad. El adaptador HTTP gestiona el callback, las cookies, la entrada y la redirección. Autenticarse en Google no concede permisos por sí solo.
2. El caso de uso `openMerchantSession` comprueba la invitación y define los plazos. Recibe el reloj como dato y depende de interfaces para generar tokens y guardar la sesión; no importa HTTP, SQL ni Google.
3. D1 guarda el hash del token y comprueba la membresía antes de crear la sesión. Volver a abrir la portada exige que la membresía siga activa. El identificador de tienda se pasa al adaptador y no se toma del navegador.
4. El Worker conecta las piezas. No cambiamos rutas, tablas, portada ni proceso de cliente en este incremento. No se activan pagos.

## Verificación

- Línea base antes del cambio: 6 pruebas verdes.
- Después de compilar en TypeScript estricto: `npm test` ejecuta 10 pruebas (3 unitarias nuevas, 6 previas y una nueva de revocación). El intercambio OAuth usa una identidad simulada; no necesita Google ni una base de producción.
- La validación E2E del acceso real queda pendiente de configurar el cliente OAuth. No se cuenta el proveedor simulado como verificación real.
- Siguiente corte: aplicar el mismo esquema al primer flujo de pedido, con precios validados en servidor; no anticipar integraciones de cobro.
