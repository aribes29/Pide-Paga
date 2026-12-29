# AGENTS.md — Pide-Paga

Instrucciones para cualquier asistente de programación que trabaje en este repositorio. Pide-Paga es un TFM y una plataforma multi-tienda de pedidos y pagos. NOCTIVA y Brasa & Barrio son ejemplos de comercio; no deben convertirse en supuestos generales de toda la plataforma.

## 1. Entornos y alcance de los cambios

- Trabajar por defecto en la rama `develop` del checkout que utiliza el propietario. Antes de editar, comprobar `git branch --show-current` y `git status --short`.
- `develop` = desarrollo local con datos de prueba; `staging` = entorno de validación; `main` = producción. Mantener bases de datos y credenciales separadas.
- No hacer commit, push, abrir PR, fusionar ramas, publicar en Sites ni desplegar sin autorización del propietario. No utilizar `--remote` ni tocar staging/main como parte de una tarea local.
- No sobrescribir cambios ajenos ni borrar archivos, datos o trabajo sin revisar su procedencia y el alcance autorizado. Cuando algo no sea reversible, consultar antes.
- Si los servidores locales están activos y el propietario está probando, no interrumpirlos ni sobrescribir `dist/` o la base activa. Ejecutar las pruebas en un entorno aislado; coordinar la compilación local con él.

## 2. Arquitectura y legibilidad

- Node.js/TypeScript, Cloudflare Workers y D1 (SQLite). Mantener TypeScript estricto. Consultar `docs/ARQUITECTURA.md` para ver las dependencias reales.
- Avanzar hacia Clean Architecture: dominio independiente, aplicación/casos de uso y puertos, adaptadores e infraestructura externos. Las dependencias apuntan hacia dentro. No acoplar reglas de negocio al HTTP, D1 o proveedores externos.
- Preferir clases con responsabilidades claras para las entidades y servicios de dominio cuando mejoren la comprensión; conservar funciones puras donde resulten naturales. No convertir todo en clases ni refactorizar módulos no relacionados de golpe.
- Refactorizaciones pequeñas, verificables y compatibles con el comportamiento existente. Separar cambios de formato, estructura y funcionalidad cuando sea posible.
- Código para que una persona pueda leerlo: nombres descriptivos, una instrucción por línea, Prettier, funciones/métodos acotados, sin duplicación innecesaria. Comentar el porqué de decisiones no evidentes, no lo que ya dice el código.

## 3. Seguridad, privacidad y datos

- Comprobar autorización y aislamiento entre tiendas en el servidor; nunca confiar en el cliente, un identificador de URL o una cookie para conceder permisos. Usar consultas SQL preparadas y validar entradas.
- Mantener claves y tokens en `.dev.vars` o secretos privados del entorno; `.env.example` solo contiene nombres y valores de ejemplo. No revelar, registrar, copiar al cliente ni versionar secretos.
- No habilitar proveedores reales, facturación, pagos o planes de pago sin autorización y verificación de cuotas y coste. Los pagos actuales son simulados. Las API de traducción y de renderizado web tienen controles de consumo; conservarlos y mantener la alternativa local si están desactivadas.
- Tratar HTML, documentos, imágenes, URLs y respuestas externas como datos no confiables. Conservar validaciones SSRF, límites de tamaño/tiempo, consentimientos y control de procedencia. No inventar precios, alérgenos, identidad ni datos de comercio: los campos inciertos se revisan antes de publicar.
- Migraciones D1 aditivas cuando sea posible. Antes de modificar la base local activa, confirmar entorno y servidores detenidos, guardar una copia local excluida de Git y verificar integridad y conservación de datos. Probar migraciones primero en una base desechable.
- Consultar `docs/seguridad-sql.md`, `docs/COOKIES-Y-PRIVACIDAD.md`, `docs/limites-de-solicitudes.md`, `docs/controles-dependencias-npm.md` y no debilitar controles para hacer pasar las pruebas.

## 4. Experiencia de usuario

- Mantener identidad visual y componentes compartidos, modo claro/oscuro, aspecto móvil y escritorio. Evitar recargas completas innecesarias; conservar carrito, borradores y preferencias al navegar o cambiar idioma.
- Alta progresiva: una decisión principal por paso, indicador de progreso, atrás dentro del flujo, borrador editable y vista previa antes de publicación. Revisar productos y precios en filas compactas. El alta progresiva es el único flujo de entrada desde el 25/12/2026. Conservar compatibilidad de rutas antiguas sin volver a ofrecer el formulario retirado.
- Textos de interfaz en los seis idiomas admitidos (es, ca, en, fr, de, nl). Contenido comercial traducido mediante datos persistidos, no recompilación, con original y revisión disponibles. No enviar información a un proveedor sin consentimiento y configuración autorizada.
- Mantener el comportamiento de pedidos, stock, extras, sesiones, QR y pagos individuales centralizado y probado. No prometer que una funcionalidad experimental es estable sin pruebas.

## 5. Compilación y pruebas

Requisitos y documentación: `README.md`, `PRUEBAS.md`, `docs/MANTENIMIENTO.md`. Node.js 24, npm y Bash (Git Bash en Windows). Usar dependencias del lockfile; evitar instalar versiones nuevas sin necesidad.

```bash
npm ci                 # si hay que instalar dependencias en un checkout nuevo
npm run build
npm run format:check
npm run check:sql
npm test
```

Para cambios de interfaz, ejecutar las E2E relevantes, preferiblemente en Chromium/Edge móvil y escritorio. Los scripts actuales incluyen:

```bash
npm run test:e2e
npm run test:e2e:language
npm run test:e2e:onboarding
```

Usar datos ficticios y proveedores simulados en la suite; sin secretos ni llamadas de pago. Añadir pruebas de regresión para cada fallo corregido, incluyendo los casos negativos y las fronteras de las reglas. Las pruebas deben confirmar también que el comportamiento anterior sigue funcionando. No reducir cobertura ni manipular pruebas para ocultar fallos.

Para que el propietario pruebe localmente, desde Git Bash en la raíz y en terminales separadas:

```bash
npx wrangler dev --config wrangler.local.jsonc --local-protocol https --port 8787
npm run onboarding:ocr
```

La aplicación está en `https://localhost:8787`. El alta progresiva está en `/mis-tiendas/nueva/importar`; la ruta anterior redirige al mismo asistente. No iniciar ni detener los procesos del propietario sin coordinarlo. Para D1 local usar `--local --config wrangler.local.jsonc` y el binding `DB`; nunca reutilizar una base remota.

## 6. Documentación y entrega

- Actualizar los documentos que correspondan a cambios de arquitectura, seguridad, importación, internacionalización y comportamiento. Explicar decisiones, límites y pasos de prueba; distinguir funcionalidad implementada, simulada y pendiente de activar.
- Consultar `docs/IMPORTACION-CARTA-HTML.md`, `docs/IMPORTACION-CARTA-DINAMICA.md`, `docs/TRADUCCION-AUTOMATICA.md` y `docs/IDIOMAS.md` para esas áreas. No duplicar documentación técnica si ya existe.
- Al entregar: indicar qué se ha cambiado, en qué rama y entorno, las pruebas ejecutadas con resultados reales, y qué no se ha podido verificar. Diferenciar código fuente actualizado de compilación local activa y de publicación.