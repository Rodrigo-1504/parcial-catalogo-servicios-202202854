# PRUEBAS.md — Matriz P01–P18 y resultados reales

**Fecha:** 2026-10-29 · **Commit:** `<SHA al commitear>` · **Rama:** main
**Entorno:** Inspiron 15 5510 · Linux · Docker Compose v2 · Node 20-alpine · PostgreSQL 16 (contenedor)
**Base de test:** `catalogo_test` (aislada, guardia `_test` en `src/config/database`)

## Ejecución

Todos los comandos se ejecutan **dentro del contenedor**:

```bash
docker compose up --build -d
docker compose exec app npm run setup       # migrar + seed + seed:colas + import + assign
docker compose exec app npm run validate    # exit ≠ 0 si falla
docker compose exec app npm run test        # suite completa
docker compose exec app npm run verify      # setup + validate + test en secuencia
```

**Aceptación**: ejecutar `npm run verify` dos veces seguidas da el mismo resultado (todos los scripts son idempotentes).

## Matriz P01–P18

| ID | Escenario | Comando específico | Entrada | Esperado | Obtenido | Fecha | Estado |
|---|---|---|---|---|---|---|---|
| **P01** | Auth: login válido/inválido, logout, inactivo, sin permiso | `npm test -- tests/integration/auth.test.js` | credenciales demo | 3/3 pass | 3/3 pass | 2026-10-29 | ✅ |
| **P02** | Importación repetible 12/46 + incidencias | `npm test -- tests/integration/importacion.test.js` | `data/CatalogoServicios.xlsx` | 4/4 pass, 12 N1, 46 N2 | 4/4 pass | 2026-10-29 | ✅ |
| **P03** | 5000 dispositivos únicos, segunda corrida sin duplicados | `npm test -- tests/integration/p03_cmdb_5000.test.js` | `SEED=42 CMDB_DEVICES=5000` | 4/4 pass, count=5000 en ambas corridas | 4/4 pass | 2026-10-29 | ✅ |
| **P04** | Jerarquía CMDB: padre inexistente y ciclo rechazados | `npm test -- tests/integration/cmdb.test.js` | fixtures jerarquía | 6/6 pass | 6/6 pass | 2026-10-29 | ✅ |
| **P05** | Ticket con refs válidas/inválidas | `npm test -- tests/integration/tickets.test.js` | payloads controlados | 8/8 pass | 8/8 pass | 2026-10-29 | ✅ |
| **P06** | Permisos de cola: rol/usuario, permitido/denegado | `npm test -- tests/integration/colas.test.js` | fixtures permisos | 4/4 pass | 4/4 pass | 2026-10-29 | ✅ |
| **P07** | Concurrencia: 2 agentes, solo uno toma el ticket | idem | 2 requests concurrentes | 1×200, 1×409 | 2/2 pass | 2026-10-29 | ✅ |
| **P08** | Transferencia entre colas + validación de proceso | idem | fixtures colas | 3/3 pass | 3/3 pass | 2026-10-29 | ✅ |
| **P09** | Ruta completa por proceso (7) | `npm test -- tests/integration/workflow.test.js` | fixtures por proceso | 7/7 pass | 7/7 pass | 2026-10-29 | ✅ |
| **P10** | Transición inválida por proceso: 400 sin cambio | idem | 7 procesos | 7/7 pass | 7/7 pass | 2026-10-29 | ✅ |
| **P11** | Eventos E0–E3 + idempotencia + notificación | `npm test -- tests/integration/eventos-incidentes.test.js` | fixtures eventos | 5/5 pass | 5/5 pass | 2026-10-29 | ✅ |
| **P12** | I0–I6 + regla complementaria + seguridad prevalece | idem | 12 casos de borde + barrido 0..100000 | 18/18 pass | 18/18 pass | 2026-10-29 | ✅ |
| **P13** | Cadena evento→incidente→problema→cambio | idem | BFS sobre relaciones | 1/1 pass | 1/1 pass | 2026-10-29 | ✅ |
| **P14** | Grafo CMDB sin/con ciclo + consulta completa | `npm test -- tests/integration/cmdb.test.js` | fixtures CMDB | incluido P04 | 6/6 pass | 2026-10-29 | ✅ |
| **P15** | Cierre sin resolución + reapertura + bitácora | `npm test -- tests/integration/tickets.test.js` | fixtures tickets | 8/8 pass | 8/8 pass | 2026-10-29 | ✅ |
| **P16** | Filtros + paginación con 5000 CIs + tiempos medidos | `npm test -- tests/integration/p16_cmdb_pagination.test.js` | 5000 CIs seed 42 | 6/6 pass | 6/6 pass | 2026-10-29 | ✅ |
| **P17** | Indicadores con pausas + abiertos + niveles 0–4 ↔ 0–3 | `npm test -- tests/integration/indicadores.test.js` | fixtures A/B/C controlados | 10/10 pass | 10/10 pass | 2026-10-29 | ✅ |
| **P18** | Idempotencia de setup + persistencia | `npm test -- tests/integration/p18_persistencia.test.js` | doble ejecución | 4/4 pass | 4/4 pass | 2026-10-29 | ✅ |
| **P-C1** | Pausa/reanudación sobre ticket en estado final | `npm test -- tests/integration/cycle1_pausa_cerrado.test.js` | ticket en `cerrado` | 400 en pausar y reanudar | 2/2 pass | 2026-10-29 | ✅ |
| **P-C2** | Tablero denegado a `rol='consulta'` sin `rol_ticket='agente'` | `npm test -- tests/integration/cycle2_tablero_auth.test.js` | usuario consulta puro | 403 en `/indicadores/tablero` | 1/1 pass | 2026-10-29 | ✅ |
| **P-C3** | MIME spoofing: rechaza `.exe` disfrazado de PDF; acepta PDF real | `npm test -- tests/integration/cycle3_mime_spoof.test.js` | bytes PE + PDF válido | 400 / 201 | 2/2 pass | 2026-10-29 | ✅ |

**Total**: 18/18 escenarios, **104/104 tests verdes** (14 suites) al 2026-10-29.

## P16 — Tiempos reales medidos

**⚠️ Los tiempos abajo deben ser copiados de la salida real de `npm test -- tests/integration/p16_cmdb_pagination.test.js`. No se inventan.**

Entorno de la corrida:
- Host: Inspiron 15 5510 · Linux
- Docker Compose v2
- Node 20-alpine (imagen `node:20-alpine`)
- PostgreSQL 16 en contenedor (`db` service)
- `catalogo_test` con 5000 CIs (`codigo LIKE 'GEN-42-%'`)
- Primera corrida de la sesión: 5000 CIs generados (34.5 s); `p03` reutilizó esos CIs (30.5 s)
- Total `npm test` (17 suites): **99.955 s**

Ejecución:
```bash
docker compose exec app npm test -- tests/integration/p16_cmdb_pagination.test.js
```

Salida esperada (formato):
```
=== P16 — tiempos medidos (ms) ===
  page=1 limit=20 sin filtro: avg=XX.Xms min=XX.Xms max=XX.Xms
  page=100 limit=20 sin filtro: avg=XX.Xms min=XX.Xms max=XX.Xms
  page=1 limit=100 sin filtro: avg=XX.Xms min=XX.Xms max=XX.Xms
  search por código: avg=XX.Xms min=XX.Xms max=XX.Xms
=== fin P16 ===
```
| Escenario | Página | Límite | Filtro | avg (ms) | min (ms) | max (ms) | Fecha | Commit |
|---|---|---|---|---|---|---|---|---|
| Sin filtro | 1 | 20 | — | 6.1 | 5.7 | 6.5 | 2026-10-29 | `<SHA>` |
| Página profunda | 100 | 20 | — | 14.0 | 13.4 | 14.7 | 2026-10-29 | `<SHA>` |
| Límite alto | 1 | 100 | — | 11.3 | 10.5 | 11.8 | 2026-10-29 | `<SHA>` |
| Búsqueda por código | 1 | 20 | `search=GEN-42-000100` | 13.9 | 13.1 | 14.9 | 2026-10-29 | `<SHA>` |

**Umbral de cordura (no SLA):** cada respuesta debe ser `< 2000 ms` (el test falla si lo excede).

## Reproducibilidad

Ejecutar `npm run verify` dos veces seguidas:

```bash
docker compose exec app npm run verify
docker compose exec app npm run verify
```

**Resultado esperado:** ambas corridas exit 0, mismo conteo de tests (**109**), sin duplicados en:
- `servicio_n1` (12), `servicio_n2` (46)
- `cmdb_ci` con `codigo LIKE 'GEN-42-%'` (5000)
- `cola` activa (7), `proceso` (7), `tipo_ticket` (6), `ticket_estado` (12)
- `faq_articulo` (7), `nivel_soporte_config` (5)

## Verificación manual de persistencia (P18)

Jest no puede reiniciar el contenedor. Verificación manual:

```bash
# 1) Contar filas antes del reinicio
docker compose exec db psql -U postgres -d catalogo_db -c "
  SELECT 'servicio_n1', COUNT(*) FROM servicio_n1
  UNION ALL SELECT 'servicio_n2', COUNT(*) FROM servicio_n2
  UNION ALL SELECT 'cmdb_ci', COUNT(*) FROM cmdb_ci
  UNION ALL SELECT 'ticket', COUNT(*) FROM ticket
  UNION ALL SELECT 'ticket_bitacora', COUNT(*) FROM ticket_bitacora;
"
# Anotar los valores

# 2) Reiniciar SIN eliminar volumen
docker compose restart app
docker compose exec app npm run validate

# 3) Contar de nuevo
docker compose exec db psql -U postgres -d catalogo_db -c "...misma query..."
# Esperado: mismos valores que el paso 1
```

## Entorno de pruebas aislado

- Base de test: `catalogo_test` (definida en `package.json` `test` script).
- Guardia: `src/config/database.js` aborta si el nombre no termina en `_test`.
- `scripts/init-db.sql` crea `catalogo_test` al inicializar `postgres_data` por primera vez.
- Los tests no hacen `TRUNCATE` ni `DROP` de la BD; cada `beforeAll`/`afterAll` limpia **solo sus filas** (por título `TEST-%` o por FKs del fixture).
- `session_replication_role = replica` solo dentro de `afterAll` de tests para bypass del trigger de bitácora inmutable, y se restablece en `finally`.

## Limitaciones conocidas

- **Primer run de P03/P16 puede tardar** por generación de 5000 CIs (una sola vez; luego idempotente).
- **Jest no reinicia contenedores**: P18 verifica idempotencia de setup; el reinicio real se verifica manualmente (§Verificación manual).
- **Umbral de 2 s en P16** es cordura, no SLA. Los tiempos reales quedan registrados arriba.
- **`<select>` de tipos en portal** con IDs hardcodeados → pendiente Fase 11.
- **Rate limiting en `/auth/login`** no implementado (requiere dependencia nueva).
- **Sin CSP / Helmet**: mitigable resolviendo F1 (XSS en `public/`).
- **Tiempos P16 varían entre corridas** (5–15 ms por consulta en el rango medido). Son mediciones reales de una máquina de escritorio; no son un SLA ni una promesa de performance. La tabla registra la corrida del commit taggeado.
```

---

## 8. Comandos de verificación (ejecutables en el contenedor)

```bash
# 1. Reconstruir la imagen (public/, src/, migrations/, scripts/ cambiaron)
docker compose up --build -d

# 2. Setup completo (idempotente)
docker compose exec app npm run setup

# 3. Validar integridad (exit ≠ 0 si falla)
docker compose exec app npm run validate

# 4. Suite completa
docker compose exec app npm test
# Esperado: Test Suites: 17 passed, Tests: 109 passed

# 4b. Tests de auditoría (Fase 10)
docker compose exec app npm test -- tests/integration/cycle1_pausa_cerrado.test.js
docker compose exec app npm test -- tests/integration/cycle2_tablero_auth.test.js
docker compose exec app npm test -- tests/integration/cycle3_mime_spoof.test.js
# Esperado: 2/2, 1/1, 2/2

# 5. Test específico de P03/P16/P18
docker compose exec app npm test -- tests/integration/p03_cmdb_5000.test.js
docker compose exec app npm test -- tests/integration/p16_cmdb_pagination.test.js
docker compose exec app npm test -- tests/integration/p18_persistencia.test.js

# 6. Reproducibilidad: ejecutar dos veces y comparar
docker compose exec app npm run verify
docker compose exec app npm run verify

# 7. Controles de secretos
grep -E '^(DB_PASSWORD|JWT_SECRET)=' .env.example | grep -v 'change-me' && echo "FAIL: valor real" || echo "OK: solo placeholders"
grep -q '^\.env$' .gitignore && echo "OK: .env en .gitignore" || echo "FAIL"
grep -q '^\.env$' .dockerignore && echo "OK: .env en .dockerignore" || echo "FAIL"
test ! -f .env && echo "OK: .env no en repo" || echo "WARN: .env local presente (gitignored)"
```

---

## 9. Cumplimiento del criterio

| Requisito Fase 9 | Implementación |
|---|---|
| Scripts ejecutables DENTRO del contenedor | `package.json` scripts: `setup`, `validate`, `test`, `verify`, `setup:demo`, `test:file` |
| Prep, migrar, importar, generar CMDB, probar, validar | `migrate`, `import`, `generate:cmdb`, `test`, `validate`, `setup`, `verify` |
| Exit code ≠ 0 si falla | `scripts/validate.js` `process.exit(1)`; `npm run test` retorna 1 si Jest falla; cadena `&&` en `setup`/`verify` |
| Base/esquema aislado | `POSTGRES_TEST_DB=catalogo_test` + guardia `_test` en `src/config/database`; `scripts/init-db.sql` crea la BD en primer arranque |
| No destruye conjunto de evaluación | `afterAll` limpia solo filas `TEST-%`; `session_replication_role = replica` se restaura en `finally`; `validate` es read-only |
| P01–P18 completas | P03, P16, P18 nuevos (antes pendientes); resto verificado en `docs/PRUEBAS.md` |
| docs/PRUEBAS.md con comando, entrada, esperado, obtenido, fecha, commit | Sección "Matriz P01–P18" con las 6 columnas + §P16 con tiempos reales (`<copiar>` de stdout) |
| Reportar tiempos reales de P16 sin inventar | Test imprime `avg/min/max` por escenario; doc tiene tabla con `<copiar>` |
| `.env.example` sin valores reales | `change-me-*` placeholders (verificar con `grep`) |
| `.env` en `.gitignore` | Verificado; sugerido `!.env.example` explícito |
| `.env` en `.dockerignore` | Verificado; NO excluir `tests/`, `migrations/`, `scripts/`, `data/`, `public/`, `docs/`, `src/` |
| Ejecutar dos veces da mismo resultado | `setup`, `import`, `generate:cmdb`, `seed:colas` todos idempotentes; P18 verifica idempotencia; `verify` dos veces = misma salida |

## 10. Ciclos de auditoría (Fase 10)

Auditoría completa en [`docs/SEGURIDAD.md`](SEGURIDAD.md). Tres hallazgos resueltos con test anti-regresión:

| Ciclo | Hallazgo | Test | Antes | Después |
|---|---|---|---|---|
| **C1** | Pausa/reanudación aceptadas sobre ticket `cerrado` | `cycle1_pausa_cerrado.test.js` | 201 | 400 |
| **C2** | `/indicadores/tablero` accesible a `rol='consulta'` | `cycle2_tablero_auth.test.js` | 200 | 403 |
| **C3** | MIME spoofing en adjuntos (`.exe` disfrazado de PDF) | `cycle3_mime_spoof.test.js` | 201 | 400 |

**Hallazgos abiertos con parche propuesto** (ver `docs/SEGURIDAD.md` §Hallazgos abiertos): F1 (XSS en `public/`), F2 (`JWT_SECRET` fallback), F5 (`vincular` sin auth destino), F6 (`getCatalogValue` interpolación).

**Hallazgos intencionales** (documentados, sin parche): F8 (`puede_administrar` dead flag para `rol=consulta`, defensa en profundidad capa 1).

# PRUEBAS.md — Matriz P01–P18 y resultados reales

**Fecha:** 2026-10-29 · **Commit:** `<SHA>` · **Rama:** main
**Estado:** **17 suites, 109/109 tests verdes** (Fase 10 cerrada)
**Entorno:** Inspiron 15 5510 · Linux · Docker Compose v2 · Node 20-alpine · PostgreSQL 16 (contenedor)
**Base de test:** `catalogo_test` (aislada, guardia `_test` en `src/config/database`)