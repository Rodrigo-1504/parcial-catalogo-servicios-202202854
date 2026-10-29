# Harness de pruebas

## Preparación y límites

- El contexto principal es [`AGENTS.md`](../../AGENTS.md); la secuencia de versiones está en [`docs/contexto/AGENTS.md`](../contexto/AGENTS.md). Para analizar el libro y reglas de conflicto, leer [`docs/ANALISIS_EXCEL.md`](../ANALISIS_EXCEL.md) y [`docs/POLITICA_CONFLICTOS.md`](../POLITICA_CONFLICTOS.md). El contrato de rutas está en [`docs/API_CATALOGO.md`](../API_CATALOGO.md).
- Runtime probado: Node.js 22.22.3 y PostgreSQL 16; el proyecto declara Node.js 20 o superior.
- Copiar `.env.example` a `.env` y cambiar valores locales antes de arrancar. Con Compose, `scripts/init-db.sql` crea `catalogo_test` al inicializar `postgres_data` por primera vez. Sin Compose, iniciar PostgreSQL y crear una base de prueba terminada en `_test`.
- Configurar `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` o los aliases `POSTGRES_*` para esa instancia.
- Ejecutar `npm install` y después `npm test`. Jest aplica las migraciones idempotentes a la base `_test`; no elimina la base ni hace `TRUNCATE`.
- Comandos automatizados versionados: `./scripts/setup.sh` (build, levantar, migrar, seed, importar y asignar responsables); `./scripts/import.sh [ruta.xlsx]`; `./scripts/test.sh` (guarda `catalogo_test`, valida sufijo y no permite que sea igual a `DB_NAME`). Los scripts setup/import requieren la app Compose activa donde corresponda.
- Ejecución equivalente: `docker compose up --build -d`; `docker compose exec app npm run migrate`; `docker compose exec app npm run seed`; `docker compose exec app npm run import -- data/CatalogoServicios.xlsx`; `docker compose exec app npm run assign:responsables`; `docker compose exec app npm test`.
- En la validación previa a Docker se usó PostgreSQL 16 desechable, sin volumen: `POSTGRES_PORT=54329 npm test`.
- La limpieza está acotada a códigos/IDs generados para cada test; la importación elimina solo las filas `SE.%` de la base de prueba.
- No leer ni publicar `.env` reales; no alterar `data/CatalogoServicios.xlsx`; no ejecutar operaciones destructivas fuera de una BD de prueba.

## Ciclo 3: Pruebas Automatizadas

**Tarea:** Implementar P01–P12 automatizadas en cinco archivos Jest.

**Estado inicial reportado:** Se había actualizado `package.json`, pero faltaban las suites de integración. Control ejecutado: `npm test` → 0 tests encontrados. La carpeta `tests/` estaba presente; no se atribuye el fallo a que la carpeta no existiera.

**Cambio de esta iteración:** Configuración Jest, guardia para BD `_test`, fixtures HTTP/SQL aislados y cinco suites: auth, organización, importación, catálogo y persistencia.

**Primera ejecución completa:** 9 aprobados, 3 fallidos. P06/P07 encontraban 45 N2 y P08 dos mapeos normalizados; el importador omitía `SE.12.3` porque su fila no contenía N1.

**Corrección:** Resolver el N1 de la fila 101 a partir del prefijo explícito `SE.12` del código `SE.12.3`, sin propagar valores de una celda combinada. Se conservan código original, código normalizado y evidencia del conflicto SE.12.

**Nueva ejecución:** `POSTGRES_PORT=54329 npm test` → ✓ 5 suites y 12 tests aprobados contra PostgreSQL 16 efímero.

**P12 y límite:** El test Jest confirma que una fila sigue disponible desde una conexión nueva al mismo servidor PostgreSQL. La verificación del volumen se hace además con `docker compose down` seguido de `docker compose up -d` (sin `-v`) y una consulta posterior. `docker compose down -v` es destructivo y no forma parte del ciclo normal.

**Commit:** Pendiente. No se creó commit en esta sesión y no se inventa SHA ni mensaje.

## Ciclo 1: Corrección del catálogo paso 7

**Tarea:** Alinear CRUD/filtros del catálogo a la migración existente y al contrato N1/N2.
**Cambio inicial observado:** Los módulos nuevos consultaban `servicio_n2.clase`, `criticidad` y `tipo`, pero la migración define `clase_id`, `criticidad_id`, `tipo_id`; también referenciaban `updated_at`, columna que no existe. Los DTOs no aceptaban los nombres `codigo_n2`/`nombre_n2`.
**Control:** Inspección de `migrations/002_catalogo.sql`, `node --check` y ejecución posterior de las suites contra PostgreSQL 16.
**Resultado inicial:** El esquema mostraba incompatibilidad SQL; por tanto no se declaró CRUD operativo antes de corregirlo. No fue un fallo deliberadamente introducido para demostrar pruebas.
**Corrección:** JOIN a tablas de catálogos usando FK; conversión `activo/inactivo` al enum PostgreSQL; quitar escrituras a `updated_at`; traducir DTO y validar responsables/rango.
**Nueva ejecución:** `docker compose exec app npm test` → 5 suites, 12 tests aprobados; GET autenticado devolvió 46 servicios.
**Evidencia:** Archivos de esquema/rutas/servicio y salidas de prueba registradas en esta fase; no hay commit todavía para los cambios Docker/documentales locales.

## Ciclo 2: Importación completa en Compose

**Tarea:** Probar arranque limpio, importación y persistencia con el libro sin modificar.
**Cambio/control inicial:** El primer build intentó descargar BuildKit y falló por timeout de registry; el builder clásico construyó la imagen. Después las pruebas detectaron que la fila 101 (`SE.12.3`) producía 45 N2 porque A estaba vacía.
**Resultado inicial:** Fallo de entorno de build, seguido de 45 N2 en vez de 46; no se ocultaron esos fallos.
**Corrección:** Reintentar el build con builder clásico disponible; derivar el padre únicamente del prefijo explícito `SE.12` en el código N2 de fila 101, sin propagar celdas combinadas.
**Nueva ejecución:** Seed creó admin/consulta; importación informó 12 N1 y 46 N2 sin errores; asignación demo cubrió 3 servicios; GET autenticado devolvió 46. `down` (sin `-v`) y `up` conservaron los datos.
**Evidencia reproducible:** `scripts/setup.sh`, `scripts/import.sh`, `scripts/test.sh`; requisitos de entorno y salidas observadas arriba. No se creó commit/tag en esa ejecución.

## Ciclo 3: P12 y variables de conexión en Compose

**Tarea:** Ejecutar P01–P12 dentro del servicio `app` y comprobar persistencia.
**Cambio/control inicial:** `docker compose exec -T app npm test` ejecutó 12 tests; 11 pasaron y P12 falló al abrir una segunda conexión, porque ese test solo leía `POSTGRES_*`, no los `DB_*` configurados por Compose.
**Resultado inicial:** ✗ 1 fallo (P12). No fue un fallo deliberadamente inyectado.
**Corrección:** El test lee aliases `DB_*`/`POSTGRES_*`, cierra explícitamente el pool escritor antes de abrir otra conexión y la preparación impide que la base de pruebas sea igual a `DB_NAME`.
**Nueva ejecución:** `docker compose exec -T app npm test` → ✓ 5 suites y 12 tests aprobados.
**Control de volumen:** `docker compose down` (sin `-v`), `docker compose up -d`, login y GET de catálogo → `total=46`; nueva ejecución del test: 12/12.
**Evidencia:** salida real de los comandos en la sesión del 2026-10-04; instrucciones equivalentes en `scripts/test.sh`. Commit/tag de esta documentación aún pendiente al momento de escribir este ciclo.

## Ciclo Docker y volumen

- Versiones observadas: Docker Engine/CLI 29.1.3 y Docker Compose v5.5.1; PostgreSQL 16; imagen de app `node:20-alpine`.
- `docker compose config --quiet`: correcto con variables de demostración locales.
- El primer intento de build falló al descargar BuildKit por timeout del registry. El builder clásico completó el build; la primera construcción tardó 57.3 s incluyendo `npm ci`, así que no se afirma el objetivo de menos de 30 s para un host sin caché. Una reconstrucción con caché tomó 25.3 s.
- `docker compose ps`: `db` healthy y `app` running. `id -u` dentro de `app` devolvió `1000` (`node`, no root).
- Migraciones: se aplicaron `000_init.sql` a `003_trazabilidad.sql` al arranque. El init de PostgreSQL creó también `catalogo_test` sin reemplazar las migraciones de aplicación.
- Seed e importación ejecutados en el contenedor: 2 cuentas demo; 12 N1 y 46 N2 importados; 3 asignaciones demo.
- GET autenticado a `/catalogo/servicios-n2`: `total=46`, `pagina=1`, `limite=20`.
- Después de `docker compose down` sin `-v` y `docker compose up -d`, el GET autenticado continuó devolviendo `total=46`; `docker compose exec app npm test` pasó las 5 suites y los 12 tests.
- La verificación usó un nombre de proyecto y puertos locales aislados (`catalogo-compose-verify`, host app 3001/DB 54339), para no interferir con otros stacks. Se detiene con `docker compose down` y se conserva el volumen de esa verificación; no se ejecuta `down -v`.

## Sesión 2026-10-29 — Fases 4–6 verificadas

**Commit:** `<SHA al momento del commit>` · **Rama:** main

### Comandos ejecutados

```bash
docker compose up --build -d
docker compose exec app npm run migrate
docker compose exec -e POSTGRES_TEST_DB=catalogo_test app npm run migrate
docker compose exec app npm run seed
docker compose exec -e POSTGRES_TEST_DB=catalogo_test app npm run seed
docker compose exec app npm run seed:colas
docker compose exec app npm run import -- data/CatalogoServicios.xlsx
docker compose exec app npm test
```

### 2026-10-29 — Fase 7 (P11, P12, P13) verificada

**Commit:** `<SHA>` · **Rama:** main

#### Comandos ejecutados

```bash
docker compose up --build -d
docker compose exec app npm run migrate
docker compose exec app npm run seed
docker compose exec app npm run seed:colas
docker compose exec app npm test -- tests/integration/eventos-incidentes.test.js
```


### 2026-10-29 — Fase 8 (frontend + P17) verificada

**Commit:** `<SHA>` · **Rama:** main

```bash
docker compose up --build -d
docker compose exec app npm run migrate        # aplica 016
docker compose exec app npm run seed
docker compose exec app npm run seed:colas
docker compose exec app npm test -- tests/integration/indicadores.test.js
```