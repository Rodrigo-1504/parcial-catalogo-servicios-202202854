# Contexto 02 — Modelo de Datos y Migraciones (2026-10-04)
**Herramienta:** Claude (chat web). **Fase:** paso 3 del plan.

## Qué se dio al asistente y por qué
- **Paso 1 completado**: análisis del Excel con hallazgos de combinadas, SE.12, filas 99-101.
- **Paso 2 completado**: AGENTS.md con reglas y restricciones de diseño.
- **Especificación de paso 3**: requisitos de modelo (jerarquía, auth, catálogos, trazabilidad), restricciones (FK, UNIQUE, CHECK, baja lógica), entidades esperadas.

## Decisiones de Diseño

### Jerarquía Organizacional
- 5 tablas separadas (no genérica): `empresa`, `area`, `departamento`, `seccion`, `puesto`, `usuario`.
- Códigos únicos por nivel (ej: `codigo` de área único dentro de su empresa, no global).
- Empresa deriv del usuario por jerarquía (traversal).
- Baja lógica: campo `estado` (ENUM 'activo', 'inactivo') en cada tabla, nunca borrado.
- Política de desactivación: sin trigger automático; lógica en app (impedir asociaciones a padres inactivos).

### Autenticación y Sesiones
- `usuario.login` + `usuario.email` ambos únicos globales (doble acceso).
- `password_hash` con bcryptjs (salt implícito); nunca texto plano.
- `sesion`: token único, timestamp de expiración, flag `revocada` (logout sin borrar registro).
- Roles: ENUM 'administrador' / 'consulta' (lectura con restricción de acceso a hashes).

### Catálogos Controlados
- 3 tablas pequeñas: `cat_clase` (2 valores), `cat_criticidad` (5 valores), `cat_tipo` (11 valores).
- Insertadas en migración 002 con ON CONFLICT DO NOTHING (idempotente).
- FK en `servicio_n2` con NULL permitido (para servicios "en revisión").

### Servicios N1 y N2
- `servicio_n1`: código único global (SE.01 a SE.12, **12 total**).
- `servicio_n2`: código único global (SE.NN.NN, **46 total**), FK a N1.
- Campos opcionales: clase, criticidad, tipo (NULL si "en revisión" de filas 99-101).
- `descripcion`, `metrica`: opcionales (TEXT, VARCHAR).
- `minimo`, `maximo`: INT opcional; CHECK (minimo ≤ maximo) permite NULL en ambos.
- `seccion_responsable_id`: FK NOT NULL (siempre asignada).
- `usuario_responsable_id`: FK opcional (puede ser NULL si sin asignar).
- `excel_origen`: TEXT para traza (ej: "hoja=Servicios Externos; fila=5; rango=A5:B99").
- `estado`: ENUM 'activo', 'inactivo', 'en_revision' (para filas 99-101).

### Trazabilidad
- `import_log`: registra cada acción de importación (hoja, fila_rango, accion, transformaciones, observacion).
- `mapeo_codigo`: original (ej "SE.12.1") → normalizado (ej "SE.12.01").
- `mapeo_etiqueta`: original (ej "Análsis") → corregida (ej "Análisis").
- `evidencia_conflicto`: detalle de SE.12, filas 99-101, etc.; FK a import_log.

## Restricciones e Índices

### Base de Datos
- Todas las tablas idempotentes (CREATE IF NOT EXISTS).
- Transacciones por migración (BEGIN; ... COMMIT;).
- Índices en: código, estado, FK, búsquedas frecuentes (login, email, usuario).
- ENUMs: estado_enum, rol_enum, estado_servicio_enum, accion_import_enum (creados en 000, con DO/EXCEPTION para no fallar en reintentos).

### Lógica de Aplicación
- Baja lógica: desactivaciones sin borrado; app responsable de rechazar asociaciones a padres inactivos.
- Usuario inactivo: login rechazado en servidor (verificar `usuario.estado = 'activo'` en query).
- Sesión expirada: logout revoca sesión y genera excepto (verificar `sesion.expira < now()` y `sesion.revocada = true`).
- Usuario responsable de otro servicio: app verifica `usuario_responsable.puesto.seccion_id = seccion_responsable_id`.

## Estructura de Migraciones
- `000_init.sql`: enums, schema_migrations, tablas jerarquía (empresa → area → dept → sección → puesto).
- `001_auth.sql`: usuario, sesion.
- `002_catalogo.sql`: catálogos + inserts, servicio_n1, servicio_n2.
- `003_trazabilidad.sql`: import_log, mapeo_codigo, mapeo_etiqueta, evidencia_conflicto.

Todas idempotentes y ejecutables en orden sin reversión manual.

## Cambios Respecto a AGENTS.md §4
- **Tabla schema_migrations**: para control de ejecutadas.
- **Enums como tipos Postgres**: aprovecha validación nativa.
- **FK con ON DELETE CASCADE**: simplifica baja lógica.
- **Índices generosos**: mejor rendimiento en búsquedas y filtros (paso 7).
