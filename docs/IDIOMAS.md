# Internacionalización de Pide-Paga

Fecha de decisión: 22 de diciembre de 2026. Entorno: develop local.

## Idiomas prioritarios

Español y catalán (mercado de origen), inglés, francés y alemán; neerlandés como ampliación siguiente. La estructura permite incorporar otros idiomas sin modificar los flujos de pedidos. El criterio es la demanda turística, no la nacionalidad individual del visitante.

- INE, FRONTUR 2025: Reino Unido 19,1 millones de visitantes; Francia 12,8; Alemania 12,0. [Datos oficiales](https://www.ine.es/dyngs/Prensa/FRONTUR1225.htm?print=1).
- Ayuntamiento de Salou, balance de 2025: Reino Unido, Irlanda y Francia destacan en gasto turístico. [Fuente](https://www.salou.cat/es/noticies/salou-supera-los-2-4-millones-de-turistas-en-2025-y-registra-mas-de-8-6-millones-de-pernoctaciones).
- Eurecat, perfil de turismo Costa Daurada 2024–2025 (octubre–diciembre): Francia 31,5% de visitantes internacionales, Reino Unido 15,1%, Alemania 13,9%, Países Bajos 9,8%. Son datos de ese trimestre y alojamientos regulados, no del conjunto anual. [Fuente](https://tendenciesturisme.com/es/como-es-el-turista-de-la-costa-daurada-en-el-cuarto-trimestre-del-ano/).

## Diseño y límites de la primera fase

- El selector está en la barra superior de portada, listado y páginas de compra. La elección explícita se conserva en localStorage del mismo navegador. Si aún no hay elección, se busca el primer idioma compatible de navigator.languages; si ninguno es admitido, se usa español.
- No se solicita ubicación ni ningún permiso para determinar el idioma. No se modifica la URL del QR, ni se alteran identificadores, cantidades, precios o reglas de negocio.
- Los textos propios de la interfaz están centralizados en src/language-dictionary.ts y src/language-extra-dictionary.ts. Los marcadores data-i18n traducen solo textos de la aplicación; language.ts aplica las traducciones mediante textContent, sin insertar HTML no confiable.
- La primera fase cubre textos principales de portada, listado, ficha y carrito. Quedan por cubrir algunos avisos dinámicos, administración y ajustes, formato regional exhaustivo, y contenido de cada comercio. No se afirma que toda la plataforma esté traducida.
- Los nombres, descripciones, ingredientes, alérgenos, categorías particulares y extras de un comercio siguen siendo su contenido original. Se diseñará una segunda capa de traducciones editables por idioma, con revisión del comercio, especialmente para alérgenos. No se envían las cartas a terceros ni se traducen en cada visita.
- El QR actualmente requiere el flujo de sesión existente; el acceso por invitado permanece pendiente. El selector no cambia autorización ni pagos.
- La comprobación de idioma se ejecuta con `npm run test:e2e:language`. No sustituye a la revisión humana de traducciones y visualización completa en dispositivos reales.

## Mantener el código legible

Prettier 3.6.2 fijado como dependencia de desarrollo. `npm run format` formatea código, scripts y pruebas, y `npm run format:check` comprueba estilo. Los paquetes generados y datos locales están excluidos.
