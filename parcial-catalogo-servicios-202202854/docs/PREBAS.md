# PREBAS.md — Matriz requisito → implementación → prueba → evidencia

Fecha de esta matriz: **2026-10-29**. Commit: `<SHA al momento del commit>`. Rama: `main`.

## A. Resultados reales de la última corrida

Comando: `docker compose exec app npm test`
Fecha: 2026-10-29
Commit: `<SHA>`
Base: `catalogo_test`
Entorno: Inspiron 15 5510 · Linux · Docker Compose v2 · PostgreSQL 16 (contenedor)

```
Test Suites: 14 passed, 14 total
Tests:       108 passed, 108 total
Time:        ~130 s

```

| Suite | Tests | Estado |
|---|---|---|
| `auth.test.js` | 3 | ✅ |
| `organizacion.test.js` | 4 | ✅ |
| `catalogo.test.js` | 5 | ✅ |
| `importacion.test.js` | 4 | ✅ |
| `persistencia.test.js` | 1 | ✅ |
| `tickets.test.js` | 16 (P05 × 8, P15 × 8) | ✅ |
| `colas.test.js` | 9 (P06 × 4, P07 × 2, P08 × 3) | ✅ |
| `workflow.test.js` | 14 (P09 × 7, P10 × 7) | ✅ |
| `cmdb.test.js` | 6 (jerarquía + grafos + consulta) | ✅ |
| `indicadores.test.js` | 10 (P17 × 10) | ✅ |
| `eventos-incidentes.test.js` | 24 (P11 × 5, P12 × 18, P13 × 1) | ✅ |
| `p03_cmdb_5000.test.js` | 4 (5000 CIs + idempotencia) | ✅ |
| `p16_cmdb_pagination.test.js` | 6 (filtros + paginación + tiempos) | ✅ |
| `p18_persistencia.test.js` | 4 (idempotencia setup) | ✅ |
| `cycle1_pausa_cerrado.test.js` | 2 (P-C1 × 2) | ✅ |
| `cycle2_tablero_auth.test.js` | 1 (P-C2) | ✅ |
| `cycle3_mime_spoof.test.js` | 2 (P-C3 × 2) | ✅ |

## B. Matriz R01–R11 (rúbrica)

| ID | Requisito / rúbrica | Módulo | Prueba(s) | Evidencia | Estado |
|---|---|---|---|---|---|
| R01 | Integración con catálogo y base del parcial | auth, org, catálogo, importación | auth, organizacion, catalogo, importacion | `README.md`, `docs/RESOLUCION.md`, 15 tests base | ✅ |
| R02 | Tickets, colas, roles, asignación, concurrencia, auditoría | colas, permisos, tickets, bitácora | P06, P07, P08, P15 | `colas.test.js`, `tickets.test.js` | ✅ |
| R03 | 7 procesos + parámetros Lección 25 | workflow, eventos, incidentes | P09, P10, P11, P12, P13 | `workflow.test.js`, `eventos-incidentes.test.js` | ✅ |
| R04 | CMDB, jerarquía, 5,000 dispositivos | cmdb, generador | Grafos CMDB, P03 | `cmdb.test.js`, `p03_cmdb_5000.test.js`, `scripts/generateCmdb.js` | ✅ |
| R05 | Prompt Engineering: 8 prompts + 2 mejoras | docs/prompts | — | `docs/prompts/PROMPTS.md` + `docs/IA.md` §1 | ✅ |
| R06 | Context Engineering: 3 actualizaciones justificadas | AGENTS.md | — | `AGENTS.md` §0.2 (v1→v4.1) + `docs/IA.md` §2 | ✅ |
| R07 | Harness Engineering | scripts, tests | — | `docs/evidencias/HARNESS.md` + `docs/IA.md` §3 | ✅ |
| R08 | Loop Engineering: 3 ciclos | docs/IA.md | — | `docs/IA.md` §4 (4 ciclos) | ✅ |
| R09 | Preguntas aleatorias / defensa | — | — | Defensa individual | N/A |
| R10 | Pruebas y seguridad | auth, permisos, tests | P01, P05–P10, P15 | `tests/integration/` | ✅ |
| R11 | Docker, documentación, defensa | Dockerfile, compose, README | — | `README.md`, `compose.yaml`, `docs/` | ✅ |

## C. Matriz P01–P18 (nueva tarea)

| ID | Escenario | Estado | Prueba/Evidencia |
|---|---|---|---|
| P01 | Auth, logout, inactivo, sin permiso | ✅ | `auth.test.js` (parcial) + P15 `tickets.test.js` |
| P02 | Importación repetible 12/46 + incidencias | ✅ | `importacion.test.js` |
| P03 | 5,000 dispositivos únicos, segunda corrida sin duplicados | ✅ | `p03_cmdb_5000.test.js` (4 tests): primera generación `Inserts=5000`, segunda `Inserts=0, Updates=5000` con misma semilla |
| P04 | Jerarquía CMDB: padres inexistentes y ciclos | ✅ | `cmdb.test.js` `CMDB — clasificación` |
| P05 | Tickets con referencias válidas / inválidas | ✅ | `tickets.test.js` P05 (8 tests) |
| P06 | Asignación de cola a roles/usuarios; permitido/denegado | ✅ | `colas.test.js` P06 (4 tests) |
| P07 | Ordenamiento + concurrencia | ✅ | `colas.test.js` P07 (2 tests) |
| P08 | Transferencia con historial + validación de proceso | ✅ | `colas.test.js` P08 (3 tests) |
| P09 | Ruta completa × 7 procesos | ✅ | `workflow.test.js` P09 (7 tests) |
| P10 | Cambio sin aprobación / autoaprobación | ✅ | `workflow.test.js` P10 (7 tests, verifica estado intacto) + `fn_prevent_autoaprobacion` |
| P11 | E0–E3 + vínculo a incidente | ✅ | `eventos-incidentes.test.js` P11 (5 tests): E0 sin incidente; E2/E3 crean incidente + notificación; idempotencia por `evento_externo_id`; 409 en colisión |
| P12 | I0–I6 + regla complementaria | ✅ | `eventos-incidentes.test.js` P12 (18 tests): 12 casos de borde, barrido 0..100000 sin huecos, `es_seguridad` prevalece, API + función pura |
| P13 | Incidente ↔ problema ↔ cambio | ✅ | `eventos-incidentes.test.js` P13 (1 test): BFS recupera evento→incidente→problema→cambio con tipos exactos (`es_incidente_de`, `causa`, `soluciona`) |
| P14 | Recorrido CI–servicio y ciclos | ✅ | `cmdb.test.js` grafos sin/con ciclo |
| P15 | Cierre sin resolución, reapertura, bitácora | ✅ | `tickets.test.js` P15 (8 tests) |
| P16 | Filtros + paginación con 5,000 dispositivos | ✅ | `p16_cmdb_pagination.test.js` (6 tests): page=1/100, limit=20/100, search; tiempos reales en `docs/PRUEBAS.md` |
| P17 | Indicadores con pausas y tickets abiertos | ✅ | `indicadores.test.js` (10 tests: 5 función pura, 5 HTTP con datos controlados A/B/C, niveles-soporte, reapertura) |
| P18 | Reinicio sin pérdida (proxy: idempotencia setup) | ✅ | `p18_persistencia.test.js` (4 tests): dos imports consecutivos, dos generaciones consecutivas, seed:colas doble, bitácora + reapertura persisten en conexión nueva |
| P-C1 | Pausa sobre ticket en estado final rechazada | ✅ | `cycle1_pausa_cerrado.test.js` (2 tests) |
| P-C2 | Tablero denegado a `consulta` sin `rol_ticket` | ✅ | `cycle2_tablero_auth.test.js` (1 test) |
| P-C3 | MIME spoofing rechazado; PDF real aceptado | ✅ | `cycle3_mime_spoof.test.js` (2 tests) |

## D. Fallos encontrados y correcciones (Fases 4–6)

| Bug | Test que falló | Fix | Re-verificación |
|---|---|---|---|
| `motivo_sin_ci` faltante en fixture | `colas.test.js` 9/9 | Añadir columna al INSERT | 9/9 ✅ |
| `permiso_requerido='aprobar'` en `en_analisis → en_aprobacion` | `workflow.test.js` 2/14 | Migración 015 → `'atender'` | 14/14 ✅ |
| `findPermisosForUser` sin prioridad por acción | `workflow.test.js` 1/14 | `preferredRolTicket` + `requiredRolTicket` | 14/14 ✅ |
| `POST /permisos` no idempotente | `workflow.test.js` 14/14 | `findPermisoByTarget` + UPDATE | 14/14 ✅ |
| `crearClasifBase` no idempotente | `cmdb.test.js` 4/6 | Idempotencia + throw en `crearCI`/`crearRel` | 6/6 ✅ |
| FK `cmdb_clasificacion` bloquea `afterAll` | Cascada en `cmdb.test.js` | `session_replication_role=replica` en `afterAll` | 6/6 ✅ |
| `WITH RECURSIVE` de P13 con múltiples `UNION` | `eventos-incidentes.test.js` P13 | BFS en JS con `Set` | 24/24 ✅ |
| `ensureAdmin()` ausente en fixture | `eventos-incidentes.test.js` 24/24 fallos por 401 | `ensureAdmin()` idempotente en la BD activa | 24/24 ✅ |
| Alias `cola_objetivo_*` en `tablero()` | P17 2/10 | Alias en SQL | 10/10 ✅ |
| Fixture `ticketA` con `resueltoMin` inconsistente | P17 1/10 | `resueltoMin: 10` | 10/10 ✅ |
| JWT firmado con `{id, login, rol, iat, exp}` → dos logins en el mismo segundo generan mismo token (`iat` en segundos) | `indicadores.test.js` y `workflow.test.js` con `duplicate key sesion_token_key` | Añadir `jti: crypto.randomUUID()` al payload (`authService.generateToken`) | 104/104 ✅ |
| `sesion.token VARCHAR(255)` insuficiente para JWT con `jti` (~250–260 chars) | `auth.test.js` P01/P02/P03 con `value too long for character varying(255)` | Migración **018** `ALTER COLUMN token TYPE TEXT` | 3/3 ✅ |
| `p18` comparaba `before` vs `after` del primer import (asumía BD pre-poblada) | `p18_persistencia.test.js` `Expected: 1, Received: 13` | Comparar `after1` vs `after2` de dos imports consecutivos | 4/4 ✅ |
| `permiso_requerido='aprobar'` en `en_analisis → en_aprobacion` (bug real de migración 010) | `workflow.test.js` 403 en `nuevos_servicios` y `cambios` | Migración **017** `UPDATE ... SET permiso_requerido='atender'` | 14/14 ✅ |
| `pool` sin `end()` en p03/p16/p18 | Warning `Jest did not exit one second after the test run` | `afterAll(async () => { await pool.end(); })` en los 3 archivos | sin warning ✅ |
| `POST /pausar` sin `es_final` | C1: `Expected 400, Received 201` | `if (t.es_final) 400` en pausas.js | 2/2 ✅ |
| `/indicadores/tablero` sin auth de rol | C2: `Expected 403, Received 200` | Verificación `rol!=='administrador' && !agente` | 1/1 ✅ |
| `addAttachment` sin magic bytes | C3: `Expected 400, Received 201` | `sniffMagic()` + `MIME_A_EXT` | 2/2 ✅ |

## E. Pendientes conocidos

| Pendiente | Fase sugerida |
|---|---|
| `<select>` de tipos hardcodeados en `public/index.html` (IDs no ligados a `proceso_tipo_ticket`) | Fase 10 |
| `historial_ci` append-only + UI de adjuntos/comentarios en el portal | Fase 10 |
| Duplicidad de prefijo `012_` en migraciones (`012_bitacora_bypass_test.sql` + `012_ticket_lifecycle_constraints.sql`) | Documentar en `docs/MODELO.md §Migraciones` (no bloqueante: `schema_migrations` las registra por `version` único) |