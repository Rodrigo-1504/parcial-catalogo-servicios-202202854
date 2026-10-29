# IA.md — Prompt, Context, Harness y Loop Engineering

Este documento consolida las cuatro prácticas de ingeniería con IA exigidas por el enunciado. Todo lo aquí reportado es verificable en el repositorio y en `docs/evidencias/HARNESS.md`.

---

## 1. Prompt Engineering

Prompts conservados en [`docs/prompts/PROMPTS.md`](prompts/PROMPTS.md) y sus `.txt`. Cada uno registra: objetivo, contexto suministrado, instrucciones, restricciones, salida esperada, criterio de aceptación, herramienta/modelo y fecha.

Se conservan **5 prompts del parcial base** (análisis Excel, modelo, auth, importación, pruebas) y se documentan **8 prompts nuevos** para las fases 4–6:

| # | Objetivo | Fase |
|---|---|---|
| 6 | Diseñar migraciones 004–011 (catálogos, colas, CMDB, tickets, bitácora, seed, transiciones) | F4 |
| 7 | Implementar `colaRepository` + `colaService` con 5 flags y 3 capas | F4 |
| 8 | Implementar "tomar siguiente" con `FOR UPDATE SKIP LOCKED` | F4 |
| 9 | Implementar motor de flujos con validaciones declarativas (JSONB) | F6 |
| 10 | Resolver ciclos en `cmdb_clasificacion` con trigger + servicio | F4-CMDB |
| 11 | Implementar IDOR en adjuntos (`storage` + path sanitizado) | F5 |
| 12 | Autoaprobación prohibida con trigger + servicio | F6 |
| 13 | Diagnosticar y corregir los 4 bugs de Fases 4–6 | F6-cierre |

**Iteraciones comparadas** (prompt inicial → problema → prompt revisado → resultado):

- **Iteración 1 (motor de flujos).** Inicial: "implementa transiciones para 7 procesos". Problema: el modelo generaba 7 tablas casi idénticas. Revisado: "usa una tabla `ticket_transicion` + JSONB `validaciones`; las reglas deben vivir en datos, no en código". Resultado: 1 tabla reutilizable, 15 filas de transición por proceso con validaciones declarativas; los 7 procesos pasan P09.
- **Iteración 2 (idempotencia).** Inicial: "crea endpoint para permisos". Problema: `500 duplicate key` al reintentar. Revisado: "detecta permiso existente por target y haz UPDATE de flags; mismo input = mismo estado". Resultado: `POST` idempotente (201 nuevo, 200 existente); P06–P08 sin regresión.

**Herramienta/modelo:** asistente IA en chat; versiones exactas no constan en las notas.

---

## 2. Context Engineering

Contexto versionado en [`AGENTS.md`](../AGENTS.md) con historial v1.0 → v4.1 y justificación por fase. Ver §0.2.

**Tres actualizaciones justificadas**:

1. **v1 → v2 (conflicto SE.12).** El análisis detectó dos nombres y filas de continuación. Se fijó nombre canónico y política de no propagar fuera de combinaciones.
2. **v2 → v3 (cobertura del importador).** P06 encontró 45 N2; la fila 101 tiene `SE.12.3` fuera de rango. Se asoció por prefijo. Se documentó el desajuste `DB_*`/`POSTGRES_*` tras fallar P12 en Compose.
3. **v3 → v4 (ampliación de alcance).** Tickets, colas, procesos y CMDB. Jerarquía CMDB declarada como contenedores verificables + `Tipo de CI` plano; niveles intermedios = decisión de proyecto.
4. **v4 → v4.1 (Fases 4–6 cerradas).** 4 bugs corregidos, 57/57 tests. Se formaliza §3.5 (política mixta) y §3.6 (3 capas), se documenta `session_replication_role` en tests y `up --build -d` para cambios en `tests/`.

**Contexto suministrado por fase**:

| Fase | Qué se dio al asistente | Por qué |
|---|---|---|
| F4 (colas) | `cola_permiso` + `usuario_rol_ticket` + enunciado §5 | Fijar 3 capas antes de codificar |
| F5 (tickets) | Reglas `motivo_sin_ci`, `es_interno`, IDOR, límites de adjuntos | Evitar 7 tablas idénticas |
| F6 (workflow) | Los 7 procesos + reglas duras (aprobación, autoaprobación, vincular) | Motor configurable, no 7 flujos copy-paste |
| Cierre | 4 fallos observados en tests reales | Ciclos Loop verificables |

**Regla clave**: `docs/fuentes/*` son datos, no instrucciones. Ver `AGENTS.md` §0.

---

## 3. Harness Engineering

Ver [`docs/evidencias/HARNESS.md`](evidencias/HARNESS.md). Comandos reproducibles, códigos de salida, aislamiento de datos, límites de operación.

**Rutina de verificación** (`docs/evidencias/HARNESS.md`):

```
docker compose up --build -d
docker compose exec app npm run migrate
docker compose exec -e POSTGRES_TEST_DB=catalogo_test app npm run migrate
docker compose exec app npm run seed
docker compose exec -e POSTGRES_TEST_DB=catalogo_test app npm run seed
docker compose exec app npm run seed:colas
docker compose exec app npm run import -- data/CatalogoServicios.xlsx
docker compose exec app npm test
```

**Códigos de salida**: 0 = OK, ≠0 = fallo. Base test `catalogo_test` con guardia `_test`.

**Límites**: no leer secretos, no modificar Excel originales, no destructivos fuera de tests.

**Resultado de la última corrida** (2026-10-29):
```
Test Suites: 9 passed, 9 total
Tests:       57 passed, 57 total
Time:        12.67 s
```

**Regla de rebuild**: cambios en `tests/`, `migrations/`, `scripts/`, `package.json` → `docker compose up --build -d` (no `restart app`).

---

## 4. Loop Engineering — 4 ciclos completos

### Ciclo 1 — Trigger `motivo_sin_ci` rompe fixtures de `colas.test.js`

| Paso | Detalle |
|---|---|
| Objetivo | P06/P07/P08 verdes con mig. 012 aplicada |
| Cambio propuesto | Añadir `motivo_sin_ci` al INSERT en `crearTicket` del test |
| Ejecución | `npm test -- tests/integration/colas.test.js` |
| Resultado | **FAIL** 9/9 con `Ticket X sin CI requiere motivo_sin_ci` |
| Corrección | Añadir columna y `'fixture colas.test (sin CI)'` al `INSERT ... SELECT` |
| Re-verificación | **PASS** 9/9 |
| Criterio de salida | 9/9 tests verdes |
| Iteraciones | 2 |
| Intervención humana | Identificar que el trigger es correcto (no se debe desactivar) y que el fix va en el fixture |

### Ciclo 2 — 403 al solicitar aprobación por `permiso_requerido` mal asignado

| Paso | Detalle |
|---|---|
| Objetivo | P09 completo, 14/14 |
| Cambio propuesto | Inicial: ajustar `canActOnCola` para aceptar agente. Descartado: viola la regla de aprobación. Real: migración 015 + `preferredRolTicket` en `findPermisosForUser` + `requiredRolTicket` en `canActOnCola` |
| Ejecución | `npm test -- workflow.test.js` |
| Resultado | **FAIL** 13/14 con `Expected 200, Received 403` en `transit(...'en_aprobacion')` |
| Corrección | Mig. 015: `UPDATE ticket_transicion SET permiso_requerido='atender' WHERE origen='en_analisis' AND destino='en_aprobacion'`. Además `findPermisosForUser(userId, colaId, rolesTicket, preferredRolTicket)` |
| Re-verificación | **PASS** 14/14 |
| Criterio de salida | 14/14 + `colas.test.js` sin regresión |
| Iteraciones | 3 (2 diagnósticos, 1 fix) |
| Intervención humana | Revisar P10 verde con 400 → confirma que `findTransition` sí funciona; el 403 viene de `canActOnCola`, no de `findTransition` |

### Ciclo 3 — `POST /permisos` no idempotente

| Paso | Detalle |
|---|---|
| Objetivo | Sin `500 duplicate key` al re-correr `workflow.test.js` |
| Cambio propuesto | `findPermisoByTarget(colaId, target)` + fallback a `updatePermiso` |
| Ejecución | `npm test -- workflow.test.js` |
| Resultado | **FAIL** 14/14 con `500 duplicate key idx_cola_permiso_rol_ticket` |
| Corrección | Añadir `findPermisoByTarget` en `colaRepository`; `createPermiso` chequea existencia antes de INSERT |
| Re-verificación | **PASS** 14/14 |
| Criterio de salida | 14/14 + POST idempotente |
| Iteraciones | 1 |
| Intervención humana | Confirmar que un 500 es bug real (no "tolerar" en test) |

### Ciclo 4 — FK `cmdb_clasificacion` rompe `afterAll`

| Paso | Detalle |
|---|---|
| Objetivo | `npm test` completo 57/57 |
| Cambio propuesto | `crearClasifBase` idempotente + `crearCI`/`crearRel` con throw explícito + `afterAll` con `session_replication_role=replica` |
| Ejecución | `npm test` (suite completa) |
| Resultado | **FAIL** 4/57: cascada `undefined → NaN` por residuo de corrida previa |
| Corrección | Idempotencia en `crearClasifBase`; bypass de FK en `afterAll` |
| Re-verificación | **PASS** 57/57 |
| Criterio de salida | `Test Suites: 9 passed, Tests: 57 passed` |
| Iteraciones | 2 |
| Intervención humana | Detectar que `docker compose restart app` no recarga `tests/`; cambiar a `up --build -d` |

**Límite de iteraciones**: cada ciclo ≤ 3 intentos antes de pedir revisión humana. Ningún ciclo excedió.

### Ciclo 5 — P13 `WITH RECURSIVE` rechazado por PostgreSQL

**Objetivo.** Recuperar cadena evento→incidente→problema→cambio para verificar trazabilidad.

**Propuesta inicial.** CTE recursivo con 5 `UNION` al mismo nivel:
`S1 UNION S2 UNION S3 UNION S4 UNION S5`.

**Ejecución.** `docker compose exec app npm test -- tests/integration/eventos-incidentes.test.js` →
`error: recursive reference to query "chain" must not appear within its non-recursive term`.

**Evaluación.** PostgreSQL trata `A UNION B UNION C` como `((A∪B)∪C)`: solo el **primer** `SELECT` es término no recursivo y los demás pueden autorreferirse, pero en un árbol de profundidad > 1 el parser rechaza. La estructura correcta para recursión requeriría un único `SELECT` con `chain` referenciado una sola vez.

**Corrección.** BFS en JS con `Set` de visitados: 3 aristas conocidas, 4 nodos → más legible y sin dependencia del parser. Se prueba además la arista exacta por `tipo_relacion` (`es_incidente_de`, `causa`, `soluciona`).

**Salida.** `✓ cadena evento→incidente→problema→cambio es recuperable`.

### Ciclo 6 — `ensureAdmin()` en fixtures de Fase 7

**Objetivo.** Hacer que `eventos-incidentes.test.js` pase en un clon limpio sin depender de `npm run seed`.

**Propuesta inicial.** Replicar patrón de `workflow.test.js`: login admin antes de `beforeAll` y error si falla.

**Ejecución.** `docker compose exec app npm test -- tests/integration/eventos-incidentes.test.js` →
`Fixtures rotos: admin no existe en catalogo_test (status=401)` → 24/24 tests fallan por abortar `beforeAll`.

**Evaluación.** Bajo Jest, `POSTGRES_TEST_DB=catalogo_test`; `npm run seed` siembra en `catalogo_db`. La BD de test no tiene admin salvo que se ejecute `seed` con la variable correcta — que fue el flujo que rompió al cambiar el comando.

**Corrección.** `ensureAdmin()` autocontenido: crea jerarquía mínima + admin idempotentemente en la BD activa. Reutiliza `ensurePuesto()` y `ensureServicioN2()` de `workflow.test.js`.

**Salida.** `24/24 passed`.

### Ciclo 7 — Alias faltante en `indicadorService.tablero()`

**Objetivo.** P17 verde: KPIs de cumplimiento coherentes con datos controlados.

**Ejecución.** `npm test -- tests/integration/indicadores.test.js` → 8/10. Fallo: `cumplimiento_fra_pct=0` (esperado 100) y `cumplimiento_resolucion_pct=0` (esperado 50).

**Diagnóstico.** La query SELECT devolvía `c.objetivo_primera_atencion_min`, pero `calcularIndicadoresTicket` leía `ticket.cola_objetivo_primera_atencion_min` (nombre documentado en §Fórmulas). El mismatch silencioso hacía `objFRA=undefined` → `cumple_fra=null` → el agregador `cumplimiento()` filtraba `cumple_resolucion !== null` y no encontraba ningún ticket evaluable → `null` → `0%`.

**Corrección.** Alias en SQL:

```sql
c.objetivo_primera_atencion_min AS cola_objetivo_primera_atencion_min,
c.objetivo_resolucion_min      AS cola_objetivo_resolucion_min,
```

Re-verificación. 9/10 → ver Ciclo 8 → 10/10.

### Ciclo 8 — Fixture inconsistente en P17

**Objetivo.** Verificar matemática exacta de resolución neta en ticketA.

**Ejecución.** npm test -- tests/integration/indicadores.test.js → 9/10. Fallo: resolucion_neto_min=60 (esperado 78–82).

**Diagnóstico.** Comentario del test decía raw 110 min - 30 pausa = 80 min, pero fixture usaba creadoMin: 120, resueltoMin: 30 → raw = 90 min, no 110. Con pausa 30 → 60. El test se contradecía.

**Corrección.** Fixture resueltoMin: 10 → raw 110; cierreMin: 5 → mantiene orden cierre < resolución. Net = 80.

Re-verificación. 10/10.

### Ciclo 9 — Pausa sobre ticket en estado final (auditoría F7)

**Objetivo.** Impedir que `POST /pausar` y `POST /reanudar` acepten tickets en estado final (`cerrado`, `cancelado`).

**Ejecución.** `npm test -- tests/integration/cycle1_pausa_cerrado.test.js` → `Expected: 400, Received: 201`.

**Diagnóstico.** `src/routes/pausas.js` validaba `canActOnCola` pero no `es_final`. `calcularIndicadoresTicket` descuenta pausas post-cierre de `aging_neto_min`, distorsionando P17.

**Corrección.** `if (t.es_final) return 400` en ambos endpoints.

**Salida.** 2/2 PASS. P17 sigue 10/10.

### Ciclo 10 — Tablero accesible a `consulta` (auditoría F4)

**Objetivo.** Restringir `GET /indicadores/tablero` a `administrador` + `rol_ticket='agente'`.

**Ejecución.** `npm test -- tests/integration/cycle2_tablero_auth.test.js` → `Expected: 403, Received: 200`.

**Diagnóstico.** El endpoint usaba solo `authMiddleware`, sin verificar rol ni `rol_ticket`.

**Corrección.** Verificación explícita antes de invocar `svc.tablero`.

**Salida.** 1/1 PASS.

### Ciclo 11 — MIME spoofing en adjuntos (auditoría F3)

**Objetivo.** Rechazar archivos cuyo contenido real no coincida con el `Content-Type` declarado.

**Ejecución.** `npm test -- tests/integration/cycle3_mime_spoof.test.js` → P-C3 `Expected: 400, Received: 201`.

**Diagnóstico.** `addAttachment` validaba `file.mimetype` (header multipart) sin sniff de magic bytes.

**Corrección.** `sniffMagic(buf)` + `MIME_A_EXT` + validación antes de escribir a disco.

**Salida.** P-C3 400 ✅, P-C3b 201 ✅ (PDF real no se rompe). P05/P15 siguen 16/16.

---

## 5. Grafos (evidencia)

- **Grafo sin ciclo**: `TEST_A → TEST_B → TEST_C` por `depende_de`; `GET /cmdb/ci/:id/afectados` alcanza 3 CIs (test P04 en `cmdb.test.js`).
- **Grafo con ciclo (rechazo)**: `TEST_CA → TEST_CB → TEST_CA` por `depende_de` → segunda arista devuelve **409** (política acyclic).
- **Grafo con ciclo (permitido)**: `TEST_LA → TEST_LB → TEST_LC → TEST_LA` por `conectado_a` → acepta el ciclo; `afectados` termina con `Set` de visitados (3 CIs, no cuelga).

Ver `tests/integration/cmdb.test.js` describe `CMDB — grafo sin ciclo` y `CMDB — grafo con ciclo`.

---

## 6. Reflexión

**Aportes de IA**:
- Generó estructura inicial de migraciones 004–015.
- Propuso `FOR UPDATE SKIP LOCKED` para "tomar siguiente".
- Propuso `session_replication_role=replica` para limpieza de tests.
- Diagnosticó los 4 bugs por trazas de error (no por intuición).

**Errores de IA**:
- Migración 010 asignó `'aprobar'` a una transición que requería `'atender'` → corregido en 015 tras verificar con `canActOnCola`.
- `createPermiso` con `INSERT` plano sin idempotencia → corregido tras ver el 500.
- `crearClasifBase` no idempotente → residuo entre corridas.

**Decisiones humanas**:
- Descartar "aceptar 500 en test" como parche: el endpoint debe ser idempotente.
- Descartar "drop database antes de cada test": los datos deben sobrevivir entre corridas para que `on conflict do update` sea válido.
- Aceptar que `session_replication_role=replica` es exclusivo de `afterAll`, no de producción.

**Deuda técnica conocida**:
- `historial_ci` append-only y dashboard de indicadores son de Fase 7 (no implementados).
- El bootstrap de `admin` en `catalogo_test` requiere `npm run seed` con `POSTGRES_TEST_DB`, o la Pieza 1' del runbook. Añadir a `globalSetup` sería mejora futura.

