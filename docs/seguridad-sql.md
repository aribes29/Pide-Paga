# Prevención de inyección SQL

Pide-Paga usa consultas preparadas de D1: `db.prepare('... WHERE id = ?').bind(id)`. La sentencia y los valores son independientes. Los nombres, las descripciones, los precios, las direcciones, los identificadores, las sesiones y cualquier otro dato de una petición entran como parámetros, nunca como fragmentos SQL. Validar formato, longitud, rangos y permisos sigue siendo necesario, pero no sustituye a los parámetros.

Si hay que variar una parte estructural, como un filtro o un orden, elegir entre fragmentos literales y fijados por la aplicación. Nunca insertar directamente el nombre de una columna, una tabla o una condición que venga de un formulario, una URL o una fila de la base.

## Comprobaciones automáticas

- `npm run check:sql`: analiza el código de `src/` con TypeScript. Comprueba que las consultas preparadas se enlazan mediante `bind()` y que su estructura solo deriva de texto fijo. Admite alternativas fijas y ayudantes locales cuyos argumentos sean comprobables; rechaza ejecución cruda con `exec()` (no afecta a expresiones regulares).
- `node --test test/sql-policy.test.mjs`: comprueba que la propia regla distingue los patrones admitidos de los rechazados.
- Tras `npm run build`, `node --test test/sql-form-regressions.test.mjs`: envía formularios a rutas reales con una base SQLite temporal y cuentas ficticias. Comprueba que apóstrofos y comillas se conservan literalmente en alta de tienda, producto, extra, recogida, ajustes y pedido a domicilio, y que los cambios tienen el alcance esperado.
- GitHub Actions ejecuta estas comprobaciones en push a `develop` y en los PR de `develop`, `staging` y `main`.

La comprobación estática está diseñada para los patrones de acceso D1 actuales de `src/`. No sustituye una revisión de rutas nuevas, adaptadores nuevos, cambios de permisos o una auditoría independiente. No ejecuta pruebas contra staging ni producción.

Referencia: [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).
