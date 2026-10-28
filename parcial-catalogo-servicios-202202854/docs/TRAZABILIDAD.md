# TRAZABILIDAD — Service Desk + CMDB (ampliación del Parcial 2)

> **Estado del repo confirmado** con `AGENTS.md`, `README.md` y `docs/contexto/{01–05,07}.md` + `docs/contexto/AGENTS.md`.
> **Lección 22 = `Transicion.pptx.pdf`** (confirmado por el autor).
> **Lección 25 = `Service Desk.pptx.pdf`**.
> Las cifras "falta*" del borrador anterior se reemplazan por `existe`, `parcial` o `falta` según evidencia documental.

## 1. Resumen en 5 líneas

1. Base del parcial **existe y está probada**: auth con bcrypt+sesión revocable, jerarquía org de 5 niveles, catálogo 12/46 con importador repetible, CRUD con filtros/paginación, P01–P12 en Jest+Supertest, Compose con volumen `postgres_data`.
2. La nueva tarea agrega **tickets, 7 colas/procesos, CMDB con 5,000 dispositivos, indicadores, portal y base de conocimientos**; nada de eso existe hoy.
3. **Lección 22 = `Transicion.pptx.pdf`** aporta SKMS→CMS→{CMDB, KEDB} (slide 14) y campos CI (slides 10–11), pero **no una taxonomía profunda** de clasificación de dispositivos; `CMDB.xlsx` solo expone `Tipo de CI ∈ {Hardware, Software}`.
4. **Hay colisión de IDs de prueba**: P01–P12 base (catálogo) ≠ P01–P18 nueva tarea. Se documenta el renombrado para evitar ambigüedad en `docs/PREBAS.md`.
5. **Documentos obligatorios de la nueva tarea que faltan**: `docs/MODELO.md`, `docs/PROCESOS.md`, `docs/IA.md`, `docs/PREBAS.md`; y el contexto necesita **v4/v5/v6** para cubrir el alcance nuevo.

## 2. Supuestos

- `AGENTS.md` y `README.md` reflejan el estado real del repo al cierre del parcial.
- `docs/contexto/06-catalogo.md` **no existe** (el propio `docs/contexto/AGENTS.md` lo declara ausente); no se presenta como evidencia.
- La "jerarquía CMDB" que pide el enunciado se construirá como **decisión de proyecto documentada** sobre `Transicion.pptx.pdf` (slides 10–14) + `CMDB.xlsx` (col. `Tipo de CI`), no como cita literal de niveles no enumerados en las fuentes.
- La nota editorial del PDF de la tarea ("no fue posible verificar CMDB.xlsx ni lección 22 independiente") **no aplica** aquí: el autor confirmó Lección 22 = `Transicion.pptx.pdf` y adjuntó `CMDB.xlsx`.
- No se agregan requisitos nuevos; ambigüedades siguen como preguntas abiertas.

## 3. Matriz de rúbrica → módulo → estado → prueba → fase

| ID | Requisito / rúbrica | Módulo | Estado | Evidencia real en repo | Prueba nueva | Fase |
|---|---|---|---|---|---|---|
| R01 | Integración con catálogo y base del parcial (8 pts) | `auth`, `organizacion`, `catalogo`, `importacion`, `docker` | **existe** | `AGENTS.md` §3, §5, §6, §9; `README.md`; `docs/contexto/01–05,07.md`; 12 tests verdes | P01, P02, P04, P16, P18 | — conservar |
| R02 | Tickets, colas, roles, asignación, ordenamiento, concurrencia, auditoría (16 pts) | `tickets`, `colas`, `permisos`, `asignacion`, `bitacora` | **falta** | `AGENTS.md` §2 excluye tickets; no hay tablas ni rutas | P05–P08, P15 | F2 |
| R03 | Siete procesos + parámetros Lección 25 (18 pts) | `procesos`, `eventos`, `incidentes`, `problemas`, `accesos`, `srv_tecnologia`, `nuevos_servicios`, `cambios`, `indicadores` | **falta** | No existen tablas/flujos; solo mención "excluye" en `AGENTS.md` §2 | P09–P13, P17 | F3 |
| R04 | CMDB, jerarquía, 5,000 dispositivos, relaciones (16 pts) | `cmdb`, `clasificacion_ci`, `dispositivos`, `relaciones_ci`, `generador` | **falta** | `CMDB.xlsx` no está en repo aún; `AGENTS.md` no lo incluye | P03, P04, P14, P16 | F4 |
| R05 | Prompt Engineering: 8 prompts + 2 mejoras (4 pts) | `docs/prompts/PROMPTS.md` + `.txt` | **parcial** | 5 prompts reales del parcial (análisis, modelo, auth, importación, pruebas); faltan CMDB, colas y grafos → **3 nuevos** y **2 iteraciones comparadas** explícitas | — documental | F5 |
| R06 | Context Engineering: 3 actualizaciones justificadas (4 pts) | `AGENTS.md`, `docs/contexto/*.md` | **existe (base) → requiere v4–v6** | v1.0→v2.0→v3.0 documentadas con commits y hallazgos (SE.12, fila 101, `DB_*` vs `POSTGRES_*`); el nuevo alcance exige al menos 3 más: v4 tickets/colas, v5 CMDB/generador, v6 procesos Lección 25 | — documental | F5 |
| R07 | Harness Engineering: prep + validación automatizadas (4 pts) | `scripts/`, `tests/integration`, `docs/evidencias/HARNESS.md` | **parcial** | Existen `migrate`, `seed`, `import`, `assign:responsables`, `test`, `lint`; **faltan** `generate:cmdb`, `import:cmdb`, `validate:procesos`, validador de jerarquía CMDB y de secretos | P02, P03, P18 | F6 |
| R08 | Loop Engineering: 3 ciclos con corrección (4 pts) | `docs/IA.md`, `docs/evidencias/` | **falta** | No hay sección de Loop; el harness actual registra correcciones aisladas pero no 3 ciclos estructurados con límite de iteraciones | — documental | F5 |
| R09 | Preguntas aleatorias / defensa (6 pts) | defensa | N/A | Preparar guion (prompt mejorado, actualización de contexto, harness, ciclo de corrección, grafos) | — | F7 |
| R10 | Pruebas y seguridad en servidor (10 pts) | `auth`, `permisos`, `tests/integration` | **parcial** | P01–P12 base ya verdes; faltan P13–P18 de la nueva tarea y pruebas de colas/procesos/CMDB | P01–P18 | F6 |
| R11 | Docker, documentación, defensa (10 pts) | `Dockerfile`, `compose.yaml`, `README.md`, `docs/*` | **existe (base) → requiere ampliación** | Compose + volumen OK; **faltan** `docs/MODELO.md`, `docs/PROCESOS.md`, `docs/IA.md`, `docs/PREBAS.md` y actualización de `README.md` con comandos nuevos | P18 | F7 |

## 4. Mapeo P01–P12 base (parcial) → P01–P18 nueva tarea

> ⚠️ **Colisión de IDs.** Los P01–P12 del parcial y los P01–P18 de la nueva tarea no son el mismo conjunto.
> Plan: mover la suite base a `tests/integration/base/` con prefijo `Pxx_base_` y crear los P01–P18 nuevos en `tests/integration/nuevos/`.

| P (nueva) | Escenario | Estado | Test base equivalente | Acción |
|---|---|---|---|---|
| P01 | Auth, logout, inactivo, sin permiso | **existe** | P01_base login + P02_base sesión/logout/inactivo | Mover a `base/` y renombrar |
| P02 | Importación repetible 12/46 + incidencias | **existe** | P06_base, P07_base, P08_base | Mover a `base/` y renombrar |
| P03 | 5,000 dispositivos únicos + repetición sin duplicados | **falta** | — | Nuevo `p03_cmdb_5000.test.js` |
| P04 | Jerarquía CMDB ↔ Excel ↔ Lección 22; padres inexistentes y ciclos | **falta** | (P04_base era jerarquía org) | Nuevo `p04_cmdb_estructural.test.js` |
| P05 | Tickets con referencias válidas / inválidas | **falta** | (P05_base era código duplicado catálogo) | Nuevo `p05_tickets_referencias.test.js` |
| P06 | Asignar cola a roles/usuarios; acceso permitido/denegado | **falta** | P03_base (consulta no modifica) aporta base | Nuevo `p06_colas_permisos.test.js` |
| P07 | Ordenamiento + concurrencia (2 agentes, 1 ticket) | **falta** | — | Nuevo `p07_concurrencia.test.js` |
| P08 | Transferencia con historial + validación proceso destino | **falta** | — | Nuevo `p08_transferencia.test.js` |
| P09 | Ruta completa × 7 procesos + transiciones inválidas | **falta** | — | `p09_procesos_*.test.js` (7 rutas) |
| P10 | Cambio sin aprobación y autoaprobación rechazados | **falta** | — | Nuevo `p10_aprobaciones.test.js` |
| P11 | E0–E3 + vínculo a incidente sin duplicar | **falta** | — | Nuevo `p11_eventos.test.js` |
| P12 | I0–I6 + regla complementaria | **falta** | ⚠️ **P12_base** ya existe (persistencia con reinicio) → **renombrar** | Nuevo `p12_incidentes.test.js` |
| P13 | Incidente ↔ problema ↔ cambio con trazabilidad | **falta** | — | Nuevo `p13_trazabilidad.test.js` |
| P14 | Recorrido CI–servicio y ciclos de relación | **falta** | — | Nuevo `p14_cmdb_tickets.test.js` |
| P15 | Cierre sin resolución, reapertura, bitácora con actor | **falta** | — | Nuevo `p15_bitacora.test.js` |
| P16 | Filtros + paginación con 5,000 dispositivos + tiempos | **falta** | (P10_base filtros catálogo) | Nuevo `p16_cmdb_paginacion.test.js` |
| P17 | Indicadores con pausas y abiertos | **falta** | — | Nuevo `p17_indicadores.test.js` |
| P18 | Reinicio contenedores sin pérdida de catálogo+CMDB+tickets+historial | **parcial** | P12_base (solo catálogo) | Extender `p12_base` → `p18_persistencia_full.test.js` |

## 5. Jerarquía CMDB — qué es verificable y qué es decisión de proyecto

**Fuente confirmada por el autor:** Lección 22 = `Transicion.pptx.pdf`.

### 5.1. Contenido verificable en `Transicion.pptx.pdf`

| Slide | Contenido | Uso en el proyecto |
|---|---|---|
| 10 | SACM: propósito, alcance, objetivos | Justifica módulo `cmdb` como SACM |
| 11 | Campos CMDB: `Identificación de CI (Id, Tipo)`, atributos (Descripción, N.º serie, versión, fecha adquisición, estado actual), relaciones y dependencias, ubicación y asignación, historial de cambios, documentación y enlaces, seguridad y cumplimiento, estado de configuración, licencias | Base del diccionario de `dispositivos` y `relaciones_ci` |
| 12 | Definición de CI y CMS; "los CI pueden agruparse y clasificarse" | Justifica `clasificacion_ci` (nodo de clasificación) sin fijar niveles |
| 14 | **SKMS → CMS → { CMDB, KEDB }** | Contenedor de la base; no taxonomía de dispositivos |

### 5.2. Contenido verificable en `CMDB.xlsx`

- Hoja `CMDB`, fila 4 = cabeceras.
- `Tipo de CI ∈ { Hardware, Software }` en las filas de datos.
- Resto de columnas = atributos por CI (series, versión, estado, ubicación, propietario, seguridad, cumplimiento, licencia, vencimiento…).

### 5.3. Conclusiones y decisión de proyecto

- **No existe** en `Transicion.pptx.pdf` ni en `CMDB.xlsx` una taxonomía de dispositivos con niveles anidados (familia → categoría → subcategoría).
- Por tanto, la "jerarquía CMDB" del enunciado se implementará como:
  1. **Contenedores de conocimiento** (slide 14): `SKMS ⊃ CMS ⊃ CMDB / KEDB` → **verificable**.
  2. **Clasificación de CI** con nodos jerárquicos propios (`clasificacion_ci`: `padre_id`, `codigo`, `nombre`, `tipo_ci ∈ {Hardware, Software}`) → **decisión de proyecto** trazada a `CMDB.xlsx` col. `Tipo de CI`.
  3. Niveles intermedios (familias/categorías) → **decisión de proyecto**, marcados como tales en `docs/MODELO.md`, no atribuidos a la lección.

**Acción obligatoria antes de codificar:** crear `docs/MODELO.md` con:
- Diagrama Mermaid `SKMS→CMS→{CMDB,KEDB}` citando slide 14.
- Tabla de `Tipo de CI` con cita a `CMDB.xlsx` (hoja `CMDB`, fila 4).
- Mapeo explícito **decisión vs fuente** para los niveles intermedios.

## 6. Hallazgos / discrepancias detectadas

| ID | Hallazgo | Impacto | Tratamiento |
|---|---|---|---|
| H01 | `docs/contexto/06-catalogo.md` **no existe** (el propio índice lo declara ausente) | Evidencia de fase faltante | Registrar como vacío; no presentar como evidencia |
| H02 | `seccion_responsable_id` **NOT NULL** en `docs/contexto/02-modelo-datos.md` vs enunciado "los importados podrán quedar sin asignación" | Posible contradicción con requisito del parcial | Documentar decisión: importador asigna sección por defecto o se relaja a NULL; registrar en `docs/POLITICA_BAJA.md` o `docs/RESOLUCION.md` |
| H03 | `P12_base` = **persistencia con reinicio**; `P12` nueva tarea = **I0–I6** | Colisión de IDs | Renombrar base a `p12_base_persistencia` antes de agregar P12 nueva |
| H04 | `docs/MODELO.md`, `docs/PROCESOS.md`, `docs/IA.md`, `docs/PREBAS.md` **no existen** | La nueva tarea los exige | Planificar en F5/F7 |
| H05 | `README.md` documenta solo comandos del parcial | La nueva tarea pide comandos para CMDB, generador y validaciones | Ampliar en F6/F7 |
| H06 | `AGENTS.md` raíz no menciona tickets ni CMDB | Necesita **v4** (tickets/colas), **v5** (CMDB/generador), **v6** (procesos Lección 25) | Actualizaciones justificadas de contexto |
| H07 | Nota editorial del PDF de la tarea decía "no se verificó CMDB.xlsx ni Lección 22" | Ya resuelto por el autor: Lección 22 = `Transicion.pptx.pdf` | No aplica; documentar en `docs/MODELO.md` |

## 7. Preguntas abiertas (ambigüedades)

| ID | Ambigüedad | Tratamiento |
|---|---|---|
| QA01 | Jerarquía CMDB profunda no enumerada en `Transicion.pptx.pdf` ni en `CMDB.xlsx` | Decisión de proyecto documentada en `docs/MODELO.md`; SKMS/CMS/CMDB/KEDB y `Tipo de CI` son la base verificable |
| QA02 | Niveles de soporte: slide 11 = 0–4; slides 12–13 = 0–3 (proveedores en 3) | Esquema configurable con tabla de equivalencias y ruta de escalamiento en `docs/PROCESOS.md` |
| QA03 | Prioridad/redundancia slide 16: solapes temporales, casos sin intervalo | Regla complementaria como decisión de proyecto; probar en P12 |
| QA04 | "Preguntas aleatorias" sin banco definido | Guion de defensa; no crear requisito funcional |
| QA05 | Mapeo 7 procesos ↔ tipos de ticket slide 14 | Documentar en `docs/PROCESOS.md`; "nuevos servicios" como subtipo de requisición de servicio |
| QA06 | `docs/PREBAS.md` (typo probable de "PRUEBAS") | Mantener el nombre del enunciado y anotar la observación en el README |

## 8. Entregables de la nueva tarea — estado actual

| Entregable | Estado | Acción |
|---|---|---|
| `README.md` | existe (parcial) | Ampliar con comandos CMDB, generador, validaciones nuevas |
| `AGENTS.md` | existe (base v3.0) | Agregar v4/v5/v6 con tickets, CMDB, procesos |
| `docs/RESOLUCION.md` | existe (parcial) | Ampliar alcance nuevo |
| `docs/MODELO.md` | **falta** | Crear: diagrama ER, diccionario, jerarquía CMDB, mapeo fuentes |
| `docs/PROCESOS.md` | **falta** | Crear: 7 procesos, colas, estados, transiciones, aprobaciones, escalamiento |
| `docs/IA.md` | **falta** | Crear: prompts, contexto, harness, **Loop Engineering**, grafos |
| `docs/PREBAS.md` | **falta** | Crear: matriz requisito → impl → prueba → evidencia + resultados |
| `docs/evidencias/HARNESS.md` | existe (parcial) | Ampliar con comandos nuevos y ciclos de Loop |
| `docs/prompts/PROMPTS.md` | existe (5 prompts) | Añadir 3 (CMDB, colas, grafos) y 2 iteraciones comparadas |
| `docs/contexto/*.md` | existe (v1–v3) | Crear `08-tickets.md`, `09-cmdb.md`, `10-procesos.md` y actualizar `docs/contexto/AGENTS.md` |
| `tests/integration/base/` | existe (P01–P12) | Reubicar y renombrar para liberar IDs |
| `tests/integration/nuevos/` | **falta** | Crear P01–P18 nuevos |

## 9. Criterio de aceptación interno

- [x] R01–R11 aparecen al menos una vez.
- [x] P01–P18 aparecen al menos una vez.
- [x] `falta*` reemplazado por `existe`/`parcial`/`falta` según evidencia documental.
- [x] Ambigüedades como preguntas abiertas, sin convertirlas en requisitos.
- [x] Lección 22 fijada como `Transicion.pptx.pdf` con citas de slide.
- [x] Jerarquía CMDB clasificada en **verificable** (SKMS/CMS/CMDB/KEDB, `Tipo de CI`) vs **decisión de proyecto** (niveles intermedios).
- [x] Colisión de IDs P01–P12 vs P01–P18 detectada con plan de renombrado.
- [x] `06-catalogo.md` y otros documentos faltantes registrados como hallazgos, no como evidencia.

## 10. Próximos pasos sugeridos

1. Crear `docs/MODELO.md` con la transcripción de jerarquía CMDB (SKMS/CMS/CMDB/KEDB + `Tipo de CI`) y la marca decisión-vs-fuente.
2. Reubicar `tests/integration/` base a `base/` y renombrar `Pxx_base_` para liberar P01–P18.
3. Crear `docs/IA.md` con la sección **Loop Engineering** (3 ciclos con evaluación y criterio de salida) y enlazar commits reales de v1→v3.
4. Extender `AGENTS.md` §0.2 con **v4/v5/v6** (tickets, CMDB, procesos) justificadas con hallazgos y commits.
5. Ampliar `docs/prompts/PROMPTS.md` de 5 a 8 prompts (CMDB, colas, grafos) y añadir 2 iteraciones comparadas.
6. Verificar `seccion_responsable_id NOT NULL` vs enunciado "podrán quedar sin asignación" y documentar la decisión.