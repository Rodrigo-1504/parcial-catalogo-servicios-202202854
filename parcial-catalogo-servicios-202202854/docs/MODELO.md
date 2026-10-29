# docs/MODELO.md — Sección CMDB

> **Fuentes usadas en esta sección (solo estas):**
> - `CMDB.xlsx`, hoja `CMDB` (2 filas de datos: filas 5 y 6).
> - `Transicion.pptx.pdf` (= **Lección 22**), diapositivas **11, 12 y 14**.
>
> **Prohibido en esta sección:** reutilizar la jerarquía organizacional (Empresa→…→Usuario), inventar niveles, categorías, subcategorías o atributos no presentes en las fuentes. Todo nodo del diagrama y toda fila del diccionario llevan cita.

---

## 1. Diagrama de la jerarquía (Mermaid)

Solo se representan las relaciones que **existen literalmente** en las fuentes. La relación jerárquica explícita está en la diapositiva 14; el resto son **atributos o instancias**, no niveles inventados.

```mermaid
graph TD
  SKMS["SKMS<br/>Service Knowledge Management System<br/>(slide 14)"]
  CMS["CMS<br/>Configuration Management System<br/>(slide 14)"]
  CMDB["CMDB<br/>Configuration Management Database<br/>(slide 14 · hoja CMDB)"]
  KEDB["KEDB<br/>Known Error Database<br/>(slide 14)"]

  SKMS --> CMS
  CMS --> CMDB
  CMS --> KEDB

  CMDB -. "atributo 'Tipo de CI'<br/>(col. C, no es nivel jerárquico)" .- TIPO["Tipo de CI"]
  TIPO -. "valor observado" .-> HW["Hardware<br/>(C5)"]
  TIPO -. "valor observado" .-> SW["Software<br/>(C6)"]

  CMDB --> CI_S["CI: Servidor1<br/>(fila 5)"]
  CMDB --> CI_A["CI: Aplicación<br/>(fila 6)"]

  CI_S -. "Relaciones='Base de Datos1'<br/>(referencia no resuelta)" .- HUERF["Base de Datos1<br/>(no existe como CI en el archivo)"]
  CI_A -. "Relaciones='Base de Datos1'<br/>(referencia no resuelta)" .- HUERF
  CI_A -. "Ubicación Física='Servidor1'<br/>(conflación ubicación↔CI)" .-> CI_S

  classDef gap fill:#fee,stroke:#c00,stroke-dasharray:4 3;
  class HUERF gap;
```

**Convención del diagrama:**
- Flechas sólidas (`-->`): relación **explícita** en la fuente.
- Flechas punteadas (`-.->`): atributo, valor observado o dato con problema; **no** son niveles de clasificación.
- Nodo rojo punteado: referencia **no resuelta** en el archivo (discrepancia documentada en §4).

---

## 2. Diccionario de la jerarquía

| Nivel | Nombre EXACTO | Padre | Tipo | Origen (hoja/celda o diapositiva) |
|---|---|---|---|---|
| N0 | **SKMS** (Service Knowledge Management System) | — (raíz) | Contenedor de conocimiento | `Transicion.pptx.pdf`, diapositiva **14** (diagrama SKMS → CMS → CMDB/KEDB) |
| N1 | **CMS** (Configuration Management System) | `SKMS` | Contenedor de configuración | `Transicion.pptx.pdf`, diapositiva **14** |
| N2 | **CMDB** (Configuration Management Database) | `CMS` | Base de datos de configuración | `Transicion.pptx.pdf`, diapositiva **14** · nombre de hoja `CMDB` en `CMDB.xlsx` |
| N2 | **KEDB** (Known Error Database) | `CMS` | Base de datos de errores conocidos | `Transicion.pptx.pdf`, diapositiva **14** |
| N3 (atributo, **no** nivel) | **Tipo de CI** | `CMDB` (lo contiene como columna) | Columna de clasificación plana | `CMDB.xlsx`, hoja `CMDB`, columna **C** (encabezado en fila 4) |
| N3 — valor | **Hardware** | `Tipo de CI` | Valor observado (plano) | `CMDB.xlsx`, hoja `CMDB`, celda **C5** |
| N3 — valor | **Software** | `Tipo de CI` | Valor observado (plano) | `CMDB.xlsx`, hoja `CMDB`, celda **C6** |
| Instancia | **Servidor1** | `Hardware` (por `Tipo de CI`) | CI concreto | `CMDB.xlsx`, hoja `CMDB`, celda **B5** |
| Instancia | **Aplicación** | `Software` (por `Tipo de CI`) | CI concreto | `CMDB.xlsx`, hoja `CMDB`, celda **B6** |

**Aclaraciones obligatorias**
- **No hay niveles N3+ jerárquicos en las fuentes.** "Hardware" y "Software" son **valores planos** del atributo `Tipo de CI`; no existe en `CMDB.xlsx` ni en `Transicion.pptx.pdf` una relación padre-hijo entre ellos ni una subcategoría tipo "Servidor físico / Servidor virtual / Aplicación web / …". Cualquier nivel adicional sería invención y queda fuera de esta sección.
- **`Base de Datos1` no se registra como nodo.** Aparece solo como **valor de la columna `Relaciones`** en las filas 5 y 6 (`I5`, `I6`), pero **no existe como CI** en el archivo. Se documenta en §4 como discrepancia, no como nodo.
- **La estructura organizacional del parcial no se usa.** No aparece `Empresa`, `Área`, `Departamento`, `Sección`, `Puesto` ni `Usuario` en esta jerarquía, porque no proviene de `CMDB.xlsx` ni de `Transicion.pptx.pdf`.

---

## 3. Atributos y listas presentes en `CMDB.xlsx`

### 3.1. Atributos (encabezados de la fila 4, hoja `CMDB`)

| Col. | Encabezado EXACTO | Tipo de dato observado | Cita |
|---|---|---|---|
| B | `Nombre del CI` | texto | `CMDB.xlsx`, `B4` |
| C | `Tipo de CI` | texto (lista plana) | `CMDB.xlsx`, `C4` |
| D | `Descripción` | texto | `CMDB.xlsx`, `D4` |
| E | `Número de Serie` | texto | `CMDB.xlsx`, `E4` |
| F | `Versión` | texto | `CMDB.xlsx`, `F4` |
| G | `Fecha de Adquisición` | fecha (`YYYY-MM-DD`) | `CMDB.xlsx`, `G4` |
| H | `Estado Actual` | texto | `CMDB.xlsx`, `H4` |
| I | `Relaciones` | texto | `CMDB.xlsx`, `I4` |
| J | `Padres/Hijos` | texto (vacío en datos) | `CMDB.xlsx`, `J4` |
| K | `Ubicación Física` | texto | `CMDB.xlsx`, `K4` |
| L | `Propietario/Responsable` | texto | `CMDB.xlsx`, `L4` |
| M | `Fecha de Cambio` | fecha (`YYYY-MM-DD`) | `CMDB.xlsx`, `M4` |
| N | `Descripción del Cambio` | texto | `CMDB.xlsx`, `N4` |
| O | `Documentación relacionada` | markdown `[texto](url)` | `CMDB.xlsx`, `O4` |
| P | `Enlaces a Incidentes y Problemas` | markdown `[texto](url)` | `CMDB.xlsx`, `P4` |
| Q | `Niveles de Seguridad` | texto (lista plana) | `CMDB.xlsx`, `Q4` |
| R | `Cumplimiento` | texto (lista plana) | `CMDB.xlsx`, `R4` |
| S | `Estado de Configuración` | texto (lista plana) | `CMDB.xlsx`, `S4` |
| T | `Número de Licencia` | texto | `CMDB.xlsx`, `T4` |
| U | `Fecha de Vencimiento` | fecha (`YYYY-MM-DD`) | `CMDB.xlsx`, `U4` |

> La columna **A** está vacía en la hoja `CMDB` (encabezados en B4:U4; datos en B5:U6). No se documenta como atributo.

### 3.2. Listas observables en el Excel

> `CMDB.xlsx` **no contiene una hoja de listas** (a diferencia de `CatalogoServicios.xlsx`, que tenía `E112:H122`). Las listas aquí son **valores observados** en las 2 filas de datos, no enumeraciones completas declaradas por el archivo.

| Atributo | Valores observados | Cita |
|---|---|---|
| `Tipo de CI` | `Hardware` (C5), `Software` (C6) | `CMDB.xlsx`, hoja `CMDB` |
| `Estado Actual` | `Activo` (H5), `Activo` (H6) | `CMDB.xlsx`, hoja `CMDB` |
| `Niveles de Seguridad` | `Alto` (Q5), `Medio` (Q6) | `CMDB.xlsx`, hoja `CMDB` |
| `Cumplimiento` | `Cumple` (R5), `Cumple` (R6) | `CMDB.xlsx`, hoja `CMDB` |
| `Estado de Configuración` | `Aprobado` (S5), `Aprobado` (S6) | `CMDB.xlsx`, hoja `CMDB` |
| `Relaciones` | `Base de Datos1` (I5, I6) | `CMDB.xlsx`, hoja `CMDB` |
| `Padres/Hijos` | *(vacío)* (J5, J6) | `CMDB.xlsx`, hoja `CMDB` |

**Nota crítica:** los valores de las 4 últimas filas de la tabla no pueden presentarse como "la lista completa" del atributo, porque el archivo solo trae 2 CIs. El sistema deberá declarar sus propias listas permitidas en `docs/MODELO.md` (sección fuera del alcance de esta transcripción) **sin atribuirlas a la fuente**.

---

## 4. Discrepancias entre `CMDB.xlsx` y `Transicion.pptx.pdf` (Lección 22)

| ID | Discrepancia | Evidencia | Impacto / tratamiento |
|---|---|---|---|
| D1 | **No hay campo `Id` explícito** en el Excel, aunque la diapositiva 11 lo exige: "Identificación de CI (Id, Tipo)". | `Transicion.pptx.pdf`, diapositiva **11** · `CMDB.xlsx`, `B4:U4` (sin columna Id) | El proyecto deberá introducir un identificador técnico propio (clave primaria) en la tabla `dispositivos`, documentado como **decisión del proyecto**, no como campo de la fuente. |
| D2 | **`Relaciones = 'Base de Datos1'` apunta a un CI inexistente** en el archivo (no hay fila con `Nombre del CI = 'Base de Datos1'`). | `CMDB.xlsx`, `I5` e `I6` · `B5:B6` (solo `Servidor1`, `Aplicación`) | Se registra la referencia como **dangling**; no se crea el CI `Base de Datos1` desde la importación. Se reporta como observación. |
| D3 | **`Ubicación Física = 'Servidor1'` en la fila 6** contiene un **CI**, no una ubicación física. La diapositiva 11 separa "ubicación y asignación (ubicación física, propietario)". | `CMDB.xlsx`, `K6` · `Transicion.pptx.pdf`, diapositiva **11** | Conflación ubicación↔relación. Se modelará como **relación técnica** ("alojado en"), no como ubicación física, y se documenta la transformación. |
| D4 | **`Padres/Hijos` vacío en las 2 filas.** La diapositiva 12 dice que los CI "pueden agruparse y clasificarse", pero el Excel **no materializa** ninguna relación padre-hijo entre CIs. | `CMDB.xlsx`, `J5:J6` · `Transicion.pptx.pdf`, diapositiva **12** | La jerarquía CI↔CI **no se puede transcribir** desde el Excel: solo existe como capacidad del modelo. Se declara como **no materializada en la muestra**. |
| D5 | **`Tipo de CI` solo tiene 2 valores observados** (`Hardware`, `Software`) y **la Lección 22 no enumera tipos de CI**; la diapositiva 12 solo dice que "pueden variar ampliamente en complejidad, tamaño y tipo". | `CMDB.xlsx`, `C5:C6` · `Transicion.pptx.pdf`, diapositiva **12** | No se infiere una taxonomía de tipos. La lista de tipos será **configurable** y su valor inicial `{Hardware, Software}` se cita al Excel, no a la lección. |
| D6 | **La Lección 22 no describe una taxonomía de clasificación de dispositivos.** Su única jerarquía explícita es de contenedores: `SKMS → CMS → {CMDB, KEDB}`. | `Transicion.pptx.pdf`, diapositiva **14** | La "jerarquía CMDB" del enunciado se implementa como: (a) **contenedores verificables** (SKMS/CMS/CMDB/KEDB) y (b) **clasificación plana** por `Tipo de CI`. Niveles intermedios serían invención. |
| D7 | **`KEDB` es hermano de `CMDB`**, no hijo. | `Transicion.pptx.pdf`, diapositiva **14**: `CMS → CMDB` y `CMS → KEDB` | Cualquier diagrama que cuelgue `KEDB` de `CMDB` contradice la fuente. Se modela como dos entidades separadas dentro de `CMS`. |
| D8 | **Solo hay 2 CIs de muestra**; no se puede inferir distribución, cardinalidad ni jerarquía más allá de lo observado. | `CMDB.xlsx`, filas 5–6 | Se documenta como **muestra mínima**; el generador de 5,000 dispositivos será **decisión del proyecto** y se trazará a `Tipo de CI ∈ {Hardware, Software}` y a la clasificación que se defina en `docs/MODELO.md`. |

---

## 5. Criterio de aceptación de esta sección

- [x] Cada nodo del diagrama Mermaid tiene cita (§2 y §4).
- [x] Cada fila del diccionario tiene columna **Origen** con hoja/celda o diapositiva.
- [x] Se listan los **atributos** (columnas B–U) con su cita.
- [x] Se listan las **listas observadas** y se aclara que no son enumeraciones completas.
- [x] Las **discrepancias** D1–D8 están citadas a ambas fuentes.
- [x] **No** se usó la jerarquía organizacional del parcial.
- [x] **No** se inventaron categorías, subcategorías ni atributos.
- [x] Se declara explícitamente que **no existe** una taxonomía profunda en las fuentes y que cualquier nivel adicional sería **decisión del proyecto**.


**Archivos cambiados:** contenido propuesto para la sección CMDB de `docs/MODELO.md`.

# docs/MODELO.md — Extensión: Tickets, Colas, Procesos y CMDB

> **Base:** esquema del parcial (`000_init.sql`–`003_trazabilidad.sql`) ya aplicado.
> **Fuente de la jerarquía CMDB:** `Transicion.pptx.pdf` (slide 14) + `CMDB.xlsx` (col. `Tipo de CI`), según `docs/MODELO.md` §CMDB.
> **Marcas del diccionario:**
> 🟢 **Original** = ya existía en el parcial · 🟡 **Agregado** = nueva tarea · 🔵 **Fuente externa** = Lección 22/25 o `CMDB.xlsx` (no es requisito funcional, solo trazabilidad).

---

## 1. Supuestos

- `nivel_soporte` se modela `INT BETWEEN 0 AND 4` (decisión de proyecto; slide 11 = 0–4, slides 12–13 = 0–3; equivalencias en `docs/PROCESOS.md`).
- Los 7 procesos del enunciado se enlazan al `tipo_ticket` del slide 14 mediante un mapeo documentado en `docs/PROCESOS.md`; aquí solo se crean enums.
- `nuevo_servicio` se modela como valor propio del enum `tipo_ticket` (subtipo de `requisicion_servicio`) para facilitar queries; el mapeo se documenta.
- `IP` es **opcional** en `dispositivo` (`INET NULL`) porque el enunciado prohíbe exigirla a dispositivos que no la requieren.
- "Historial no borrable" se garantiza con `REVOKE DELETE` + trigger `BEFORE DELETE` que aborta, aplicado a `ticket_bitacora`, `historial_ci` y `aprobacion`.
- "Baja lógica" usa `estado` en todas las tablas; **no** se borran filas.
- `ticket` sin CI requiere `motivo_sin_ci`; la regla se implementa con `CONSTRAINT TRIGGER DEFERRABLE` para permitir insertar ticket + `ticket_ci` en la misma transacción.

---

## 2. DDL de migraciones

> Ejecutar en orden `004`→`008`. Todas idempotentes (`IF NOT EXISTS`, `DO $$ … EXCEPTION`).


---

## 3. Diagrama ER (nuevas entidades y sus vínculos con el parcial)

```mermaid
erDiagram
    USUARIO ||--o{ TICKET : "solicita / crea / atiende"
    USUARIO ||--o{ PERMISO_COLA : recibe
    USUARIO ||--o{ TICKET_BITACORA : actúa
    USUARIO ||--o{ APROBACION : aprueba

    COLA ||--o{ PERMISO_COLA : contiene
    COLA ||--o{ TICKET : clasifica
    COLA ||--o{ TICKET_TRANSFERENCIA : "origen/destino"

    SERVICIO_N1 ||--o{ TICKET : "clasifica (derivado)"
    SERVICIO_N2 ||--o{ TICKET : clasifica
    SERVICIO_N2 ||--o{ SERVICIO_CI : expone

    TICKET ||--o{ TICKET_BITACORA : registra
    TICKET ||--o{ TICKET_COMENTARIO : contiene
    TICKET ||--o{ TICKET_ADJUNTO : adjunta
    TICKET ||--o{ TICKET_TRANSFERENCIA : transfiere
    TICKET ||--o{ APROBACION : requiere

    TICKET ||--|| NUEVO_SERVICIO : detalle
    TICKET ||--|| CAMBIO : detalle
    TICKET ||--|| INCIDENTE : detalle
    TICKET ||--|| EVENTO : detalle
    TICKET ||--|| PROBLEMA : detalle
    TICKET ||--|| ACCESO : detalle
    TICKET ||--|| SRV_TECNOLOGIA : detalle

    EVENTO }o--o| TICKET : "vincula incidente"
    INCIDENTE }o--o| PROBLEMA : "causa raíz"
    INCIDENTE }o--o| CAMBIO : "corrige"
    PROBLEMA }o--o| CAMBIO : "implementa"

    TIPO_CI ||--o{ CLASIFICACION_CI : agrupa
    CLASIFICACION_CI ||--o{ CLASIFICACION_CI : "padre-hijo"
    CLASIFICACION_CI ||--o{ DISPOSITIVO : clasifica
    USUARIO ||--o{ DISPOSITIVO : responsable
    IMPORT_LOG ||--o{ DISPOSITIVO : origina

    DISPOSITIVO ||--o{ RELACION_CI : "origen"
    DISPOSITIVO ||--o{ RELACION_CI : "destino"
    DISPOSITIVO ||--o{ SERVICIO_CI : soporta
    DISPOSITIVO ||--o{ TICKET_CI : afecta
    DISPOSITIVO ||--o{ HISTORIAL_CI : registra

    TICKET ||--o{ TICKET_CI : involucra
```

---

## 4. Diccionario de las nuevas entidades

> Origen: 🟢 original · 🟡 agregado · 🔵 fuente externa (Lección 22/25, `CMDB.xlsx`).

### 4.1. `cola`

| Columna | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|
| id | SERIAL | PK | 🟡 | |
| codigo | VARCHAR(50) | UK NOT NULL | 🟡 | |
| nombre | VARCHAR(255) | NOT NULL | 🟡 | |
| descripcion | TEXT | | 🟡 | |
| proceso | ENUM(7) | NOT NULL | 🟡 | Mapeo a slide 14 documentado en `docs/PROCESOS.md` |
| nivel_soporte | INT | 0–4 | 🔵 | Slide 11 vs slides 12–13; decisión de proyecto |
| reglas_ordenamiento | TEXT | | 🟡 | |
| objetivo_primera_atencion_min | INT | | 🟡 | |
| objetivo_resolucion_min | INT | | 🟡 | |
| estado | ENUM(activo,inactivo) | NOT NULL | 🟢 | Baja lógica |
| created_at | TIMESTAMP | | 🟢 | |

### 4.2. `permiso_cola`

| Columna | Tipo | Restricción | Origen |
|---|---|---|---|
| id | SERIAL | PK | 🟡 |
| cola_id | INT | FK cola | 🟡 |
| rol | ENUM | NULL si hay usuario | 🟢 |
| usuario_id | INT | NULL si hay rol | 🟢 |
| permiso | ENUM(5) | NOT NULL | 🟡 |
| created_at | TIMESTAMP | | 🟢 |

### 4.3. `ticket`

| Columna | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|
| id | SERIAL | PK | 🟡 | |
| codigo | VARCHAR(50) | UK NOT NULL | 🟡 | |
| titulo | VARCHAR(255) | NOT NULL | 🟡 | |
| descripcion | TEXT | NOT NULL | 🟡 | |
| tipo | ENUM(7) | NOT NULL | 🔵 | Slide 14 + `nuevo_servicio` |
| proceso | ENUM(7) | NOT NULL | 🟡 | |
| estado | ENUM(9) | NOT NULL | 🟡 | |
| prioridad | ENUM(4) | NOT NULL | 🟡 | |
| impacto | ENUM(3) | NULL | 🟡 | |
| urgencia | ENUM(3) | NULL | 🟡 | |
| canal | ENUM(6) | NOT NULL | 🟡 | |
| solicitante_id | INT | FK usuario | 🟢 | |
| creador_id | INT | FK usuario | 🟢 | |
| servicio_n1_id | INT | FK servicio_n1 | 🟢 | Derivado del N2 |
| servicio_n2_id | INT | FK servicio_n2 | 🟢 | |
| cola_id | INT | FK cola | 🟡 | NULL antes de clasificar |
| responsable_id | INT | FK usuario | 🟡 | NULL sin asignar |
| motivo_sin_ci | TEXT | | 🟡 | Obligatorio si no hay `ticket_ci` activo (trigger) |
| fecha_resolucion | TIMESTAMP | | 🟡 | |
| fecha_cierre | TIMESTAMP | | 🟡 | |
| fecha_reabierto | TIMESTAMP | | 🟡 | |
| intentos_reabierto | INT | ≥0 | 🟡 | |
| created_at / updated_at | TIMESTAMP | | 🟢 | |

### 4.4. `ticket_bitacora`

| Columna | Tipo | Restricción | Origen |
|---|---|---|---|
| id | SERIAL | PK | 🟡 |
| ticket_id | INT | FK ticket | 🟡 |
| actor_id | INT | FK usuario | 🟡 |
| tipo_accion | VARCHAR(50) | NOT NULL | 🟡 |
| campo | VARCHAR(100) | | 🟡 |
| valor_anterior | TEXT | | 🟡 |
| valor_nuevo | TEXT | | 🟡 |
| observacion | TEXT | | 🟡 |
| created_at | TIMESTAMP | | 🟢 |

> **Append-only** por trigger `BEFORE UPDATE/DELETE`.

### 4.5. `ticket_comentario`

| Columna | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|
| id | SERIAL | PK | 🟡 | |
| ticket_id | INT | FK ticket | 🟡 | |
| autor_id | INT | FK usuario | 🟢 | |
| contenido | TEXT | NOT NULL | 🟡 | |
| es_interno | BOOLEAN | DEFAULT false | 🟡 | |
| visible_solicitante | BOOLEAN | DEFAULT true | 🟡 | CHECK: interno no visible |
| created_at | TIMESTAMP | | 🟢 | |

### 4.6. `ticket_adjunto`

| Columna | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|
| id | SERIAL | PK | 🟡 | |
| ticket_id | INT | FK ticket | 🟡 | |
| nombre_original | VARCHAR(255) | NOT NULL | 🟡 | |
| mime_type | VARCHAR(100) | NOT NULL | 🟡 | Lista permitida en app |
| tamano_bytes | BIGINT | 1..10 MB | 🟡 | |
| hash_sha256 | CHAR(64) | NOT NULL | 🟡 | Deduplicación |
| ruta_almacenamiento | TEXT | NOT NULL | 🟡 | Metadatos, no BLOB |
| subido_por_id | INT | FK usuario | 🟢 | |
| estado | ENUM | DEFAULT activo | 🟢 | Baja lógica |
| created_at | TIMESTAMP | | 🟢 | |

### 4.7. `ticket_transferencia`

| Columna | Tipo | Restricción | Origen |
|---|---|---|---|
| id | SERIAL | PK | 🟡 |
| ticket_id | INT | FK ticket | 🟡 |
| de_cola_id | INT | FK cola (NULL si inicial) | 🟡 |
| a_cola_id | INT | FK cola NOT NULL | 🟡 |
| de_responsable_id | INT | FK usuario | 🟡 |
| a_responsable_id | INT | FK usuario | 🟡 |
| motivo | TEXT | NOT NULL | 🟡 |
| actor_id | INT | FK usuario | 🟢 |
| created_at | TIMESTAMP | | 🟢 |

### 4.8. Detalle por proceso (7 tablas)

Todas con `ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE`.

| Tabla | Campo | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|---|
| `nuevo_servicio` | justificacion | TEXT | NOT NULL | 🟡 | |
| | decision | ENUM(3) | NOT NULL | 🟡 | |
| | servicio_n1_creado_id | INT | FK servicio_n1 | 🟢 | Vínculo a catálogo (aprobado) |
| | servicio_n2_creado_id | INT | FK servicio_n2 | 🟢 | |
| `cambio` | plan_pruebas | TEXT | NOT NULL | 🟡 | |
| | plan_reversion | TEXT | NOT NULL | 🟡 | |
| | fecha_ejecucion_estimada / real | TIMESTAMP | | 🟡 | |
| | ci_afectados | TEXT | | 🟡 | IDs de dispositivo |
| | aprobacion_id | INT | FK aprobacion (deferrable) | 🟡 | |
| `incidente` | categoria | ENUM(I0–I6) | NOT NULL | 🔵 | Slide 16 |
| | duracion_estimada_min / real_min | INT | | 🟡 | Regla complementaria en `docs/PROCESOS.md` |
| | redundancia_disponible | BOOLEAN | | 🔵 | Slide 16 |
| | solucion_aplicada | TEXT | | 🟡 | |
| | problema_id / cambio_id | INT | FK lógica | 🟡 | Trazabilidad P13 |
| `evento` | categoria | ENUM(E0–E3) | NOT NULL | 🔵 | Slide 15 |
| | requiere_respuesta | BOOLEAN | NOT NULL | 🔵 | Slide 15 |
| | incidente_vinculado_id | INT | FK ticket, NULL | 🟡 | E2/E3 obligatorio (CHECK) |
| | fecha_vinculacion_incidente | TIMESTAMP | | 🟡 | |
| | notas | TEXT | | 🟡 | |
| `problema` | causa_raiz / solucion_temporal / solucion_definitiva | TEXT | | 🟡 | |
| | es_error_conocido | BOOLEAN | DEFAULT false | 🔵 | Slide 10/11 (KEDB) |
| | cambio_id | INT | FK lógica | 🟡 | |
| `acceso` | beneficiario_id | INT | FK usuario | 🟢 | |
| | recurso_solicitado / permiso_requerido | VARCHAR(255) | NOT NULL | 🟡 | |
| | estado_provision | ENUM | DEFAULT activo | 🟢 | Baja lógica |
| | fecha_provision | TIMESTAMP | | 🟡 | |
| | aprobacion_id | INT | FK aprobacion | 🟡 | |
| `srv_tecnologia` | servicio_solicitado | VARCHAR(255) | NOT NULL | 🟡 | |
| | validacion / cumplimiento / confirmacion | TEXT | | 🟡 | |

### 4.9. `aprobacion`

| Columna | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|
| id | SERIAL | PK | 🟡 | |
| ticket_id | INT | FK ticket | 🟡 | |
| aprobador_id | INT | FK usuario | 🟢 | |
| decision | ENUM(3) | NOT NULL | 🟡 | |
| comentario | TEXT | | 🟡 | |
| created_at | TIMESTAMP | | 🟢 | |

> Trigger `fn_aprobacion_no_auto` prohíbe `aprobador_id = ticket.creador_id` (P10).

### 4.10. CMDB

| Tabla | Columna | Tipo | Restricción | Origen | Nota |
|---|---|---|---|---|---|
| `tipo_ci` | nombre | VARCHAR(50) | UK | 🔵 | `CMDB.xlsx` C5/C6 (Hardware/Software) |
| | atributos_requeridos | JSONB | | 🟡 | |
| | estado | ENUM | DEFAULT activo | 🟢 | Baja lógica |
| `clasificacion_ci` | tipo_ci_id | INT | FK tipo_ci | 🟡 | |
| | padre_id | INT | FK self, NULL raíz | 🟡 | Decisión de proyecto (no jerarquía en fuente) |
| | codigo | VARCHAR(50) | único por padre | 🟡 | |
| | nombre | VARCHAR(255) | NOT NULL | 🟡 | |
| | estado | ENUM | DEFAULT activo | 🟢 | Baja lógica |
| `dispositivo` | codigo | VARCHAR(100) | UK | 🟡 | Etiqueta operativa |
| | nombre | VARCHAR(255) | NOT NULL | 🟡 | |
| | clasificacion_id | INT | FK clasificacion_ci | 🟡 | |
| | estado | ENUM(activo,inactivo,en_revision) | | 🟢 | Reutiliza `estado_servicio_enum` |
| | ubicacion | VARCHAR(255) | | 🔵 | `CMDB.xlsx` col. K |
| | responsable_usuario_id | INT | FK usuario | 🔵 | `CMDB.xlsx` col. L |
| | numero_serie / version / licencia | VARCHAR | | 🔵 | `CMDB.xlsx` cols. E, F, T |
| | fecha_adquisicion / fecha_vencimiento | DATE | | 🔵 | `CMDB.xlsx` cols. G, U |
| | nivel_seguridad / cumplimiento / estado_config | VARCHAR | | 🔵 | `CMDB.xlsx` cols. Q, R, S |
| | **ip** | INET | **NULL permitido** | 🟡 | Enunciado: no obligar IP |
| | mac | MACADDR | NULL | 🟡 | |
| | origen | ENUM(3) | NOT NULL | 🟡 | importado/generado/manual |
| | import_log_id | INT | FK import_log | 🟢 | Trazabilidad |
| | notas | TEXT | | 🟡 | |

### 4.11. Relaciones y vínculos

| Tabla | Columna | Tipo | Restricción | Origen |
|---|---|---|---|---|
| `relacion_ci` | origen_id / destino_id | INT | FK dispositivo, `<>` | 🟡 |
| | tipo_relacion | ENUM(5) | NOT NULL | 🟡 |
| | creado_por_id | INT | FK usuario | 🟢 |
| | estado | ENUM | DEFAULT activo | 🟢 |
| `servicio_ci` | servicio_n2_id / ci_id | INT | FK, UNIQUE | 🟡 |
| `ticket_ci` | ticket_id / ci_id | INT | FK, UNIQUE por tipo | 🟡 |
| | tipo | ENUM(afectado,impactado) | NOT NULL | 🟡 |
| `historial_ci` | ci_id | INT | FK dispositivo | 🟡 |
| | actor_id / campo / anterior / nuevo | | | 🟡 |

> `historial_ci` es append-only (trigger `fn_bitacora_no_borrable`).

---

## 5. Reglas de negocio implementadas en BD (no en app)

| Regla | Mecanismo | Prueba |
|---|---|---|
| Ticket sin CI ⇒ `motivo_sin_ci` | `CONSTRAINT TRIGGER DEFERRABLE` en `ticket` | P05, P15 |
| Autoaprobación prohibida | Trigger `fn_aprobacion_no_auto` | P10 |
| Bitácora / historial append-only | Trigger `fn_bitacora_no_borrable` | P15 |
| E2/E3 requiere incidente vinculado | `CHECK` en `evento` | P11 |
| Cierre sin resolución imposible | `CHECK ticket_cierre_requiere_resolucion` | P15 |
| Adjunto ≤ 10 MB | `CHECK tamano_bytes` | — |
| Comentario interno no visible | `CHECK comentario_interno_no_visible` | — |
| IP opcional | `ip INET NULL` | P03 |
| Código único por padre en clasificación | Índices únicos parciales | P04 |
| Sin auto-referencia en `relacion_ci` | `CHECK origen_id <> destino_id` | P14 |

---

## 6. Cómo verificar que la migración corre limpia

```bash
# desde el host, con compose ya arriba
docker compose exec app npm run migrate
# salida esperada: aplica 004..008 y termina con exit 0
docker compose exec db psql -U "$DB_USER" -d "$DB_NAME" -c '\dt'
# confirmar que aparecen: cola, permiso_cola, ticket, ticket_bitacora,
#   ticket_comentario, ticket_adjunto, ticket_transferencia,
#   nuevo_servicio, cambio, incidente, evento, problema, acceso,
#   srv_tecnologia, aprobacion, tipo_ci, clasificacion_ci,
#   dispositivo, relacion_ci, servicio_ci, ticket_ci, historial_ci
```

**Criterio de aceptación:** `npm run migrate` sale con código 0; las 22 tablas nuevas existen; todas las FK referencian tablas preexistentes del parcial (`usuario`, `servicio_n1`, `servicio_n2`, `import_log`).

---

**Archivos cambiados:** contenido propuesto para `docs/MODELO.md` (sección esquema extendido) y para `migrations/004_colas.sql`, `005_tickets.sql`, `006_procesos.sql`, `007_cmdb.sql`, `008_relaciones_ci.sql`.

**Comando exacto para verificar:**
```bash
docker compose up --build -d \
  && docker compose exec app npm run migrate \
  && docker compose exec db psql -U "$DB_USER" -d "$DB_NAME" -c "\dt" \
  | grep -cE 'cola|permiso_cola|ticket|ticket_bitacora|ticket_comentario|ticket_adjunto|ticket_transferencia|nuevo_servicio|cambio|incidente|evento|problema|acceso|srv_tecnologia|aprobacion|tipo_ci|clasificacion_ci|dispositivo|relacion_ci|servicio_ci|ticket_ci|historial_ci' \
  | grep -qE '^2[0-9]$' \
  && echo OK
```

### Tablas de Fase 8 `[Act. 4]`

| Tabla | Columnas clave | Origen |
|---|---|---|
| `ticket_pausa` | `id`, `ticket_id`, `inicio`, `fin` (NULL = abierta), `motivo` | AGREGADO (Fase 8) |
| `ticket.reaperturas` | `INT NOT NULL DEFAULT 0` | AGREGADO (Fase 8) |
| `nivel_soporte_config` | `nivel_04`, `nombre_04`, `nivel_03`, `nombre_03`, `siguiente_escalamiento`, `descripcion` | **Decisión del proyecto** (reconcilia diap. 11 ↔ 12–13 de Lección 25) |
| `faq_articulo` | `id`, `titulo` (UNIQUE), `contenido`, `categoria`, `publicado` | AGREGADO (Fase 8, nivel 0) |

**Nota de reconciliación**: `nivel_04 ∈ {0..4}` reproduce la diapositiva 11; `nivel_03 ∈ {0..3}` reproduce las diapositivas 12–13. Los niveles `2 Soporte Técnico` y `3 Ingenieros` de 0–4 colapsan a `2 Ingenieros` de 0–3; `4 Externo` ↔ `3 Proveedores`. La tabla es **decisión del proyecto**, no transcripción literal.

## Tablas de Fase 7–11 `[Act. 4]`

### Eventos e incidentes (migración 015)

| Tabla | Columnas clave | Origen |
|---|---|---|
| `evento_detalle` | `ticket_id`, `clasificacion_e` (E0–E3), `evento_externo_id` (UNIQUE), `incidente_vinculado_id` | AGREGADO |
| `incidente_detalle` | `ticket_id`, `clasificacion_i` (I0–I6), `es_seguridad`, `duracion_estimada_min`, `duracion_real_min`, `redundancia`, `prioridad_calculada`, `motivo_clasificacion` | AGREGADO |
| `notificacion` | `ticket_id`, `destino_usuario_id`, `tipo`, `payload` (JSONB), `clave_idempotencia` (UNIQUE), `leida` | AGREGADO |

### Indicadores y reconciliación (migración 016)

| Tabla | Columnas clave | Origen |
|---|---|---|
| `ticket_pausa` | `ticket_id`, `inicio`, `fin` (NULL = abierta), `motivo` | AGREGADO |
| `ticket.reaperturas` | INT DEFAULT 0 | AGREGADO |
| `nivel_soporte_config` | `nivel_04`, `nombre_04`, `nivel_03`, `nombre_03`, `siguiente_escalamiento`, `descripcion` | **Decisión del proyecto** (reconcilia diap. 11 ↔ diap. 12–13 de Lección 25) |
| `faq_articulo` | `titulo` (UNIQUE), `contenido`, `categoria`, `publicado` | AGREGADO (nivel 0) |

**Nota de reconciliación**: `nivel_04 ∈ {0..4}` reproduce la diapositiva 11; `nivel_03 ∈ {0..3}` reproduce las diapositivas 12–13. Los niveles `2 Soporte Técnico` y `3 Ingenieros` de 0–4 colapsan a `2 Ingenieros` de 0–3; `4 Externo` ↔ `3 Proveedores`. La tabla es **decisión del proyecto**, no transcripción literal.

### Fixes post-auditoría (migraciones 017–018)

| Migración | Cambio | Bug que corrige |
|---|---|---|
| 017 | `UPDATE ticket_transicion SET permiso_requerido='atender'` para `en_analisis → en_aprobacion` | Migración 010 asignó `'aprobar'` (bloqueaba al agente con `puede_atender`) |
| 018 | `ALTER TABLE sesion ALTER COLUMN token TYPE TEXT` | JWT con `jti` (~250–260 chars) excedía `VARCHAR(255)` |

### Nota sobre duplicidad `012_*`

Dos migraciones comparten prefijo:
- `012_bitacora_bypass_test.sql`
- `012_ticket_lifecycle_constraints.sql`

**No es error**: `schema_migrations` registra por `version` (único); ambas se aplican en orden alfabético. Se documenta como decisión del proyecto.