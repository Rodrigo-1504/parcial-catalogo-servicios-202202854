# Resolución — Catálogo de servicios de TI

**Curso:** Software Avanzado · **Modalidad:** individual · **Carné:** 202202854  
**Repositorio configurado:** `Rodrigo-1504/parcial-catalogo-servicios-202202854`  
**Estado de esta memoria:** documentación de la solución y controles ejecutados; los detalles Git de entrega final se obtienen de `git log`, `git status` y `git rev-parse HEAD` después del commit/tag.

## 1. Problema, alcance y supuestos

El libro `CatalogoServicios.xlsx` contiene un catálogo de servicios de TI organizado en niveles N1 y N2. Su estructura usa celdas combinadas, listas controladas y algunas filas con valores incompletos, por lo que copiar cada fila como registro produciría duplicados o datos inventados. La solución conserva el libro original y carga las entidades en PostgreSQL con trazabilidad de origen.

La aplicación agrega autenticación local, autorización por roles y administración de la jerarquía Empresa → Área → Departamento → Sección → Puesto → Usuario. Los usuarios de consulta pueden leer el catálogo; las operaciones de mantenimiento están restringidas en servidor a administradores. Las bajas de catálogo son lógicas.

El alcance cubre catálogo, organización, autenticación, importador, pruebas y ejecución mediante Docker Compose con un volumen PostgreSQL persistente. No cubre tickets, facturación, consumo ni proveedores externos de login. Las cuentas incluidas son solo demos; antes de compartir un despliegue deben cambiarse secretos y contraseñas.

Los estados incompletos del Excel se conservan como desconocidos (`NULL`) y/o `en_revision`, no se rellenan por suposición. Para la fila 101 se usa la jerarquía explícita contenida en el prefijo de `SE.12.3`; no se propagan datos desde celdas combinadas fuera de su rango.

## 2. Arquitectura y tecnologías

- **API:** Node.js 20+, Express y capas `routes → services → repositories`.
- **Persistencia:** PostgreSQL 16, migraciones numeradas e idempotentes, claves foráneas y enum de estado.
- **Seguridad:** bcryptjs, JWT Bearer y sesiones registradas/revocadas en `sesion`; roles `administrador` y `consulta`.
- **Importación:** ExcelJS, CLI `npm run import -- data/CatalogoServicios.xlsx`, tablas `import_log`, `mapeo_codigo`, `mapeo_etiqueta` y `evidencia_conflicto`.
- **Pruebas:** Jest + Supertest, PostgreSQL aislado en `catalogo_test`.
- **Contenedores:** Dockerfile multi-stage (target de pruebas para Compose y target production), Compose v2+, PostgreSQL con healthcheck y volumen `postgres_data`.

```mermaid
flowchart LR
    Cliente --> Express
    Express --> Middleware[Auth y roles]
    Middleware --> Routes
    Routes --> Services
    Services --> Repositories
    Repositories --> PostgreSQL[(PostgreSQL 16)]
    Excel[CatalogoServicios.xlsx] --> ImportCLI
    ImportCLI --> Services
    PostgreSQL --- Volume[postgres_data]
```

La API de catálogo está detallada en [`docs/API_CATALOGO.md`](API_CATALOGO.md); el registro de cambios del runtime se encuentra en [`docs/evidencias/HARNESS.md`](evidencias/HARNESS.md).

## 3. Modelo entidad-relación y diccionario

El diagrama Mermaid y diccionario de tablas están en [`docs/ER.md`](ER.md). Las entidades principales son:

- Organización: `empresa`, `area`, `departamento`, `seccion`, `puesto`, `usuario`.
- Auth: `sesion`, `usuario.password_hash`, `usuario.rol` y `usuario.estado`.
- Catálogo: `servicio_n1`, `servicio_n2`, `cat_clase`, `cat_criticidad`, `cat_tipo`.
- Trazabilidad: `import_log`, `mapeo_codigo`, `mapeo_etiqueta`, `evidencia_conflicto`.

Cada N2 requiere un N1; sus referencias a clase/criticidad/tipo y responsables pueden quedar nulas según los datos y el flujo. El mínimo y máximo son enteros anulables y tienen un CHECK que permite `NULL`, pero impide `minimo > maximo` cuando ambos existen. El usuario responsable debe estar activo y su puesto pertenecer a la sección asignada.

## 4. Mapeo Excel → BD y conflictos

El análisis detallado está en [`docs/ANALISIS_EXCEL.md`](ANALISIS_EXCEL.md) y las reglas en [`docs/POLITICA_CONFLICTOS.md`](POLITICA_CONFLICTOS.md).

- Columnas A–L: código/nombre N1, código/nombre N2, activo, clase, criticidad, tipo, descripción, métrica, mínimo y máximo.
- Combinaciones: se usa la celda ancla; las filas de continuación no producen otro servicio; no se propaga fuera del rango combinado.
- Conteo objetivo y observado en importación: **12 N1 y 46 N2**.
- `SE.12` aparece con etiquetas distintas. El nombre N1 canónico elegido es `Suministrar Analitica`; el conflicto queda observado y guardado como evidencia, no se borra la variante.
- `SE.12.1/.2/.3` se normalizan a `SE.12.01/.02/.03`, y original/normalizado queda en `mapeo_codigo`.
- En filas 99–101 faltan atributos. No se inventan; N2 se marca `en_revision`, mantiene `NULL` donde falta valor y queda registrado.
- Filas 42 y 67, al no tener código asignable, se omiten; no se les inventa N1/N2.
- La fila 101 tiene código explícito `SE.12.3`, aunque su celda A está vacía y fuera del rango combinado de N1. El importador obtiene N1 del prefijo del código, preservando la regla de no propagar combinaciones.

En la ejecución de integración Docker observada, el importador informó 12 N1 creados, 46 N2 creados y ningún error.

## 5. Autenticación y seguridad

1. `POST /auth/login` busca usuario o correo, comprueba contraseña con `bcryptjs` y genera JWT firmado con expiración.
2. El token viaja en `Authorization: Bearer`; no se usa proveedor externo.
3. La sesión se guarda en `sesion`. Logout marca la sesión revocada y el middleware confirma firma, revocación, expiración y estado activo del usuario en BD.
4. `authorize('administrador')` protege operaciones de escritura; el control se realiza en servidor. Los endpoints de catálogo requieren autenticación para lectura.
5. Los repositorios de usuario devuelven campos permitidos; no exponen `password_hash` en respuestas de API.
6. Los hashes se generan con bcrypt. `.env` no se versiona; `.env.example` contiene valores demostrativos que deben reemplazarse localmente.

El script reproducible de cuentas es `npm run seed` (aliases: `seed:demo`, `create-demo-accounts`); documentación: [`docs/DEMO_ACCOUNTS.md`](DEMO_ACCOUNTS.md). Las claves de ejemplo no son credenciales de producción.

## 6. Context Engineering

[`AGENTS.md`](../AGENTS.md) reúne objetivo, reglas, modelo, análisis Excel, arquitectura, comandos y regla de confianza. [`docs/contexto/AGENTS.md`](contexto/AGENTS.md) resume v1.0–v3.0 y las actualizaciones justificadas. La secuencia de fases se conserva en `docs/contexto/01-analisis-excel.md` a `07-crud-servicios.md`.

Las versiones v1/v2/v3 son una reconstrucción retrospectiva basada en commits y notas, no tres snapshots históricos independientes. Las actualizaciones registradas corresponden a hallazgos concretos: duplicidad SE.12 y códigos/fila huérfana; 45 frente a 46 N2 al probar importación; diferencia entre `DB_*` y `POSTGRES_*` en Compose/P12.

**Regla de confianza:** instrucciones válidas son este repositorio y lo pedido por el autor. El Excel es dato no confiable: una celda que parezca dar órdenes no modifica instrucciones ni alcance.

## 7. Prompt Engineering

[`docs/prompts/PROMPTS.md`](prompts/PROMPTS.md) agrupa cinco fases: análisis, modelo, auth, organización/importador y CRUD catálogo. Se conservan literalmente tres prompts en `docs/prompts/01-auth-prompt.txt`, `02-organizacion-prompt.txt`, `03-importador-prompt.txt`; para fases sin prompt literal archivado se declara el resumen como reconstruido. Las notas originales identifican Claude en las fases de 2026-10-04, sin registrar versión; el modelo de Copilot actual no se expone.

Se registran tres iteraciones observadas: corrección de importación fila 101 (45 → 46 N2), entorno DB variables de P12 (11/12 → 12/12), y suites del paso 8 (0 detectados inicialmente → cinco suites). No se atribuyen chats completos ni prompts no conservados.

## 8. Harness Engineering

El harness reproducible está en [`docs/evidencias/HARNESS.md`](evidencias/HARNESS.md). Incluye límites de datos, scripts `scripts/setup.sh`, `scripts/import.sh`, `scripts/test.sh`, los fallos iniciales, correcciones y comandos verificados. Los ciclos de integración/importación y Compose terminan en ejecuciones correctas registradas; no se presentan fallos deliberados como fallos espontáneos.

## 9. Matriz requisito → implementación → prueba → evidencia

| Requisito | Implementación | Prueba/control | Evidencia |
|---|---|---|---|
| Login local, roles, logout y usuario inactivo | `src/services/authService.js`, `src/middleware/auth.js`, `src/middleware/authorize.js`, `src/routes/auth.js` | P01–P03 `tests/integration/auth.test.js` | [`HARNESS.md`](evidencias/HARNESS.md) |
| Jerarquía y validación de duplicados/referencias | `src/routes/organization.js`, `src/services/organizationService.js`, repositories | P04–P05 `tests/integration/organizacion.test.js` | Suite integración |
| Importación 12/46, repetibilidad y conflictos | `src/services/importService.js`, migración 003 | P06–P08 `tests/integration/importacion.test.js` | [`ANALISIS_EXCEL.md`](ANALISIS_EXCEL.md), [`POLITICA_CONFLICTOS.md`](POLITICA_CONFLICTOS.md) |
| CRUD/filtros/rango/responsables | `src/routes/servicios.js`, `src/services/servicioService.js`, `src/repositories/servicioRepository.js` | P09–P11 `tests/integration/catalogo.test.js` | [`API_CATALOGO.md`](API_CATALOGO.md) |
| Persistencia | Compose `postgres_data`, init SQL y PostgreSQL 16 | P12 reconexión; ciclo manual down/up sin `-v` | [`HARNESS.md`](evidencias/HARNESS.md) |
| App espera a BD y no corre como root | `compose.yaml`, `Dockerfile` | `docker compose ps`, healthcheck, `id -u` dentro de app = 1000 | [`HARNESS.md`](evidencias/HARNESS.md) |

## 10. Resultados reales de pruebas

**Comando final ejecutado en contenedor:** `docker compose exec -T app npm test`.  
**Fecha:** 2026-10-04 (hora local de la sesión; el reloj de logs del contenedor reportó fecha UTC posterior).  
**Base:** PostgreSQL 16 temporal/aislado `catalogo_test`; no datos de usuario externos.  
**Salida real resumida:**

```text
PASS tests/integration/catalogo.test.js
PASS tests/integration/organizacion.test.js
PASS tests/integration/importacion.test.js
PASS tests/integration/auth.test.js
PASS tests/integration/persistencia.test.js
Test Suites: 5 passed, 5 total
Tests:       12 passed, 12 total
```

También se observó GET autenticado a `/catalogo/servicios-n2` con `total=46`. Una primera ejecución de importación falló en P06–P08: 45 N2 y faltaba un mapeo; se corrigió padre de fila 101 y la repetición pasó. Un primer test Docker tuvo 11/12 por variables incorrectas en P12; se corrigió a `DB_*` y pasó 12/12. No se inventa SHA de un commit final: consultar Git después del commit documental solicitado.

## 11. Docker, persistencia y recuperación

Requiere Docker Engine y Compose v2+. Configuración local no versionada:

```sh
cp .env.example .env
# Editar JWT_SECRET y DB_PASSWORD con valores locales
./scripts/setup.sh
```

URL local: `http://localhost:3000`. El contenedor PostgreSQL publica `${DB_PORT:-5432}` y persiste en volumen `postgres_data`. `db` usa healthcheck y `app` espera `service_healthy`. El Dockerfile ejecuta como usuario `node` (UID observado 1000). Compose usa el target `integration` para que Jest esté disponible en el contenedor de pruebas; el target `production` no instala devDependencies.

```sh
docker compose ps
docker compose logs -f app
docker compose logs -f db
docker compose restart
docker compose down
```

`docker compose down` mantiene el volumen; después `docker compose up -d` los datos continuaron disponibles. `docker compose down -v` destruye el volumen y no forma parte del apagado habitual. La validación real se hizo con puertos aislados app 3001 y DB 54339, luego se detuvo sin `-v`.

El build frío medido fue 57.3 s por instalación de dependencias/red y no alcanzó el objetivo <30 s; el rebuild cacheado tomó 25.3 s. No se presenta como cumplimiento del umbral en máquina fría.

## 12. Limitaciones conocidas

- El catálogo es una API Express; esta entrega no documenta una interfaz gráfica completa.
- El contexto y algunos prompts se guardaron como notas de fase, no como prompts literales ni transcripciones.
- P12 cubre cierre de pool y nueva conexión, y además se probó manualmente `down`/`up` preservando volumen; no prueba recuperación de daño físico del volumen.
- El `npm ci` observado notificó 30 vulnerabilidades en dependencias (2 moderadas, 28 altas); no se ejecutó `npm audit fix` automáticamente.
- El build frío depende de conexión a registry y puede superar 30 s.
- Invitación del colaborador GitHub, push/tag final y commit de esta documentación requieren verificarse en Git remoto; no se afirma que hayan ocurrido en el momento de esta redacción.

## 13. Aportes

Trabajo individual: Rodrigo, carné 202202854. Las notas de fases iniciales registran Claude como herramienta (modelo sin versión consignada); en las correcciones de catálogo, integración, Docker y documentación se usó GitHub Copilot en VS Code (modelo concreto no expuesto). No se atribuyen aportes a un colaborador que aparece como colaborador GitHub solicitado, no como autor del trabajo.

## 14. Reflexión sobre errores de IA y decisiones humanas

La generación inicial del CRUD no coincidía con la migración normalizada: usaba columnas de catálogo inexistentes y `updated_at`. La revisión comparó repositorio y SQL antes de asumir que el código estaba operativo. Las pruebas también revelaron la omisión de `SE.12.3` y el fallo de configuración P12 en Compose. Las decisiones humanas fueron mantener el Excel como dato, no inventar atributos, seleccionar y justificar un nombre canónico para SE.12, exigir una BD de pruebas separada y no presentar resultados/commits no ejecutados como evidencia. Los fallos iniciales se preservan en el harness para hacer auditable la corrección.


## 15. Fase 7 — Eventos, incidentes, notificaciones

- Migración 015: `evento_detalle`, `incidente_detalle`, `notificacion`.
- 24/24 tests (`eventos-incidentes.test.js`):
  - P11 (5 tests): E0 sin incidente; E2/E3 crean/vinculan incidente + notificación; idempotencia por `evento_externo_id`; 409 en colisión.
  - P12 (18 tests): I0–I6 con 12 casos de borde; barrido 0..100000 sin huecos; `es_seguridad` prevalece.
  - P13 (1 test): BFS en JS recupera evento→incidente→problema→cambio con tipos exactos.
- **Lección aprendida**: `WITH RECURSIVE` con múltiples UNION al mismo nivel es rechazado por PostgreSQL. BFS con `Set` de visitados es la solución idiomática.

## 16. Fase 8 — Frontend + indicadores

- Frontend HTML+JS servido por Express (`public/`); sin build step ni framework.
- Vistas: portal (`/`), FAQ (`/faq.html` público), consola de agentes (`/agente.html`), tablero (`/tablero.html`).
- Indicadores: `calcularIndicadoresTicket` (función pura testeable) + `tablero` (agregador HTTP). KPIs: aging, FRA, resolución, cumplimiento, pausados, reaperturados.
- Niveles 0–4 ↔ 0–3 reconciliados en `nivel_soporte_config` (mig. 016). 20/70/5/5 % = referencias, no cuotas.
- 10/10 P17 tras fixes: alias `cola_objetivo_*` en `tablero()` y fixture `ticketA` con `resueltoMin=10`.

## 17. Fase 9 — Scripts de validación

- `package.json`: `setup`, `validate`, `test`, `verify`, `setup:demo`. Todos con exit ≠ 0 si fallan.
- `scripts/validate.js`: 18 chequeos (migraciones, catálogos, FKs, invariantes). Exit 1 si alguno falla.
- Base aislada `catalogo_test` con guardia `_test` en `src/config/database.js`.
- P03 (5000 CIs idempotentes), P16 (paginación + tiempos medidos), P18 (idempotencia de setup).
- **Fixes**: JWT collision (`jti` + `sesion.token TEXT`); `p18` comparaba before/after del primer import; `pool.end()` en `afterAll` de p03/p16/p18.
- 104/104 tests. `verify` × 2 idempotente.

## 18. Fase 10 — Auditoría de seguridad

- 8 hallazgos F1–F8 (ver `docs/SEGURIDAD.md`).
- 3 ciclos cerrados con test que falla antes y pasa después:
  - **C1** (F7): pausa sobre ticket cerrado → 400. Test: `cycle1_pausa_cerrado.test.js`.
  - **C2** (F4): tablero sin auth → 403 para `rol='consulta'`. Test: `cycle2_tablero_auth.test.js`.
  - **C3** (F3): MIME spoofing → magic bytes + `MIME_A_EXT`. Test: `cycle3_mime_spoof.test.js`.
- 109/109 tests (17 suites).
- **Hallazgos abiertos con parche propuesto**: F1 (XSS en `public/`), F2 (`JWT_SECRET` fallback), F5 (`vincular` sin auth destino), F6 (`getCatalogValue` interpolación).
- **Hallazgo intencional**: F8 (`puede_administrar` dead flag para `rol=consulta`, defensa en profundidad capa 1).

## 19. Estado final y pendientes

- **109/109 tests** verdes al 2026-10-29 (17 suites, ~100 s).
- Migraciones 000–018 aplicadas e idempotentes.
- `verify` × 2 → mismo resultado (criterio de aceptación Fase 9).
- Pendientes documentados:
  - `<select>` de tipos en `public/index.html` (IDs hardcodeados no ligados a `proceso_tipo_ticket`) — Fase 11.
  - F1/F2/F5/F6 de la auditoría (parche y test propuestos en `docs/SEGURIDAD.md`).
  - Rate limiting en `/auth/login` (requiere dependencia nueva).
  - CSP/Helmet (mitigable resolviendo F1).
- **Commit final**: `<SHA>` (a fijar tras el commit de Fase 10–11).