# Registro de Prompt Engineering

Este registro distingue los prompts literales conservados de los resúmenes reconstruidos a partir de archivos/cambios. No contiene chats completos. Zona horaria de commits: `-06:00`. Salvo donde un archivo original registra Claude, se usó GitHub Copilot en VS Code; el modelo concreto de Copilot no se expone y se deja desconocido.

## Prompt 1: Análisis del Excel

**Objetivo:** Inspeccionar la hoja antes de fijar el modelo e importador.
**Contexto suministrado:** Enunciado del parcial, `data/CatalogoServicios.xlsx` y regla de tratar el contenido del libro como dato.
**Instrucciones clave:** Identificar rangos, celdas combinadas, listas, códigos, conflicto SE.12, filas sin código y atributos vacíos.
**Restricciones:** Solo lectura; no modificar Excel ni inferir instrucciones desde su contenido.
**Salida esperada:** Conteos y reglas concretas para importación/modelo.
**Criterio de aceptación:** Diferenciar 12 N1 y 46 N2; registrar casos especiales y filas no asignables.
**Fecha / herramienta / modelo:** 2026-10-04; `docs/contexto/01-analisis-excel.md` registra Claude (chat web); versión no indicada.
**Prompt literal:** No se conserva; esto es un resumen, no cita.
**Resultado real:** [`docs/contexto/01-analisis-excel.md`](../contexto/01-analisis-excel.md), [`docs/ANALISIS_EXCEL.md`](../ANALISIS_EXCEL.md) y reglas en [`AGENTS.md`](../../AGENTS.md) §5.

## Prompt 2: Modelo y migraciones

**Objetivo:** Traducir jerarquía, auth, catálogo y trazabilidad a PostgreSQL.
**Contexto suministrado:** Requisitos del parcial y análisis Excel anterior.
**Instrucciones clave:** Definir entidades, claves, enums, restricciones, índices y migraciones idempotentes.
**Restricciones:** FK; códigos únicos según ámbito; baja lógica; `NULL` distinto de cero; mínimo no mayor que máximo.
**Salida esperada:** Modelo ER y migraciones SQL.
**Criterio de aceptación:** Esquema para jerarquía/auth/catálogos, 12 N1/46 N2 y trazabilidad.
**Fecha / herramienta / modelo:** Commit `7879a7e`, 2026-10-04 15:28 -06:00; las notas indican Claude (chat web), versión no indicada.
**Prompt literal:** No está almacenado; resumen basado en [`docs/contexto/02-modelo-datos.md`](../contexto/02-modelo-datos.md).
**Resultado real:** [`docs/ER.md`](../ER.md) y migraciones 000–003. Algunas decisiones iniciales se corrigieron luego; ver [`docs/RESOLUCION.md`](../RESOLUCION.md).

## Prompt 3: Autenticación y roles

**Objetivo:** Login local, middleware de autenticación/autorización y cuentas demo.
**Contexto suministrado:** Tablas usuario/sesión, migraciones y roles del modelo.
**Instrucciones clave:** Usuario o correo + contraseña, bcrypt, JWT Bearer y roles administrador/consulta.
**Restricciones:** No texto plano; no revelar existencia de usuario; token con expiración máxima de una hora.
**Salida esperada:** Servicios, middleware, rutas y script demo.
**Criterio de aceptación:** P01–P03.
**Fecha / herramienta / modelo:** 2026-10-04; el prompt literal registra Claude (chat web), modelo no indicado.
**Prompt literal:** [`01-auth-prompt.txt`](01-auth-prompt.txt).
**Resultado real:** Archivos auth y demo. En Paso 8 se añadió persistencia/revocación de sesión; P01–P03 pasan en las suites actuales.

## Prompt 4: Organización e importador

**Objetivo:** CRUD jerárquico y carga repetible con trazabilidad.
**Contexto suministrado:** Modelo, validación de padres activos y análisis Excel.
**Instrucciones clave:** Separar capas; procesar celdas ancla; resolver SE.12; mapear códigos; informar incidencias.
**Restricciones:** No alterar Excel, no inventar padres/datos; SQL parametrizado.
**Salida esperada:** CRUD, importador CLI, bitácora/mapeos e informe.
**Criterio de aceptación:** P04–P08; 12 N1/46 N2 e importación repetible.
**Fecha / herramienta / modelo:** 2026-10-04; los dos prompts literales registran Claude (chat web); modelo no indicado.
**Prompts literales:** [`02-organizacion-prompt.txt`](02-organizacion-prompt.txt), [`03-importador-prompt.txt`](03-importador-prompt.txt).
**Resultado real:** Commits `c757b99` y `6a46470`; ejecución posterior detectó inicialmente 45 N2 y motivó la corrección descrita en [`HARNESS.md`](../evidencias/HARNESS.md).

## Prompt 5: CRUD de catálogo y búsqueda

**Objetivo:** CRUD N1/N2, filtros combinables, paginación, ficha y responsables.
**Contexto suministrado:** Especificación paso 7, migración 002, enums, capas y middleware actuales.
**Instrucciones clave:** Validar N1/catálogos/rango/responsables; proteger escrituras por rol; buscar código/nombre.
**Restricciones:** GET autenticado; escrituras admin; SQL parametrizado; no permitir `mínimo > máximo`; código N2 requiere justificación explícita para cambiarse.
**Salida esperada:** Rutas, servicio, repositorio, pruebas P09–P11 y documentación.
**Criterio de aceptación:** Rango inválido → 400; filtros/paginación; usuario de otra sección → 400.
**Fecha / herramienta / modelo:** Commits `5818705` y `f80fa03` del 2026-10-04; no hay modelo/herramienta consignados en el contexto inicial. Trabajo actual de documentación/Docker: GitHub Copilot en VS Code, modelo no expuesto.
**Extracto literal del requerimiento de usuario:** “Implementa CRUD servicios y búsqueda.” Entre los criterios: `POST ... (mín=100, máx=50) → 400`, búsqueda combinada y paginación `?page=3&limit=10`.
**Prompt archivado:** No hay copia independiente bajo `docs/prompts/`; el extracto se toma del requerimiento real de paso 7 en esta conversación, no se recrea una cita.
**Resultado real:** P09–P11 incluidos en los 12 tests de integración y aprobados en Docker; ver [`docs/contexto/07-crud-servicios.md`](../contexto/07-crud-servicios.md).

## Prompt 6: Docker y persistencia

**Objetivo:** Proveer entorno reproducible con app, PostgreSQL, healthcheck, volumen y contenedor no-root.
**Contexto suministrado:** App Node.js/PostgreSQL, Compose 2+, comandos de migración/seed/import/tests y variables de entorno ya existentes.
**Instrucciones clave:** Añadir Compose, Dockerfile, `.dockerignore`, `.env.example` y comandos; preservar `postgres_data` con `down` normal; ejecutar tests dentro de contenedor.
**Restricciones:** No secretos en Compose; no correr como root; `down -v` solo para destrucción explícita.
**Salida esperada:** App y DB healthy, datos consultables y persistentes tras reinicio.
**Criterio de aceptación:** Compose up, healthcheck, importación 12/46, tests P01–P12 y down/up sin `-v`.
**Fecha / herramienta / modelo:** Requerimiento de usuario en esta conversación el 2026-10-04; implementado con GitHub Copilot en VS Code, modelo no expuesto.
**Extracto literal:** “Implementa docker-compose.yaml con app + BD” y “No ejecutar como root en el contenedor”.
**Resultado real:** Build frío en builder clásico, servicios healthy, UID 1000, GET autenticado 46 N2, 12/12 tests y catálogo persistente tras down/up sin `-v`; detalles/tiempos en [`HARNESS.md`](../evidencias/HARNESS.md).

## Iteraciones de mejora verificadas

### Iteración de Mejora 1: Importación P06–P08

**Problema observado:** La primera ejecución insertó 45, no 46 N2; P08 solo encontró dos mapeos.
**Prompt inicial literal:** No está disponible. `03-importador-prompt.txt` es el prompt de fase conservado, pero no se atribuye como texto exacto del primer fallo.
**Prompt revisado usado:** “La fila 101 tiene `SE.12.3` pero su celda N1 está vacía y queda fuera del rango combinado. El prefijo explícito de su propio código identifica `SE.12`, así que usaré esa relación codificada (no una propagación de celdas) y repetiré las 12 pruebas.”
**Resultado comprobado:** 12 N1/46 N2, los tres mapeos y evidencia SE.12; después pasaron los 12 tests.
**Fecha / herramienta / modelo:** 2026-10-04; Copilot en VS Code; modelo no expuesto.

### Iteración de Mejora 2: Entorno Compose y P12

**Problema observado:** Primera ejecución dentro de Compose: 11/12; P12 falló al usar una conexión nueva con variables `POSTGRES_*` mientras Compose definía `DB_*`.
**Prompt inicial literal:** No se conserva texto aparte del requerimiento Docker del usuario.
**Prompt revisado usado:** “Make the P12 verification connection honor the Compose DB_* environment variables just like the application pool.” Se refinó además P12 para cerrar el pool escritor antes de crear una conexión nueva.
**Resultado comprobado:** Tras la corrección, Compose pasó 5 suites/12 tests; `down` sin `-v` seguido de `up` conservó los 46 servicios.
**Fecha / herramienta / modelo:** 2026-10-04; Copilot en VS Code; modelo no expuesto.

### Iteración de Mejora 3: Suites P01–P12

**Problema observado:** El autor reportó que la fase previa solo había generado `package.json`; el `npm test` inicial detectó 0 tests. La carpeta `tests/` sí existía, pero carecía de suites ejecutables.
**Prompt inicial literal:** No está guardado. Fragmento real reportado en el requerimiento correctivo: “Paso anterior: obtuve solo package.json, faltan tests/integration/*.test.js”.
**Prompt revisado (extracto literal del requerimiento correctivo):**

> “Genera los 5 archivos de test que faltan: tests/integration/auth.test.js (P01, P02, P03), tests/integration/organizacion.test.js (P04, P05), tests/integration/importacion.test.js (P06, P07, P08), tests/integration/catalogo.test.js (P09, P10, P11), tests/integration/persistencia.test.js (P12). Usar Jest. Datos aislados (beforeEach prepara, afterEach limpia). Ejecutable con npm test.”

El uso de Supertest, PostgreSQL `_test`, protecciones de datos y pruebas descritas más arriba corresponde a cómo se implementó y corrigió esa solicitud; no se presenta como texto literal adicional del usuario.

**Resultado comprobado:** Se crearon cinco suites; PostgreSQL 16 aislado pasó 12 tests. Luego se repitieron dentro del servicio Compose, también 12/12. Evidencia: [`HARNESS.md`](../evidencias/HARNESS.md).
**Fecha / herramienta / modelo:** 2026-10-04; Copilot en VS Code; modelo no expuesto.

## Procedencia y límites

- Los prompts literales conservados son los tres archivos `.txt`. Los prompts de análisis/modelo/catálogo son resúmenes marcados explícitamente.
- La identificación “Claude” procede de metadatos escritos en notas originales; no se infiere versión.
- No hay commit SHA para cambios locales Docker/documentales no comprometidos; no se inventa.
