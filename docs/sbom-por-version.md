# Inventario SBOM de Pide-Paga

**Mis tiendas → Pide-Paga · Administración → Seguridad → Inventario de dependencias (SBOM)**. Solo el administrador de plataforma puede consultar el catálogo y descargar cada JSON. El inventario es independiente de CodeQL, Dependabot y npm audit: indica qué versiones se resolvieron, no cuáles son vulnerables.

El build genera dos documentos CycloneDX desde `package-lock.json`, sin instalar ni actualizar paquetes: **Ejecución** (sin dependencias solo de desarrollo) y **Completo** (incluye herramientas de desarrollo y compilación). Es el árbol npm resuelto, incluidas las dependencias transitivas y opcionales. No es un análisis del bundle final, del sistema operativo ni del código de las propias GitHub Actions. Incluye la huella SHA-256 del lockfile, la huella de cada JSON, el commit y una etiqueta Git exacta si existe; sin etiqueta, usa el commit abreviado.

- **Build local con cambios o sin Git:** se puede descargar el inventario actual, pero no se presenta como una release ni se añade al historial. No se asigna falsamente el SHA del último commit.
- **Release servida desde un checkout limpio:** integra el inventario en el build y registra una copia inmutable en la base de datos de ese entorno al recibir peticiones. El historial de staging, producción y local es independiente. Si se reconstruye el mismo commit y etiqueta, no se duplica. Un rollback muestra el build actual y conserva los inventarios archivados.
- **GitHub Actions:** genera un ZIP de artefactos en pushes a staging o main, tags `v*` y ejecuciones manuales. Su retención es de hasta 90 días, según permita el repositorio. Generar un artefacto no despliega la web. El archivo `release.json` incluye hashes, recuentos y metadatos de los dos JSON.
- **Versiones anteriores:** no se rellenan automáticamente con dependencias actuales. Para recuperar un inventario histórico, generar desde el commit exacto y verificar qué build se desplegó. La primera release que incluya este código empieza el historial automático de su entorno.
- **Sites:** para que el panel muestre commit y archive una release, compilar el paquete en un checkout Git limpio del commit que se va a publicar. Si se compila desde una copia sin Git, el inventario sigue disponible, pero no se certifica su commit. Publicar Sites sigue siendo independiente de GitHub Actions.

Migración aditiva `0041_platform_release_sbom.sql`. No altera tiendas, pedidos ni usuarios. Los JSON se sirven como adjuntos y sin caché pública.
