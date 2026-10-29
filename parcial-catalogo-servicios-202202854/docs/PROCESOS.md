# Procesos, colas, permisos y ciclo de vida de tickets

> Fuente de requisitos: enunciado de la nueva tarea 5–7 + Lección 25
> (`docs/fuentes/Service Desk.pptx.pdf`) + Lección 22 (`docs/fuentes/Transicion.pptx.pdf`).
> Decisiones de proyecto marcadas con **DP**.

## 1. Procesos y colas

Cada **proceso** agrupa un flujo de trabajo (7 en total). Cada **cola** pertenece a
**exactamente un proceso** (`cola.proceso_id NOT NULL`, migración 005). Un proceso
puede tener varias colas para distintos niveles de soporte o turnos.

| Proceso | Código | Cola por defecto | Nivel | Migración |
|---|---|---|---|---|
| Gestión de nuevos servicios | `nuevos_servicios` | `COLA-NUEVOS_SERVICIOS` | 1 | 009 |
| Gestión de cambios | `cambios` | `COLA-CAMBIOS` | 1 | 009 |
| Gestión de incidentes | `incidentes` | `COLA-INCIDENTES` | 1 | 009 |
| Gestión de eventos | `eventos` | `COLA-EVENTOS` | 1 | 009 |
| Gestión de problemas | `problemas` | `COLA-PROBLEMAS` | 1 | 009 |
| Gestión de accesos | `accesos` | `COLA-ACCESOS` | 1 | 009 |
| Gestión de servicios de tecnología | `servicios_tecnologia` | `COLA-SERVICIOS_TECNOLOGIA` | 1 | 009 |

### 1.1. Mapeo proceso ↔ tipo de ticket

Los tipos de ticket vienen de la diapositiva 14 de la Lección 25. El mapeo se
materializa en `proceso_tipo_ticket` (migración 004, seed en la misma migración).

| Proceso | Tipo por defecto | Subtipo | Fuente |
|---|---|---|---|
| `nuevos_servicios` | `requisicion_servicio` | `nuevo_servicio` | Enunciado 6 |
| `cambios` | `solicitud_cambio` | — | Lección 25, slide 14 |
| `incidentes` | `incidente` | — | Lección 25, slide 14 |
| `eventos` | `evento` | — | Lección 25, slide 14 |
| `problemas` | `problema` | — | Lección 25, slide 14 |
| `accesos` | `solicitud_acceso` | — | Lección 25, slide 14 |
| `servicios_tecnologia` | `requisicion_servicio` | `servicio_tecnologia` | Enunciado 6 |

**DP:** «nuevos servicios» se trata como subtipo de `requisicion_servicio`; «servicios
de tecnología» también, con subtipo propio, para distinguirlo de un incidente y de
la creación de un servicio nuevo.

## 2. Política de asignación: **MIXTA**

El sistema implementa una política **mixta**, configurable por cola:

- **Manual** — un agente autorizado ejecuta `POST /tickets/:id/asignar` para tomar un
  ticket específico.
- **Automática por reclamo** — un agente ejecuta `POST /agente/colas/:id/tomar`
  (Fase 4). El servidor selecciona **el siguiente ticket elegible** usando el orden
  determinista descrito en 3.
- **Coexistencia segura** — ambas vías usan la misma atomicidad (4), por lo que no
  hay doble asignación.
- **Reasignación por admin** — `POST /tickets/:id/asignar` con `{ usuario_id }`
  permite al administrador asignar a otro usuario.

El administrador puede forzar reasignación al **desactivar** una cola (9).

## 3. Orden determinista (automático)

`POST /agente/colas/:id/tomar` selecciona:

```sql
ORDER BY
  COALESCE(ticket_prioridad.orden, 999) ASC,   -- crítica=1 primero
  ticket.fecha_creacion ASC,                    -- más antiguo primero
  ticket.id ASC                                 -- desempate estable
```

Filtros de elegibilidad: `activo=true`, `responsable_id IS NULL`,
`estado IN ('nuevo','reabierto')`. Todo dentro de una sola transacción
con `FOR UPDATE SKIP LOCKED`.

**Sin azar, sin reloj del cliente**: la misma cola, con el mismo conjunto de
tickets, produce siempre la misma selección.

## 4. Concurrencia

| Operación | Técnica | Garantía |
|---|---|---|
| `POST /tickets/:id/asignar` | `UPDATE ticket SET responsable_id=$1 WHERE id=$2 AND responsable_id IS NULL RETURNING *` | Una sola sentencia atómica. Si otro agente ya asignó, `WHERE` falla → 0 filas → **409**. |
| `POST /agente/colas/:id/tomar` | `WITH next AS (SELECT … FOR UPDATE SKIP LOCKED) UPDATE … WHERE responsable_id IS NULL RETURNING *` | El `SKIP LOCKED` descarta filas ya bloqueadas por otra transacción. La `WHERE responsable_id IS NULL` es defensa en profundidad. |
| `POST /tickets/:id/atender` (sin asignación previa) | `UPDATE … SET responsable_id=…, estado_id=… WHERE id=…` | La transición de estado y la asignación ocurren en la misma operación; el estado debe ser `nuevo`/`reabierto`/`asignado`. |

**Prueba:** `tests/integration/colas.test.js → P07` lanza dos `POST /asignar`
concurrentes sobre el mismo ticket. Exactamente una respuesta es 200; la otra es
409. Se verifica además que solo hay **una** entrada `'asignado'` en
`ticket_bitacora`.

## 5. Modelo de permisos

La autorización se evalúa **en el servidor**, en tres capas.

### 5.1. Capa 1 — rol base (`usuario.rol`)

| Rol base | Escritura sobre tickets | CRUD colas/usuarios |
|---|---|---|
| `administrador` | Sí (bypass total) | Sí |
| `consulta` | **No, nunca**, aunque esté en `cola_permiso` | No |

> **Regla dura:** un usuario con `rol='consulta'` **no gana permisos por
> pertenecer a una cola**. `cola_permiso` no eleva el rol base.

### 5.2. Capa 2 — `rol_ticket` (operativo)

`usuario_rol_ticket` otorga capacidades operativas acotadas:

| `rol_ticket` | Habilita |
|---|---|
| `solicitante` | Crear y ver sus propios tickets |
| `agente` | `atender`, `transferir`, `escalar` (si además tiene `cola_permiso` con el flag) |
| `aprobador` | `aprobar` (si además tiene `cola_permiso` con el flag) |
| `observador` | Solo lectura |

Para que un usuario `rol='consulta'` pueda atender/transferir/escalar, necesita
**ambos**: `rol_ticket='agente'` **y** `cola_permiso.puede_atender` /
`puede_transferir` en la cola específica.

### 5.3. Capa 3 — `cola_permiso` (por cola)

Flags independientes: `puede_consultar`, `puede_atender`,
`puede_transferir`, `puede_aprobar`, `puede_administrar`.

El destino de un permiso es **uno de**:

- `rol` (base: `administrador` o `consulta`),
- `rol_ticket_id` (p. ej. `agente`),
- `usuario_id` (concesión específica).

**Precedencia de resolución** (`colaRepository.findPermisosForUser`):

1. `usuario_id` coincide → se usa.
2. `rol_ticket_id` coincide con alguno de los `rol_ticket` activos del usuario → se usa.
3. `rol` coincide con `usuario.rol` → se usa.
4. Sin coincidencia → **denegado**.

#### 5.3.1. Precisión de lectura (fix Fase 5)

La regla dura de 5.1 también aplica a la **lectura de contenido de tickets**, no
solo a la escritura. `ticketService.canView` aplica:

| Vía de acceso | ¿Puede ver el ticket? |
|---|---|
| `usuario.rol = 'administrador'` | Sí, siempre. |
| `usuario.id == ticket.solicitante_id` o `ticket.creador_id` | Sí. |
| `rol_ticket='agente'` **y** `cola_permiso.puede_consultar=true` en la cola del ticket | Sí. |
| Permiso específico `usuario_id` con `puede_consultar=true` | Sí. |
| Únicamente el grant heredado de `rol='consulta'` (fila sembrada por migración 009) | **No**. Se excluye explícitamente del permiso de lectura de tickets ajenos. |

**Motivo:** la migración 009 siembra `cola_permiso(rol='consulta', puede_consultar=true)`
en todas las colas para permitir al `consulta` ver *metadatos* de cola
(`GET /colas/:id`). Esa fila **no debe** otorgar acceso al *contenido* de tickets
ajenos. Sin este filtro, cualquier `rol='consulta'` podía listar y abrir cualquier
ticket del sistema (IDOR de lectura).

**Test:** `P05 — solicitante no ve tickets de otros solicitantes → 403`
(`tests/integration/tickets.test.js`).

### 5.4. Comentarios internos vs visibles

| Campo | Efecto |
|---|---|
| `ticket_comentario.es_interno = false` | Visible al solicitante, agentes y admin. |
| `ticket_comentario.es_interno = true` | **Solo** agentes (con `rol_ticket='agente'`) y admin. El solicitante no lo ve en `GET /tickets/:id/comentarios`. |

- **Creación**: `POST /tickets/:id/comentarios` con `{ contenido, es_interno }`.
  Si `es_interno=true` y el usuario no es agente ni admin → **403**.
- **Listado**: `GET /tickets/:id/comentarios` filtra automáticamente por
  `es_interno=false` si el usuario no es agente ni admin.

## 6. Ciclo de vida del ticket (Fase 5)

Estados base (migración 004) y transiciones por proceso (migraciones 010 y 012).

### 6.1. Estados

`nuevo` → `asignado` → `en_analisis` → `en_progreso` → `resuelto` → `cerrado`,
con `reabierto`, `en_espera`, `en_aprobacion`, `aprobado`, `rechazado`,
`cancelado` como ramas alternativas.

Estados finales (`ticket_estado.es_final=true`): `cerrado`, `cancelado`.

### 6.2. Operaciones

| Operación | Endpoint | Precondiciones | Efecto |
|---|---|---|---|
| **Crear** | `POST /tickets` | `titulo`, `descripcion`, `servicio_n2_id`, `cola_id`, `tipo_ticket_id`; CI o `motivo_sin_ci` | Estado `nuevo`; N1 derivado de N2; bitácora `'creado'`. |
| **Consultar** | `GET /tickets`, `GET /tickets/:id` | Autorización 5.3.1 | Devuelve comentarios (filtrados), adjuntos, CI, bitácora (solo agentes/admin). |
| **Clasificar** | `PUT /tickets/:id/clasificar` | `puede_administrar` o admin | Cambia `prioridad_id`, `impacto_id`, `urgencia_id`, `tipo_ticket_id`, `cola_id`. Recalcula `proceso_id` si cambia cola. Bitácora por campo. |
| **Asignar** | `POST /tickets/:id/asignar` | `puede_atender` (a sí mismo) o admin (a otro) | `responsable_id`, estado `asignado`, `fecha_primera_atencion`. Bitácora `'asignado'`. |
| **Atender** | `POST /tickets/:id/atender` | `puede_atender`; estado `nuevo`/`reabierto`/`asignado` | Estado `en_analisis`. Si no había responsable, se asigna a sí mismo. Bitácora `'atendido'`. |
| **Resolver** | `POST /tickets/:id/resolver` | `puede_atender`; `resolucion` no vacía | Estado `resuelto`, `fecha_resolucion`, `resolucion`. Bitácora `'resuelto'` ×2 (estado + resolución). |
| **Cerrar** | `POST /tickets/:id/cerrar` | Estado `resuelto` **y** `resolucion` no vacía; transición válida | Estado `cerrado`, `fecha_cierre`. Bitácora `'cerrado'`. |
| **Reabrir** | `POST /tickets/:id/reabrir` | Estado `cerrado`; `motivo` no vacío; solicitante/creador, agente o admin | Estado `reabierto`. Bitácora `'reabierto'` con `motivo`. |
| **Transferir** | `POST /agente/tickets/:id/transferir` | `puede_transferir` en origen, `puede_atender` en destino, mismo proceso | `cola_id`, `responsable_id=NULL`, estado `nuevo`. Bitácora `'transferido'` ×3 con `motivo`. |
| **Escalar** | `POST /tickets/:id/escalar` | `puede_transferir`; cola destino de nivel superior (`nivel_soporte > actual`); mismo proceso | Igual que transferir + validación de nivel. Bitácora `'escalado'` ×3. |
| **Vincular CI** | `POST /tickets/:id/ci` | Autorización 5.3.1 | `ticket_ci` activo; limpia `motivo_sin_ci`. Bitácora `'ci_vinculado'`. |
| **Desvincular CI** | `DELETE /tickets/:id/ci/:ciId` | Autorización 5.3.1 | `ticket_ci.activo=false`; si quedan 0 CIs, exige `motivo_sin_ci` (o lo setea a `'CI desvinculado'`). Bitácora `'ci_desvinculado'`. |

### 6.3. Reglas de validación en servidor

Antes de cualquier operación:

1. **Servicio N2** — `servicio_n2.estado ≠ 'inactivo'`; N1 derivado = `sn2.n1_id`.
2. **Solicitante** — `usuario.estado = 'activo'`. Solo admin o agente pueden crear
   tickets para otros solicitantes.
3. **Cola** — `cola.activo = true`; `tipo_ticket` compatible con `cola.proceso_id`
   (vía `proceso_tipo_ticket`).
4. **CI(s)** — cada `ci_id` existe y `activo = true`.
5. **Ticket sin CI** — `motivo_sin_ci` no vacío. Se valida en el servicio **y** con
   trigger `DEFERRABLE` en BD (migración 012).
6. **Transición de estado** — `ticket_transicion` debe existir para
   `(proceso_id, estado_origen, estado_destino)`.
7. **Proceso destino** en transferir/escalar — `cola_destino.proceso_id == ticket.proceso_id`.
8. **Escalar** — `cola_destino.nivel_soporte > cola_origen.nivel_soporte`.

Toda violación → **400** (o **409** si es conflicto de concurrencia).

### 6.4. Reglas de cierre y reapertura

- **Cierre sin resolución imposible**: `cerrar` rechaza con 400 si
  `ticket.resolucion` está vacío o si `estado_codigo ≠ 'resuelto'`.
- **Reapertura requiere motivo**: `reabrir` rechaza con 400 si `motivo` está vacío.
- **Reapertura permitida** a: solicitante, creador, agente de la cola o admin.
- **Reapertura desde** `cerrado` (no desde `cancelado`).

## 7. Bitácora, comentarios y adjuntos

### 7.1. Bitácora (`ticket_bitacora`)

Tabla **append-only** (trigger `fn_prevent_bitacora_modification`, migración 008).
`UPDATE` y `DELETE` lanzan `RAISE EXCEPTION`.

Cada operación escribe una o varias entradas con:

| Campo | Contenido |
|---|---|
| `ticket_id` | Ticket afectado. |
| `actor_id` | Usuario que ejecutó la acción. |
| `fecha` | Timestamp automático (`now()`). |
| `accion` | `creado`, `asignado`, `atendido`, `resuelto`, `cerrado`, `reabierto`, `transferido`, `escalado`, `clasificado`, `ci_vinculado`, `ci_desvinculado`, `adjunto`, `motivo_sin_ci_actualizado`. |
| `campo` | Columna modificada (`estado_id`, `responsable_id`, `cola_id`, `resolucion`, etc.). |
| `valor_anterior` | Valor antes del cambio. |
| `valor_nuevo` | Valor después del cambio. |
| `motivo` | Solo para `transferido`, `escalado`, `reabierto` (obligatorio) y `reasignado_desactivacion_cola`. |

### 7.2. Comentarios (`ticket_comentario`)

- Campo `es_interno` (bool) distingue nota interna de comentario visible.
- El listado filtra por `es_interno=false` para no-agentes.
- Solo agentes y admin pueden crear `es_interno=true`.
- **No** son append-only (a diferencia de la bitácora); se pueden editar/eliminar
  lógicamente con `activo=false` si en el futuro se requiere.

### 7.3. Adjuntos (`ticket_adjunto`)

- **Límite de tamaño**: `10 MB` (`MAX_FILE_BYTES`).
- **Tipos permitidos** (`ALLOWED_MIME`):
  `application/pdf`, `application/msword`,
  `application/vnd.openxmlformats-officedocument.wordprocessingml.document`,
  `application/vnd.ms-excel`,
  `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
  `image/png`, `image/jpeg`, `text/plain`, `text/csv`,
  `application/zip`, `application/x-zip-compressed`.
- **Almacenamiento**: `/app/storage/adjuntos/<ticket_id>/<uuid>-<sanitized>`,
  **fuera de la raíz pública**.
- **Checksum**: SHA-256 calculado al subir.
- **Descarga** (`GET /tickets/:id/adjuntos/:aid/download`):
  - Verifica `canView(user, ticket)` (5.3.1).
  - Verifica que `adjunto.ticket_id == :id` → **previene IDOR** (no basta con
    conocer el `adjunto.id`).
  - Verifica que `path.resolve(STORAGE_ROOT, ruta)` sigue dentro de
    `STORAGE_ROOT` (defensa contra path traversal).
  - Envía con `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`.

## 8. Transferencias y escalamiento

### 8.1. Transferir

`POST /agente/tickets/:id/transferir` con `{ cola_destino_id, motivo }`.

Validaciones:

1. Ticket existe, activo, no está en estado final.
2. `puede_transferir` en la cola **origen**.
3. `cola_destino` existe, activa, distinta.
4. **`cola_destino.proceso_id == ticket.proceso_id`** (validación del proceso destino).
5. `puede_atender` en la cola **destino**.

Efecto:

- `ticket.cola_id = destino`
- `ticket.responsable_id = NULL`
- `ticket.estado_id = 'nuevo'`
- Bitácora: 3 entradas `'transferido'` (cola, responsable, estado) con `motivo`.

**Procesos cruzados:** rechazados con **400**. Si el caso de uso lo requiere,
el administrador debe cerrar y crear un ticket nuevo del proceso correcto.

### 8.2. Escalar

`POST /tickets/:id/escalar` con `{ cola_destino_id, motivo }`.

Además de las validaciones de transferencia, exige:

- `cola_destino.nivel_soporte > cola_origen.nivel_soporte`.

Es decir, escalar es un tipo **particular** de transferencia con destino de
nivel superior. Un ticket no puede "escalar" a una cola del mismo nivel o inferior.

## 9. Desactivación de cola con tickets activos

`DELETE /admin/colas/:id` **no borra** ni deja huérfanos. Pasos:

1. Cuenta tickets con `activo=true` y `estado.es_final=false`.
2. Si hay 0 → desactiva directo.
3. Si hay >0 → exige `reasignar_a_cola_id` en el body.
4. Valida: la cola destino existe, está activa y **es del mismo proceso**.
5. Una sola transacción: `UPDATE ticket SET cola_id = destino WHERE cola_id = origen`,
   luego `UPDATE cola SET activo = false`.
6. Deja bitácora `'reasignado_desactivacion_cola'` por cada ticket movido.

Si el cliente intenta desactivar sin `reasignar_a_cola_id`, el servidor responde
**400** con el número de tickets afectados. **Nunca** se ejecuta borrado
silencioso.

## 10. Endpoints

### 10.1. Colas y permisos

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/colas` | cualquier auth | Lista colas |
| GET | `/colas/:id` | cualquier auth | Detalle + permisos |
| POST | `/admin/colas` | admin | Crear |
| PUT | `/admin/colas/:id` | admin | Editar |
| DELETE | `/admin/colas/:id` | admin | Desactivar (con `reasignar_a_cola_id`) |
| GET | `/admin/colas/:id/permisos` | admin | Listar permisos |
| POST | `/admin/colas/:id/permisos` | admin | Crear permiso (rol, rol_ticket_id o usuario_id) |
| PUT | `/admin/colas/:id/permisos/:pid` | admin | Actualizar flags |
| DELETE | `/admin/colas/:id/permisos/:pid` | admin | Eliminar permiso |
| POST | `/agente/colas/:id/tomar` | agente | Tomar siguiente (orden determinista) |

### 10.2. Tickets

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/tickets` | auth | Crear |
| GET | `/tickets` | auth | Listar (filtrado por visibilidad) |
| GET | `/tickets/:id` | auth + `canView` | Detalle completo |
| PUT | `/tickets/:id/clasificar` | `puede_administrar` | Clasificar |
| POST | `/tickets/:id/asignar` | `puede_atender` / admin | Asignar |
| POST | `/tickets/:id/atender` | `puede_atender` | Atender |
| POST | `/tickets/:id/resolver` | `puede_atender` | Resolver (requiere `resolucion`) |
| POST | `/tickets/:id/cerrar` | `puede_atender` | Cerrar (requiere `resuelto` + `resolucion`) |
| POST | `/tickets/:id/reabrir` | solicitante/creador/agente/admin | Reabrir (requiere `motivo`) |
| POST | `/agente/tickets/:id/transferir` | `puede_transferir` + `puede_atender` destino | Transferir |
| POST | `/tickets/:id/escalar` | `puede_transferir` + nivel superior | Escalar |

### 10.3. CI, comentarios y adjuntos

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/tickets/:id/ci` | `canView` + (solicitante/creador/agente/admin) | Vincular CI |
| DELETE | `/tickets/:id/ci/:ciId` | `canView` + (solicitante/creador/agente/admin) | Desvincular CI |
| POST | `/tickets/:id/comentarios` | `canView` | Crear comentario (`es_interno` solo agentes) |
| GET | `/tickets/:id/comentarios` | `canView` | Listar (filtrado por `es_interno`) |
| POST | `/tickets/:id/adjuntos` | `canView` | Subir adjunto (`multipart/form-data`) |
| GET | `/tickets/:id/adjuntos` | `canView` | Listar metadatos |
| GET | `/tickets/:id/adjuntos/:aid/download` | `canView` + `adjunto.ticket_id=:id` | Descargar (anti-IDOR) |

## 11. Filtros y búsqueda

`GET /tickets` acepta:

| Query param | Tipo | Efecto |
|---|---|---|
| `page` | int (≥1) | Paginación |
| `limit` | int (1–100) | Tamaño de página |
| `numero` | string | Búsqueda parcial en `ticket.numero` |
| `servicio_n2_id` | int | Filtra por servicio |
| `proceso_id` | int | Filtra por proceso |
| `cola_id` | int | Filtra por cola |
| `estado` | string | Código de estado (`nuevo`, `en_progreso`, …) |
| `prioridad` | string | Código de prioridad (`critica`, `alta`, …) |
| `responsable_id` | int | Filtra por responsable |
| `fecha_desde` | ISO date | `fecha_creacion >=` |
| `fecha_hasta` | ISO date | `fecha_creacion <=` |
| `search` | string | ILIKE en `titulo`, `descripcion`, `numero` |

**Visibilidad automática** (aplicada antes de los filtros):

- `administrador` → sin restricción.
- `agente` → propios + los de sus colas con `puede_consultar=true` (vía
  `rol_ticket_id` o `usuario_id`, **no** por `rol='consulta'` heredado).
- Sin rol operativo → solo propios (`solicitante_id` o `creador_id`).

## 12. Pruebas de aceptación

| ID | Escenario | Test | Resultado esperado |
|---|---|---|---|
| **P05** | Crear ticket con referencias inválidas (servicio, cola, tipo, CI) y sin motivo | `tests/integration/tickets.test.js` | 400 en cada caso con mensaje comprensible |
| **P05** | Crear ticket con CI válido | ídem | 201, `motivo_sin_ci=null` |
| **P05** | Solicitante no ve tickets de otros | ídem | 403 |
| **P15** | Cerrar sin resolución | ídem | 400 |
| **P15** | Resolver con resolución → cerrar | ídem | 200 → 200 |
| **P15** | Reabrir sin motivo | ídem | 400 |
| **P15** | Reabrir con motivo | ídem | 200, estado `reabierto` |
| **P15** | Bitácora registra actor y valores | ídem | `accion`, `campo`, `valor_anterior`, `valor_nuevo`, `actor_id` correctos |
| **P15** | Comentarios internos no visibles al solicitante | ídem | Solicitante ve 1, agente ve 2 |

## 13. Decisiones de proyecto (DP) y ambigüedades resueltas

| ID | Ambigüedad | Decisión | Referencia |
|---|---|---|---|
| DP-01 | Niveles de soporte: slide 11 = 0–4, slides 12–13 = 0–3 con proveedor en 3 | Esquema configurable vía `cola.nivel_soporte` (0–4). La ruta de escalamiento exige incremento de nivel. | 8.2 |
| DP-02 | Prioridad/redundancia slide 16: solapes temporales | Regla complementaria como decisión de proyecto (no atribuida a la presentación). | `docs/MODELO.md` CMDB |
| DP-03 | Mapeo «nuevos servicios» ↔ tipos slide 14 | Subtipo `nuevo_servicio` de `requisicion_servicio`. | 1.1 |
| DP-04 | Rol base `consulta` y cola_permiso | `rol='consulta'` **no eleva** permisos de lectura ni de escritura por estar en una cola. | 5.3.1 |
| DP-05 | Ticket sin CI | `motivo_sin_ci` obligatorio. Se valida en servicio **y** trigger `DEFERRABLE`. | 6.3 |
| DP-06 | Adjuntos | Guardados en `/app/storage` (fuera de raíz pública). IDOR prevenido por check de `ticket_id` en descarga. | 7.3 |
| DP-07 | Cierre sin resolución | Bloqueado por servicio; requiere transición `resuelto → cerrado` **y** `resolucion` no vacía. | 6.4 |

## 14. Referencias cruzadas

- `docs/MODELO.md` — diagrama ER, diccionario, jerarquía CMDB.
- `docs/POLITICA_BAJA.md` — política de desactivación de entidades organizacionales.
- `docs/evidencias/HARNESS.md` — comandos y resultados de pruebas.
- `AGENTS.md` 3.5, 3.6 — política de asignación y permisos (resumen ejecutivo).
- `tests/integration/colas.test.js` — P06, P07, P08.
- `tests/integration/tickets.test.js` — P05, P15.

## Mapeo procesos ↔ tipos de ticket (Lección 25, slide 14)

| Proceso | Tipo (slide 14) | Subtipo | Notas |
|---|---|---|---|
| `nuevos_servicios` | `requisicion_servicio` | `nuevo_servicio` | Al aprobar crea o vincula servicio del catálogo sin duplicar |
| `cambios` | `solicitud_cambio` | — | Requiere CI afectados, plan de pruebas y reversión antes de aprobación; no ejecuta sin aprobación |
| `incidentes` | `incidente` | — | Clasificación I0–I6 obligatoria |
| `eventos` | `evento` | — | E0–E3; E2/E3 crean/vinculan incidente |
| `problemas` | `problema` | — | Vincula incidentes (`causa`) y cambio que corrige (`soluciona`) |
| `accesos` | `solicitud_acceso` | — | Aprobador ≠ solicitante (trigger BD + servicio) |
| `servicios_tecnologia` | `requisicion_servicio` | `servicio_tecnologia` | Solicitud sobre servicio existente; distinto de nuevos_servicios e incidentes |

## Matriz de reglas duras

| Regla | Proceso | Mecanismo |
|---|---|---|
| Cambio no ejecuta sin aprobación | `cambios` | `ticket_transicion.requiere_aprobacion = true` (mig. 014) + validación en `_runProcessSpecificRules` |
| Aprobador ≠ solicitante | `accesos` | `trigger fn_prevent_autoaprobacion` (mig. 013) + check en `aprobar()` |
| Nuevo servicio sin duplicar | `nuevos_servicios` | `nuevo_servicio_vinculo` + check UNIQUE code en `vincularServicio` |
| Problema vincula incidentes y cambio | `problemas` | validaciones `__incidente_vinculado` y `__cambio_soluciona` (mig. 014) |
| Cambio exige CI + pruebas + reversión | `cambios` | validaciones declarativas `detalle.ci_afectados`, `plan_pruebas`, `plan_reversion` (mig. 014) |
| Transición inválida = 4xx sin cambio | todos | `findTransition()` ANTES de `UPDATE` (workflowService) |


## Regla complementaria de duraciones — ⚠️ DECISIÓN DEL PROYECTO ⚠️

La diapositiva 16 (Lección 25) presenta la tabla I0–I6 con **rótulos temporales que se solapan**
(ej. "3 horas o menos" está contenido en "8 horas o menos") y deja **huecos** (no hay intervalo
explícito entre "1 semana" e "1 mes"). **No se atribuye a la presentación** ninguna clasificación
automática; la siguiente regla es **decisión del proyecto**, implementada en
`src/services/duracionRules.js` y probada en P11/P12.

### Tabla de mapeo (intervalos disjuntos)

| Condición | Categoría |
|---|---|
| `es_seguridad = true` | **I6** (sin importar duración) |
| `interrupcion = 'ninguna'` o `duracion = 0` | **I0** |
| `0 < duracion <= 180 min` (≤ 3 h) | **I1** |
| `180 < duracion <= 480 min` (≤ 8 h) | **I2** |
| `480 < duracion <= 2880 min` (≤ 2 días) | **I3** |
| `2880 < duracion <= 10080 min` (≤ 1 semana) | **I4** |
| `duracion > 10080 min` | **I5** (incluye el hueco 1 semana–1 mes) |
| `duracion = null / undefined` | **rechazo 400** (el cliente debe elegir manualmente) |

### Casos de borde (pertenecen al límite superior, inclusive)

| Duración exacta | Categoría |
|---|---|
| 0 min | I0 |
| 180 min (3 h) | I1 |
| 181 min (3 h + 1 min) | I2 |
| 480 min (8 h) | I2 |
| 481 min (8 h + 1 min) | I3 |
| 2880 min (2 días) | I3 |
| 2881 min (2 d + 1 min) | I4 |
| 10080 min (1 semana) | I4 |
| 10081 min (1 sem + 1 min) | I5 |
| 43200 min (30 días) | I5 |
| `null` | rechazo 400 |
| cualquier duración con `es_seguridad=true` | I6 |

### Justificación de los casos no cubiertos por el slide

- **Solape I1/I2**: se resuelve por **límite superior**; el límite pertenece a la categoría
  más restrictiva (menor número).
- **Hueco (1 semana, 1 mes)**: se asigna a **I5** porque es la única categoría superior disponible
  y la intención operativa de I4 es "hasta una semana". Documentado como decisión del proyecto.
- **I6**: prevalece siempre por impacto en seguridad, **no por duración**.

### Las duraciones NO son SLA

Las categorías I0–I6 son **clasificaciones de impacto**, no objetivos de resolución. Un SLA de
resolución, si existe, se configura en `cola.objetivo_resolucion_min` (por cola, migración 005) y
es independiente de esta tabla.

## Indicadores de atención

### Fórmulas (todas en minutos, redondeadas al entero)

Sea `creation`, `first_attn`, `resolution`, `close` los timestamps del ticket,
`pausas` la lista de intervalos `[inicio, fin]` en `ticket_pausa`, `now` el instante de cálculo
(inyectable en tests).

| Indicador | Fórmula | Aplica a |
|---|---|---|
| **Aging (antigüedad)** | `(cierre ∨ now) − creación − Σ pausas` | Todos |
| **FRA (tiempo primera atención)** | `first_attn − creación − Σ pausas antes de first_attn` | Con `first_attn` |
| **Resolución** | `resolution − creación − Σ pausas` | Con `resolution` |
| **Cumple FRA** | `FRA_neto ≤ objetivo_FRA` | Con `first_attn` y objetivo configurado |
| **Cumple resolución** | `Resolución_neta ≤ objetivo_resolución` | Con `resolution` y objetivo configurado |

**Los objetivos** viven en `cola.objetivo_primera_atencion_min` y `cola.objetivo_resolucion_min`.
**Los porcentajes** 20 / 70 / 5 / 5 de la Lección 25 son **referencias**, no cuotas — no se aplican como objetivos automáticos.

### Tratamiento de casos especiales

**Tickets abiertos**
- Aging se calcula con `now` como extremo superior.
- FRA y Resolución quedan `null` (no evaluados) si aún no ocurrieron.
- `cumple_fra` y `cumple_resolucion` son `null` → **no cuentan en los porcentajes de cumplimiento**.
- Se reportan por separado en el tablero (`tickets_abiertos`).

**Pausas**
- Pausa cerrada (`fin NOT NULL`): se descuenta de Aging y Resolución **siempre**; de FRA **solo si `fin ≤ first_attn`** (pausas previas a la primera atención).
- Pausa abierta (`fin NULL`): se descuenta del Aging de tickets abiertos (crece en tiempo real). No se descuenta de Resolución porque aún no hay resolución. Se reporta como `pausa_abierta_min` y el ticket aparece en `tickets_pausados`.

**Reaperturas**
- Al reabrir: `fecha_resolucion = null`, `fecha_cierre = null`, `resolucion = null`, `reaperturas++`.
- El ticket vuelve a contar como **abierto** en el tablero.
- Aging se recalcula desde `fecha_creacion` original (incluye el tiempo previo al cierre).
- La próxima resolución genera nueva `fecha_resolucion`; el tiempo de resolución se mide desde `fecha_creacion` original.
- Se reporta `tickets_reaperturados` en el tablero.

**Tiempo calendario vs hábil**
- **DECISIÓN DEL PROYECTO: CALENDARIO.**
- 24×7, sin descuento de fines de semana ni feriados.
- Justificación: (a) coincide con la Lección 25 (que no especifica horario hábil); (b) los objetivos por cola son de atención de TI, que opera en guardia; (c) el sistema se puede migrar a "hábil" agregando una tabla `feriado` y descontando intervalos, sin cambiar la fórmula.
- **Las duraciones de I0–I6 (Lección 25) NO son SLA.** Son clasificaciones de impacto. El SLA de resolución, si existe, se configura por cola.

### Cálculo de los agregados del tablero

- `fra_promedio_min`: promedio de `FRA_neto` sobre **tickets resueltos** (no abiertos).
- `resolucion_promedio_min`: promedio de `Resolución_neta` sobre **tickets resueltos**.
- `cumplimiento_fra_pct`: `(resueltos con cumple_fra=true / resueltos con cumple_fra≠null) × 100`.
- `cumplimiento_resolucion_pct`: ídem con `cumple_resolucion`.
- `tickets_pausados`: tickets con `pausa_abierta_min > 0`.
- `tickets_reaperturados`: tickets con `reaperturas > 0`.
- `aging_promedio_abiertos_min`: promedio de `Aging_neto` sobre **tickets abiertos**.

### Agrupación por cola / proceso / prioridad / estado

Mismos indicadores por cada grupo. Los grupos sin datos devuelven `null` (no `0`), para no confundir "sin datos" con "0 cumplimiento".

---

## Niveles de soporte — reconciliación 0–4 ↔ 0–3

**Fuentes divergentes:**
- **Lección 25, diapositiva 11**: 5 niveles `0–4` → Autoservicio, Help Desk, Soporte Técnico, Ingenieros, Externo.
- **Lección 25, diapositivas 12–13**: 4 niveles `0–3` → Autoservicio, Help Desk, Ingenieros, Proveedores (proveedores en nivel 3).

**Configuración del proyecto:** `nivel_soporte_config` (migración 016) con ambas vistas en paralelo.

| Nivel 0–4 | Nombre (diap. 11) | Nivel 0–3 equivalente | Nombre (diap. 12–13) | Siguiente escalamiento |
|---|---|---|---|---|
| 0 | Autoservicio | 0 | Autoservicio | 1 |
| 1 | Help Desk | 1 | Help Desk | 2 |
| 2 | Soporte Técnico | 2 | Ingenieros | 3 |
| 3 | Ingenieros | 2 | Ingenieros | 4 |
| 4 | Externo | 3 | Proveedores | — |

**Ruta de escalamiento en 0–4**: `0 → 1 → 2 → 3 → 4`.
**Ruta equivalente en 0–3**: `0 → 1 → 2 → 3` (los niveles 2 y 3 de 0–4 colapsan a 2).

**Decisión del proyecto:** los niveles `2 Soporte Técnico` y `3 Ingenieros` de la diapositiva 11 se agrupan en el nivel `2 Ingenieros` de las diapositivas 12–13, porque en la práctica la diferencia es de especialización, no de nivel de atención. El nivel `4 Externo` mapea a `3 Proveedores`.

**Los porcentajes 20 % / 70 % / 5 % / 5 %** de la diapositiva 11 son **referencias del material**, no cuotas que el sistema deba forzar. El sistema no impone distribución de tickets por nivel.

## Eventos E0–E3 (Lección 25, diapositiva 15)

| Categoría | Descripción | Respuesta |
|---|---|---|
| **E0** | Evento programado | Solo registro, sin incidente ni notificación |
| **E1** | No programado sin impacto en capacidad, disponibilidad o rendimiento | Sin respuesta operativa; se conserva registro de evaluación |
| **E2** | No programado con impacto al servicio | Crear o vincular incidente + notificación interna |
| **E3** | No programado con impacto en seguridad de la información | Crear o vincular incidente + notificación interna |

**Idempotencia**: por `evento_externo_id` (UNIQUE) y `notificacion.clave_idempotencia` (UNIQUE). Reprocesar el mismo payload es no-op; distinto `ticket_id` con mismo `evento_externo_id` → 409.

## Incidentes I0–I6 — ⚠️ DECISIÓN DEL PROYECTO

La diapositiva 16 presenta rótulos temporales que **se solapan** ("3h" ⊆ "8h") y dejan **huecos** (entre "1 semana" y "1 mes"). La siguiente regla es **decisión del proyecto**, implementada en `src/services/duracionRules.js` y probada en P12 (18 tests, barrido 0..100000 sin huecos).

| Condición | Categoría |
|---|---|
| `es_seguridad = true` | **I6** (sin importar duración) |
| `interrupcion = 'ninguna'` o `duracion = 0` | **I0** |
| `0 < duracion <= 180 min` (≤ 3h) | **I1** |
| `180 < duracion <= 480 min` (≤ 8h) | **I2** |
| `480 < duracion <= 2880 min` (≤ 2 días) | **I3** |
| `2880 < duracion <= 10080 min` (≤ 1 semana) | **I4** |
| `duracion > 10080 min` | **I5** (incluye hueco 1sem–1mes) |
| `duracion = null / undefined` | **rechazo 400** (cliente debe elegir manualmente) |

**Casos de borde** (límite superior pertenece a la categoría): 0→I0, 180→I1, 181→I2, 480→I2, 481→I3, 2880→I3, 2881→I4, 10080→I4, 10081→I5.

**I6 prevalece por seguridad, no por duración.** Cualquier duración con `es_seguridad=true` → I6.

**Las duraciones NO son SLA.** La clasificación I0–I6 mide impacto; un objetivo de resolución, si existe, se configura en `cola.objetivo_resolucion_min` (mig. 005) y es independiente.

## Reconciliación de niveles de soporte

| Nivel 0–4 (diap. 11) | Nombre | Nivel 0–3 (diap. 12–13) | Nombre | Siguiente escalamiento |
|---|---|---|---|---|
| 0 | Autoservicio | 0 | Autoservicio | 1 |
| 1 | Help Desk | 1 | Help Desk | 2 |
| 2 | Soporte Técnico | 2 | Ingenieros | 3 |
| 3 | Ingenieros | 2 | Ingenieros | 4 |
| 4 | Externo | 3 | Proveedores | — |

**Los porcentajes 20/70/5/5 de la diapositiva 11 son referencias, no cuotas** que el sistema deba forzar.

## Indicadores de atención

### Fórmulas (minutos, redondeadas al entero)

| Indicador | Fórmula | Aplica a |
|---|---|---|
| Aging | `(cierre ∨ now) − creación − Σ pausas` | Todos |
| FRA (tiempo primera atención) | `first_attn − creación − Σ pausas antes de first_attn` | Con `first_attn` |
| Resolución | `resolution − creación − Σ pausas` | Con `resolution` |
| Cumple FRA | `FRA_neto ≤ objetivo_FRA` | Con `first_attn` y objetivo |
| Cumple resolución | `Res_neta ≤ objetivo_res` | Con `resolution` y objetivo |

**Tiempo calendario 24×7**, sin descuento de fines de semana ni feriados. Justificación: Lección 25 no especifica horario hábil; los incidentes críticos tienen guardia 24×7. Migrable a "hábil" con tabla `feriado` sin cambiar las fórmulas.

### Casos especiales

- **Tickets abiertos**: FRA y Resolución quedan `null`; no cuentan en porcentajes de cumplimiento. Aging se calcula con `now` como extremo superior.
- **Pausa cerrada** (`fin NOT NULL`): descuenta de Aging y Resolución siempre; de FRA solo si `fin ≤ first_attn`.
- **Pausa abierta** (`fin NULL`): descuenta del Aging de abiertos (crece en tiempo real). No descuenta Resolución. El ticket aparece en `tickets_pausados`.
- **Reapertura**: resetea `fecha_resolucion`, `fecha_cierre`, `resolucion`; incrementa `reaperturas`; vuelve a contar como abierto; Aging se recalcula desde `fecha_creacion` original.

### Agregados del tablero

- `fra_promedio_min`: promedio sobre **resueltos** (no abiertos).
- `resolucion_promedio_min`: promedio sobre **resueltos**.
- `cumplimiento_fra_pct`: `(cumple_fra=true / resueltos con cumple_fra≠null) × 100`.
- `cumplimiento_resolucion_pct`: ídem.
- `tickets_pausados`: tickets con `pausa_abierta_min > 0`.
- `tickets_reaperturados`: tickets con `reaperturas > 0`.
- Grupos sin datos → `null`, no `0`.