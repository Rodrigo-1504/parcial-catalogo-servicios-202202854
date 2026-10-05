# Harness de pruebas

## Preparación y límites

- Runtime probado: Node.js 22.22.3 y PostgreSQL 16; el proyecto declara Node.js 20 o superior.
- Iniciar o disponer de PostgreSQL de prueba y crear `catalogo_test` (o definir `POSTGRES_TEST_DB` con un nombre terminado en `_test`).
- Configurar `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER` y `POSTGRES_PASSWORD` para esa instancia. Con las variables por defecto, Jest usa host `localhost`, puerto `5432`, usuario/contraseña `catalogo` y base `catalogo_test`.
- Ejecutar `npm install` y después `npm test`. Jest aplica las migraciones idempotentes a la base `_test`; no elimina la base ni hace `TRUNCATE`.
- En el entorno de validación de esta iteración se usó PostgreSQL 16 desechable, sin volumen: `POSTGRES_PORT=54329 npm test`.
- La limpieza está acotada a códigos/IDs generados para cada test; la importación elimina solo las filas `SE.%` de la base de prueba.
- No leer ni publicar `.env` reales; no alterar `data/CatalogoServicios.xlsx`; no ejecutar operaciones destructivas fuera de una BD de prueba.

## Ciclo 3: Pruebas Automatizadas

**Tarea:** Implementar P01–P12 automatizadas en cinco archivos Jest.

**Estado inicial reportado:** Se había actualizado `package.json`, pero faltaban las suites de integración. Control ejecutado: `npm test` → 0 tests encontrados. La carpeta `tests/` estaba presente; no se atribuye el fallo a que la carpeta no existiera.

**Cambio de esta iteración:** Configuración Jest, guardia para BD `_test`, fixtures HTTP/SQL aislados y cinco suites: auth, organización, importación, catálogo y persistencia.

**Primera ejecución completa:** 9 aprobados, 3 fallidos. P06/P07 encontraban 45 N2 y P08 dos mapeos normalizados; el importador omitía `SE.12.3` porque su fila no contenía N1.

**Corrección:** Resolver el N1 de la fila 101 a partir del prefijo explícito `SE.12` del código `SE.12.3`, sin propagar valores de una celda combinada. Se conservan código original, código normalizado y evidencia del conflicto SE.12.

**Nueva ejecución:** `POSTGRES_PORT=54329 npm test` → ✓ 5 suites y 12 tests aprobados contra PostgreSQL 16 efímero.

**P12 y límite:** El test confirma que una fila sigue disponible desde una conexión nueva al mismo servidor PostgreSQL. No reinicia contenedor ni valida que un volumen Docker sobreviva a `down`/`up`; este checkout no contiene `Dockerfile` ni `compose.yaml`, por lo que esa parte debe verificarse cuando se restaure el harness Docker.

**Commit:** Pendiente. No se creó commit en esta sesión y no se inventa SHA ni mensaje.
