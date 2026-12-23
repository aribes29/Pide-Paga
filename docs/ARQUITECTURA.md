# Arquitectura de Pide-Paga

**Estado verificado:** 23 de diciembre de 2026 · rama local `develop` · refactorización gradual del núcleo terminada y probada. No equivale a una versión publicada.

![Arquitectura de Pide-Paga: cuatro capas y dirección de dependencias](arquitectura-limpia.svg)

[Diagrama vectorial (SVG)](arquitectura-limpia.svg) · [Imagen PNG para presentar](arquitectura-limpia.png)

## 1. Qué hemos diseñado

Pide-Paga permite que distintos comercios publiquen su carta, gestionen existencias y reciban pedidos de clientes (mesa mediante QR, recogida o reparto). El diseño separa las reglas que gobiernan estos comportamientos de la tecnología que las ejecuta. Es una arquitectura inspirada en **Clean Architecture**, aplicada mediante una refactorización incremental de una aplicación ya funcional. No es una reescritura completa ni una implementación estricta de los cuatro anillos en todos los módulos.

La regla de dependencia es direccional: el código interior no importa ni conoce al exterior. Una capa externa puede conocer directamente una capa interior; no está obligada a atravesar todas las intermedias. Las flechas del diagrama representan **dependencias del código**, no el orden temporal de llamadas ni la dirección de los datos. En ejecución, un caso de uso puede pedir a una implementación externa que escriba en la base de datos a través de un puerto que el propio caso de uso define.

## 2. Las cuatro capas reales

### Capa 1 · Dominio: reglas de negocio y valores

Ocho módulos en `src/domain/`. No importan HTTP, aplicaciones, adaptadores, D1, navegadores ni servicios externos. Solo dos tienen dependencias internas: `delivery-checkout.ts` importa `delivery-policy.ts`; `order-delivery-state.ts` importa de este último el tipo `Coverage`.

| Archivo | Clase / regla | Responsabilidad |
| --- | --- | --- |
| [`product-definition.ts`](../src/domain/product-definition.ts) | `ProductDefinition`, `ProductPrice` | Valida la definición del producto, unidades, límites y precio monetario en céntimos. |
| [`inventory-stock.ts`](../src/domain/inventory-stock.ts) | `InventoryStock` | Cantidades enteras, límites y consistencia entre existencias y unidades a la venta. No reserva stock. |
| [`cart-variant.ts`](../src/domain/cart-variant.ts) | `CartVariant` | Identidad canónica de una variante de carrito mediante extras seleccionados y sus límites. |
| [`delivery-policy.ts`](../src/domain/delivery-policy.ts) | `DeliveryPolicy` | Reglas de cobertura geográfica, tarifa de reparto y política de entrega, sin consultar mapas. |
| [`delivery-checkout.ts`](../src/domain/delivery-checkout.ts) | `DeliveryCheckout`, `cartSubtotal` | Subtotal, mínimo de compra, tarifa y preparación de presupuesto a confirmar. |
| [`manual-payment-policy.ts`](../src/domain/manual-payment-policy.ts) | `ManualPaymentPolicy` | Validación de configuración y selección permitida de métodos manuales. No ejecuta cobros reales. |
| [`order-delivery-state.ts`](../src/domain/order-delivery-state.ts) | `OrderDeliveryState` | Interpreta el estado de reparto, el pendiente de aceptación y cuándo mostrar instrucciones privadas de pago. |
| [`order-id.ts`](../src/domain/order-id.ts) | `validOrderId`, `orderIdPattern` | Formato de identificador de pedido. |

### Capa 2 · Aplicación: casos de uso y puertos

Doce módulos en `src/application/`. Sus imports apuntan al dominio o a otros módulos de aplicación. Aquí se decide qué hacer y en qué orden, sin saber cómo se sirve una página o se ejecuta una consulta. Los puertos son interfaces TypeScript que expresan qué operaciones necesita cada caso de uso.

| Archivo | Caso de uso / operación | Puerto o dependencia interior |
| --- | --- | --- |
| [`confirm-order.ts`](../src/application/confirm-order.ts) | `ConfirmCustomerOrder` | `ConfirmOrderPorts`; `DeliveryCheckout`, `DeliveryPolicy`, identificador y política de pago (a través de `store-payment-state`). |
| [`cart-changes.ts`](../src/application/cart-changes.ts) | `CartChanges`, `parseCartChange` | `CartChangePorts`; `CartVariant`. |
| [`manage-merchant-order.ts`](../src/application/manage-merchant-order.ts) | `ManageMerchantOrder` | `MerchantOrderTransitionRepository`: archivar, restaurar, purgar o aceptar reparto. |
| [`delivery-coverage.ts`](../src/application/delivery-coverage.ts) | `CheckDeliveryCoverage` | `DeliveryGeocoder`; define también `DeliveryRulesRepository`. Usa `DeliveryPolicy`. |
| [`store-payment-state.ts`](../src/application/store-payment-state.ts) | `ReadStorePayments`, selección de pago | `PaymentConfigRepository`; `ManualPaymentPolicy`. |
| [`open-merchant-session.ts`](../src/application/open-merchant-session.ts) | `openMerchantSession` | `MerchantSessions`, `SessionTokenIssuer`. |
| [`product.ts`](../src/application/product.ts) | `validateProduct`, `parseProductPrice` | `ProductDefinition`, `ProductPrice`; `product-photo`, `photo-limit`. |
| [`product-photo.ts`](../src/application/product-photo.ts), [`photo-limit.ts`](../src/application/photo-limit.ts) | Validación técnica de imagen | Tipo real del archivo y tamaño; sin servicios externos. |
| [`inventory.ts`](../src/application/inventory.ts) | `parseStockLevels`, `parseStockUnits` | `InventoryStock`. |
| [`create-store.ts`](../src/application/create-store.ts) | `newStore` | Valida y genera el identificador de una tienda a partir del nombre. |
| [`platform-fee.ts`](../src/application/platform-fee.ts) | `parseOrderFee`, `formatOrderFee` | Conversión de comisión configurable a céntimos y presentación. |

### Capa 3 · Adaptadores: implementar los puertos y traducir datos

`src/adapters/` contiene las implementaciones concretas. Algunos implementan interfaces directamente; otros se conectan mediante funciones de adaptación en las rutas. No conviene convertir automáticamente todo repositorio en clase: se preserva el contrato y el SQL existentes.

- [`d1-delivery-rules.ts`](../src/adapters/d1-delivery-rules.ts) → `DeliveryRulesRepository`; [`google-delivery-geocoder.ts`](../src/adapters/google-delivery-geocoder.ts) → `DeliveryGeocoder`.
- [`d1-payment-config.ts`](../src/adapters/d1-payment-config.ts) → `PaymentConfigRepository`.
- [`d1-merchant-sessions.ts`](../src/adapters/d1-merchant-sessions.ts) → `MerchantSessions`.
- [`d1-orders.ts`](../src/adapters/d1-orders.ts) → confirmación y `MerchantOrderTransitionRepository` (composición HTTP) y `OrderDeliveryState`.
- [`d1-customer-catalog.ts`](../src/adapters/d1-customer-catalog.ts) → `CartChangePorts` mediante funciones inyectadas por `customer-http.ts`; usa también `CartVariant`, `InventoryStock`.
- [`d1-products.ts`](../src/adapters/d1-products.ts), [`d1-store-creators.ts`](../src/adapters/d1-store-creators.ts), [`d1-delivery-points.ts`](../src/adapters/d1-delivery-points.ts) → persistencia, respectivamente, de productos/existencias, creadores y puntos de entrega.

### Capa 4 · Composición e infraestructura: fronteras con el exterior

- [`index.ts`](../src/index.ts): punto de entrada Cloudflare Worker y distribución de peticiones.
- [`customer-http.ts`](../src/customer-http.ts): recibe datos, compone `ConfirmCustomerOrder` y `CartChanges`, conecta puertos a repositorios, cuotas y servicios existentes, y convierte resultados en respuestas HTTP.
- [`store-auth.ts`](../src/store-auth.ts): OAuth, permisos, sesión y composición de `ManageMerchantOrder` y `openMerchantSession`.
- [`product-http.ts`](../src/product-http.ts): conecta validación de producto e inventario con D1.
- [`delivery-quote.ts`](../src/delivery-quote.ts) y [`store-payments.ts`](../src/store-payments.ts): fachadas de compatibilidad que componen dominio/aplicación/adaptadores sin romper los consumidores anteriores.
- Navegador, HTML/CSS, idiomas, avisos y SSE; SQLite/D1 ([`d1.ts`](../src/d1.ts), [`drizzle/`](../drizzle/)); Google OAuth/Maps; conector local de OCR ([`scripts/onboarding-ocr.mjs`](../scripts/onboarding-ocr.mjs)). Son tecnologías intercambiables o fronteras, no reglas del negocio central.

## 3. Ejemplo: confirmar un pedido

Este es un flujo de ejecución, distinto de las flechas de dependencia del diagrama.

1. `customer-http.ts` recibe la petición y conserva controles del transporte, límites del cuerpo y seguridad de origen. Interpreta los datos de entrada y crea `ConfirmCustomerOrder` con objetos que cumplen `ConfirmOrderPorts`.
2. El caso de uso comprueba primero si el pedido ya existe: un reintento idempotente no repite la escritura ni consume otra cuota. Después verifica la cuenta y la cuota, modalidad de entrega y pago manual permitido.
3. Si hay reparto, `DeliveryCheckout` comprueba el importe del carrito, mínimo y tarifa. El caso de uso aplica la cuota geográfica cuando corresponde y usa el puerto de cobertura. `CheckDeliveryCoverage` delega la geometría en `DeliveryPolicy` y el servicio externo en `GoogleDeliveryGeocoder`. Una cobertura incierta o fuera del radio queda pendiente de aceptación de la tienda.
4. El caso de uso pide a su puerto `place` que confirme el pedido. La implementación D1 **revalida en la operación atómica** sesión, carrito, cantidades/extras, disponibilidad, punto, configuración del reparto y pago. Solo así se persiste el pedido y se descuenta stock sin duplicar la compra ni vender la última unidad dos veces.
5. Si la escritura no confirma, se conserva la precedencia de diagnóstico de configuración, punto y stock/carrito. HTTP traduce el resultado tipado en el mensaje, código o redirección correspondiente. Los datos privados del pago manual no se muestran mientras el reparto requiere aceptación.

Los repositorios de pedidos mantienen sus condiciones SQL. Archivar, restaurar y purgar desde gestión no cancelan el pedido ni devuelven existencias. Los permisos, los límites por cuenta e idempotencia no dependen de que JavaScript llame correctamente a una clase. Las reglas sensibles a concurrencia se preservan también en persistencia.

## 4. Límites y decisiones de refactorización

- Se han elegido clases donde agrupan reglas, estado o comportamiento con significado para el negocio: producto, stock, carrito, reparto y pago. Las funciones puras (formato, helpers y operaciones pequeñas) siguen siendo útiles. Las clases no garantizan por sí mismas arquitectura limpia ni mayor rendimiento.
- Los anillos describen la dirección de las dependencias del **núcleo refactorizado**. El resto de la aplicación aún combina módulos de presentación, reglas, persistencia y coordinación: alta/importación OCR, horarios y excepciones, directorio, ajustes/administración y utilidades. `customer-http.ts` y `store-auth.ts` todavía son módulos amplios. Existen dependencias de compatibilidad: `d1-orders.ts` importa el tipo `DeliveryQuote` de la fachada `delivery-quote.ts`; `d1-customer-catalog.ts` utiliza `brasaSlug` desde `brasa.ts`. No se afirma que la aplicación completa tenga fronteras estrictas.
- Los puertos de aplicación no son tecnologías de infraestructura. Se pueden inyectar dobles de prueba sin D1, OAuth o mapas. No se ha modificado la política de pago real ni activado una pasarela, y se han mantenido mensajes, DTO y transacciones existentes.
- La refactorización reduce el alcance de cambios futuros; sin embargo, un cambio del contrato interior puede afectar a varias capas exteriores. El aislamiento no elimina toda dependencia: la hace explícita y controlable.

## 5. Verificación de este estado

Corte: 23/12/2026, `develop` local, snapshot temporal de fuentes contrastado mediante SHA-256 con la carpeta de trabajo (se excluyen los artefactos generados por compilación). No se tocó el servidor ni la base de datos activa.

| Comprobación | Resultado |
| --- | --- |
| `npm run format:check` | Correcto, formato global Prettier. |
| `npm run build` | Correcto, TypeScript estricto y esbuild. |
| `npm test` | 190/190 casos unitarios y de integración. |
| E2E combinadas Edge | 8/8 casos ejecutados, 1 omitido: OCR real de Windows. Incluye seis idiomas, checkout/avisos, alta clásica/progresiva/web, revisión y precios, reparto y directorio. |
| E2E catálogo largo | 13/13 casos (12 subcasos más el caso padre) sobre las mismas fuentes verificadas. No se repitió el recorrido completo en la última ejecución. |

Estos son resultados locales del corte de refactorización, no conteos definitivos de la próxima entrega ni una validación de las integraciones reales en staging. Ver también [`PRUEBAS.md`](../PRUEBAS.md), [`seguridad-sql.md`](seguridad-sql.md), [`IDIOMAS.md`](IDIOMAS.md) y [`IMPORTACION-CARTA-HTML.md`](IMPORTACION-CARTA-HTML.md).
