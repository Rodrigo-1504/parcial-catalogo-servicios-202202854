# Diagrama ER y Diccionario de Datos

## Diagrama ER (Mermaid)

```mermaid
erDiagram
    EMPRESA ||--o{ AREA : contiene
    AREA ||--o{ DEPARTAMENTO : contiene
    DEPARTAMENTO ||--o{ SECCION : contiene
    SECCION ||--o{ PUESTO : contiene
    PUESTO ||--o{ USUARIO : asigna
    
    USUARIO ||--o{ SESION : inicia
    USUARIO ||--o{ SERVICIO_N2 : responsable
    SECCION ||--o{ SERVICIO_N2 : responsable_de
    
    SERVICIO_N1 ||--o{ SERVICIO_N2 : contiene
    SERVICIO_N2 }o--|| CAT_CLASE : tiene
    SERVICIO_N2 }o--|| CAT_CRITICIDAD : tiene
    SERVICIO_N2 }o--|| CAT_TIPO : tiene
    
    IMPORT_LOG ||--|| SERVICIO_N1 : referencia
    IMPORT_LOG ||--|| SERVICIO_N2 : referencia
    MAPEO_CODIGO ||--|| SERVICIO_N1 : original_n1
    MAPEO_CODIGO ||--|| SERVICIO_N2 : original_n2
    MAPEO_ETIQUETA ||--|| SERVICIO_N1 : para_n1
    MAPEO_ETIQUETA ||--|| SERVICIO_N2 : para_n2
    EVIDENCIA_CONFLICTO ||--|| IMPORT_LOG : registra

    EMPRESA {
        int id PK
        string codigo UK
        string nombre
        string estado
        timestamp created_at
    }

    AREA {
        int id PK
        int empresa_id FK
        string codigo UK
        string nombre
        string estado
        timestamp created_at
    }

    DEPARTAMENTO {
        int id PK
        int area_id FK
        string codigo UK
        string nombre
        string estado
        timestamp created_at
    }

    SECCION {
        int id PK
        int departamento_id FK
        string codigo UK
        string nombre
        string estado
        timestamp created_at
    }

    PUESTO {
        int id PK
        int seccion_id FK
        string codigo UK
        string nombre
        string estado
        timestamp created_at
    }

    USUARIO {
        int id PK
        int puesto_id FK
        string login UK
        string email UK
        string password_hash
        string nombre
        string rol
        string estado
        timestamp created_at
    }

    SESION {
        int id PK
        int usuario_id FK
        string token
        timestamp expira
        boolean revocada
        timestamp created_at
    }

    CAT_CLASE {
        int id PK
        string nombre UK
    }

    CAT_CRITICIDAD {
        int id PK
        string nombre UK
    }

    CAT_TIPO {
        int id PK
        string nombre UK
    }

    SERVICIO_N1 {
        int id PK
        string codigo UK
        string nombre
        string estado
        timestamp created_at
    }

    SERVICIO_N2 {
        int id PK
        int n1_id FK
        string codigo UK
        string nombre
        int clase_id FK
        int criticidad_id FK
        int tipo_id FK
        string descripcion
        string metrica
        int minimo
        int maximo
        int seccion_responsable_id FK
        int usuario_responsable_id FK
        string estado
        text excel_origen
        timestamp created_at
    }

    IMPORT_LOG {
        int id PK
        string hoja
        string fila_rango
        int n1_id FK
        int n2_id FK
        string accion
        text transformaciones
        text observacion
        timestamp created_at
    }

    MAPEO_CODIGO {
        int id PK
        int n1_id FK
        int n2_id FK
        string codigo_original
        string codigo_normalizado
        timestamp created_at
    }

    MAPEO_ETIQUETA {
        int id PK
        int n1_id FK
        int n2_id FK
        string etiqueta_original
        string etiqueta_corregida
        timestamp created_at
    }

    EVIDENCIA_CONFLICTO {
        int id PK
        int import_log_id FK
        string tipo_conflicto
        text descripcion
        text resolucion
        timestamp created_at
    }
```

## Diccionario de Datos

### Tablas de Jerarquía Organizacional

| Tabla | Columna | Tipo | Restricción | Descripción |
|-------|---------|------|-------------|-------------|
| **EMPRESA** | id | SERIAL | PK | Identificador único |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único de empresa |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de empresa |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **AREA** | id | SERIAL | PK | Identificador único |
| | empresa_id | INT | FK NOT NULL | Referencia a empresa |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único dentro de empresa |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de área |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **DEPARTAMENTO** | id | SERIAL | PK | Identificador único |
| | area_id | INT | FK NOT NULL | Referencia a área |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único dentro de área |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de departamento |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **SECCION** | id | SERIAL | PK | Identificador único |
| | departamento_id | INT | FK NOT NULL | Referencia a departamento |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único dentro de departamento |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de sección |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **PUESTO** | id | SERIAL | PK | Identificador único |
| | seccion_id | INT | FK NOT NULL | Referencia a sección |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único dentro de sección |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de puesto |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |

### Tabla de Usuarios y Sesiones

| Tabla | Columna | Tipo | Restricción | Descripción |
|-------|---------|------|-------------|-------------|
| **USUARIO** | id | SERIAL | PK | Identificador único |
| | puesto_id | INT | FK NOT NULL | Referencia a puesto |
| | login | VARCHAR(100) | UK NOT NULL | Nombre de usuario único |
| | email | VARCHAR(255) | UK NOT NULL | Email único |
| | password_hash | VARCHAR(255) | NOT NULL | Hash bcrypt con sal |
| | nombre | VARCHAR(255) | NOT NULL | Nombre completo |
| | rol | ENUM('administrador','consulta') | NOT NULL DEFAULT 'consulta' | Rol de acceso |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica; inactivo → rechaza login |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **SESION** | id | SERIAL | PK | Identificador único |
| | usuario_id | INT | FK NOT NULL | Referencia a usuario |
| | token | VARCHAR(255) | UK NOT NULL | Token de sesión (hash) |
| | expira | TIMESTAMP | NOT NULL | Fecha/hora de expiración |
| | revocada | BOOLEAN | DEFAULT false | Marcada por logout |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |

### Catálogos Controlados

| Tabla | Columna | Tipo | Restricción | Descripción |
|-------|---------|------|-------------|-------------|
| **CAT_CLASE** | id | SERIAL | PK | Identificador único |
| | nombre | VARCHAR(50) | UK NOT NULL | Nombre: 'A DEMANDA', 'RECURRENTE' |
| **CAT_CRITICIDAD** | id | SERIAL | PK | Identificador único |
| | nombre | VARCHAR(50) | UK NOT NULL | Nombre: 'Very Low', 'Low', 'Normal', 'High', 'Very High' |
| **CAT_TIPO** | id | SERIAL | PK | Identificador único |
| | nombre | VARCHAR(100) | UK NOT NULL | Nombre: Back End, Front End, etc. (ver AGENTS.md §5) |

### Tabla de Servicios

| Tabla | Columna | Tipo | Restricción | Descripción |
|-------|---------|------|-------------|-------------|
| **SERVICIO_N1** | id | SERIAL | PK | Identificador único |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único: SE.01, SE.02, ..., SE.12 (12 total) |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de servicio N1 (canónico si hay conflicto) |
| | estado | ENUM('activo','inactivo') | NOT NULL DEFAULT 'activo' | Baja lógica |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **SERVICIO_N2** | id | SERIAL | PK | Identificador único |
| | n1_id | INT | FK NOT NULL | Referencia a SERVICIO_N1 |
| | codigo | VARCHAR(50) | UK NOT NULL | Código único: SE.01.01, SE.01.02, ..., SE.12.03 (46 total) |
| | nombre | VARCHAR(255) | NOT NULL | Nombre de servicio N2 |
| | clase_id | INT | FK | Referencia a CAT_CLASE (puede ser NULL si "en revisión") |
| | criticidad_id | INT | FK | Referencia a CAT_CRITICIDAD (puede ser NULL si "en revisión") |
| | tipo_id | INT | FK | Referencia a CAT_TIPO (puede ser NULL si "en revisión") |
| | descripcion | TEXT | | Descripción opcional del Excel (ej: "Revele su rollo ") |
| | metrica | VARCHAR(100) | | Métrica de medición (ej: "Horas", puede ser NULL) |
| | minimo | INT | CHECK (minimo <= maximo) | Valor mínimo (NULL si no aplica; nunca 0 si vacío) |
| | maximo | INT | CHECK (minimo <= maximo) | Valor máximo (NULL si no aplica; nunca 0 si vacío) |
| | seccion_responsable_id | INT | FK NOT NULL | Referencia a SECCION |
| | usuario_responsable_id | INT | FK | Referencia a USUARIO (opcional; debe ser de seccion_responsable_id) |
| | estado | ENUM('activo','inactivo','en_revision') | NOT NULL DEFAULT 'activo' | 'en_revision' si filas 99-101 |
| | excel_origen | TEXT | | Traza: "hoja=Servicios Externos; fila=5; rango=..." |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |

### Trazabilidad de Importación

| Tabla | Columna | Tipo | Restricción | Descripción |
|-------|---------|------|-------------|-------------|
| **IMPORT_LOG** | id | SERIAL | PK | Identificador único |
| | hoja | VARCHAR(100) | NOT NULL | Nombre de hoja ("Servicios Externos") |
| | fila_rango | VARCHAR(50) | NOT NULL | "5", "99-100", "42" (filas físicas origen) |
| | n1_id | INT | FK | Referencia a SERVICIO_N1 (NULL si fila huérfana) |
| | n2_id | INT | FK | Referencia a SERVICIO_N2 (NULL si fila huérfana) |
| | accion | ENUM('creado','actualizado','omitido','observado') | NOT NULL | Resultado de importación |
| | transformaciones | TEXT | | JSON o texto de cambios (ej: "normalizado SE.12.1 → SE.12.01") |
| | observacion | TEXT | | Texto libre: "SE.12 conflicto resuelto", "Fila 42 sin código", etc. |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **MAPEO_CODIGO** | id | SERIAL | PK | Identificador único |
| | n1_id | INT | FK | Referencia a SERVICIO_N1 (NULL si mapeo de N2) |
| | n2_id | INT | FK | Referencia a SERVICIO_N2 (NULL si mapeo de N1) |
| | codigo_original | VARCHAR(50) | NOT NULL | Código del Excel: "SE.12.1" |
| | codigo_normalizado | VARCHAR(50) | NOT NULL | Código guardado: "SE.12.01" |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **MAPEO_ETIQUETA** | id | SERIAL | PK | Identificador único |
| | n1_id | INT | FK | Referencia a SERVICIO_N1 (NULL si mapeo de N2) |
| | n2_id | INT | FK | Referencia a SERVICIO_N2 (NULL si mapeo de N1) |
| | etiqueta_original | VARCHAR(255) | NOT NULL | Texto original del Excel: "Análsis" |
| | etiqueta_corregida | VARCHAR(255) | NOT NULL | Texto corregido (solo referencia): "Análisis" |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |
| **EVIDENCIA_CONFLICTO** | id | SERIAL | PK | Identificador único |
| | import_log_id | INT | FK NOT NULL | Referencia a IMPORT_LOG |
| | tipo_conflicto | VARCHAR(100) | NOT NULL | "SE.12_duplicado", "fila_huerfana", "valores_vacios" |
| | descripcion | TEXT | NOT NULL | Descripción del conflicto |
| | resolucion | TEXT | NOT NULL | Cómo se resolvió (referencia a regla en AGENTS.md) |
| | created_at | TIMESTAMP | DEFAULT now() | Timestamp de creación |

### Tabla de Control de Migraciones

| Tabla | Columna | Tipo | Restricción | Descripción |
|-------|---------|------|-------------|-------------|
| **SCHEMA_MIGRATIONS** | id | SERIAL | PK | Identificador único |
| | version | VARCHAR(50) | UK NOT NULL | Número de migración: "000", "001", etc. |
| | name | VARCHAR(255) | | Nombre de la migración |
| | executed_at | TIMESTAMP | DEFAULT now() | Timestamp de ejecución |

## Restricciones y Políticas

### Integridad Referencial
- Todo usuario debe tener un puesto asignado (un puesto puede tener múltiples usuarios).
- Todo puesto debe tener una sección; toda sección debe tener un departamento, etc.
- Un servicio N2 debe tener un N1; no hay N2 huérfanos.
- Un servicio N2 con usuario responsable debe ser de la sección responsable (verificar en app, no trigger).

### Baja Lógica
- Nunca se borran registros. Usar campo `estado` (activo/inactivo).
- Política de desactivación con dependencias (documentada en AGENTS.md §3):
  - Desactivar una sección sin desactivar sus puestos → permitido en BD, pero lógica de app lo impide.
  - Desactivar a un usuario → se permite; las sesiones se revocan.
  - Desactivar un servicio → se permite.
- Usuarios inactivos no pueden iniciar sesión.
- Asociaciones nuevas a entidades inactivas se rechazan en app.

### Códigos Únicos
- `empresa.codigo`: único global.
- `area.codigo`: único dentro de su empresa.
- `departamento.codigo`: único dentro de su área.
- `seccion.codigo`: único dentro de su departamento.
- `puesto.codigo`: único dentro de su sección.
- `servicio_n1.codigo`: único global.
- `servicio_n2.codigo`: único global.
- `usuario.login`, `usuario.email`: únicos globales.

### Validaciones
- `servicio_n2.minimo` ≤ `servicio_n2.maximo` (CHECK en BD).
- Ausencia de minimo/maximo ≠ 0; use NULL.
- `usuario.rol` ∈ {administrador, consulta}.
- `estado` ∈ {activo, inactivo} en org y servicios; {activo, inactivo, en_revision} en servicio_n2.
