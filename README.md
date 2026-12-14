# Pide-Paga

Pide-Paga (TFM): plataforma para gestionar pedidos y pagos en tiendas, restaurantes y cafeterías.

Esta versión es el piloto de pedidos, **sin pagos reales**. Incluye carta, carrito, extras, gestión de existencias y pedidos, y puntos de entrega con QR. NOCTIVA y Brasa & Barrio incluyen datos de demostración. La sesión de cliente y los permisos de comercio son independientes.

## Desarrollo y pruebas

Requisitos: Node.js 24, npm y Bash (en Windows, Git Bash o WSL).

```bash
npm ci
npm run build
npm test
```

La compilación comprueba TypeScript en modo estricto y genera `dist/`. Las pruebas de integración usan SQLite en memoria y simulan el acceso con Google; no necesitan una base de datos remota ni secretos.

Para las pruebas móviles de navegador, instala Chromium con `npx playwright-core install chromium`, ten OpenSSL en el PATH y ejecuta `npm run test:e2e` después de compilar.

## Configuración de un entorno nuevo

- El servidor necesita una base D1 vinculada como `DB`. Aplica las migraciones de `drizzle/` por orden en una base **nueva y separada** para pruebas. Algunas migraciones añaden catálogos de demostración; no las uses para inicializar una base comercial sin revisarlas.
- Usa `.env.example` como lista de variables de servidor. Define `APP_ORIGIN` con el origen HTTPS exacto del entorno (sin ruta), registra en Google la URI `APP_ORIGIN + /auth/google/callback` y guarda las credenciales de OAuth y el correo de la cuenta gestora como valores privados del entorno. No los añadas a Git. El archivo de ejemplo no carga variables por sí solo.
- `npm run build` genera el paquete para Sites/D1. El manifiesto declara el binding, sin apuntar a la demo existente; el identificador de un nuevo Site, cuando corresponda, se configura en ese entorno. Subir este repositorio no publica ni actualiza la demo.

## Ramas y documentación

- `develop`: desarrollo; `staging`: versión candidata para pruebas; `main`: versión estable.
- [Pruebas](PRUEBAS.md), [catálogo](docs/catalogo.md) y [decisión de acceso a tiendas](docs/0001-acceso-tiendas.md).

### Administración de la plataforma
`STORE_CREATOR_EMAIL` es un valor privado y opcional. En un entorno nuevo, usa
solo el correo de Google verificado del titular. Su primer acceso en modo tienda
registra su identidad estable de Google en `store_creators`; no se publica ningún
correo en el código ni en la migración. No cambies la cuenta configurada para
transferir la administración sin revisar antes la autorización persistida.
El panel Pide-Paga no es una tienda de catálogo: muestra contadores de productos y
pedidos y permite otorgar o retirar acceso de personal a una tienda concreta.
El permiso se aplica al iniciar sesión con el correo verificado y no concede
acceso de administrador ni de propietario. No se envían invitaciones por correo.
