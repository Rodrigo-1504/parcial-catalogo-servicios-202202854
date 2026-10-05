# Paso 7: CRUD Servicios + Búsqueda + Filtros + Responsables

**Estado:** Implementado y validado con las pruebas P09–P11 de integración (2026-10-04).
**Archivos:** `src/repositories/servicioRepository.js`, `src/services/servicioService.js`, `src/routes/servicios.js`, `src/index.js`

## Decisiones técnicas

### 1. Filtros combinables
- Parámetros query: `n1_id`, `estado`, `clase`, `criticidad`, `tipo`, `search`
- `clase`, `criticidad`, `tipo` aceptan lista CSV: `?clase=RECURRENTE,A_DEMANDA`
- `search` busca en código y nombre (ILIKE, case-insensitive)
- Todos filtros son AND (requieren cumplir todos)

### 2. Búsqueda por código / nombre
- Código: búsqueda exacta parcial (`SE.12` → `SE.12`, `SE.12.01`, etc.)
- Nombre: búsqueda fuzzy case-insensitive (`Analitica` → `"Suministrar Analitica"`)
- Query: `sn2.codigo ILIKE '%search%' OR sn2.nombre ILIKE '%search%'`

### 3. Paginación
- `page`, `limit` opcionales; defaults: `page=1`, `limit=20`
- Retorna: `{servicios, total, pagina, limite}`
- Offset: `(page - 1) * limit`

### 4. Validaciones min/max
- Si ambos presentes: `minimo <= maximo`; error 400 si no
- Si solo uno presente: permitido (NULL ≠ 0)
- Validación en servicio + BD constraint

### 5. Asignación de responsables
- Sección: opcional al crear/editar; si se asigna debe existir y estar activa
- Usuario: opcional; si se asigna requiere sección y su puesto debe pertenecer a ella
- Validación: `usuario.puesto.seccion_id == seccion_id`

### 6. Catálogos
- Validación por nombre (Clase, Criticidad, Tipo) contra tablas `cat_*`
- Error 400 si no existen

## Endpoints

### N1: Lectura
```
GET  /catalogo/servicios-n1
GET  /catalogo/servicios-n1/:id (+ N2s)
```

### N1: Admin
```
POST /admin/servicios-n1
PUT  /admin/servicios-n1/:id
DELETE /admin/servicios-n1/:id  (baja lógica)
```

### N2: Lectura
```
GET /catalogo/servicios-n2
  ?page=1&limit=20&n1_id=12&estado=true&clase=RECURRENTE&criticidad=High&tipo=Backend&search=Analiti

GET /catalogo/servicios-n2/:id
```

### N2: Admin
```
POST /admin/servicios-n2
PUT  /admin/servicios-n2/:id
DELETE /admin/servicios-n2/:id  (baja lógica)
PATCH /admin/servicios-n2/:id/responsables
```

### N2: Responsables
```
GET /catalogo/servicios-n2/:id/responsables
```

## Ejemplos de uso

### Crear N2 con mínimo/máximo
```bash
curl -X POST http://localhost:3000/admin/servicios-n2 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "codigo_n2": "SE.12.04",
    "nombre_n2": "Nuevo Análisis",
    "n1_id": 1,
    "clase": "RECURRENTE",
    "criticidad": "High",
    "tipo": "Backend",
    "metrica": "horas",
    "minimo": 100,
    "maximo": 500,
    "estado": true,
    "seccion_id": 5
  }'
```

### Crear N2 con mínimo > máximo (error 400)
```bash
curl -X POST http://localhost:3000/admin/servicios-n2 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "codigo_n2": "SE.12.05",
    "nombre_n2": "Error Test",
    "n1_id": 1,
    "clase": "RECURRENTE",
    "criticidad": "High",
    "tipo": "Backend",
    "minimo": 500,
    "maximo": 100
  }'
# → 400: "Mínimo no puede ser mayor que máximo"
```

### Buscar servicios por clase y criticidad
```bash
GET /catalogo/servicios-n2?clase=RECURRENTE,A_DEMANDA&criticidad=High&page=1&limit=10
```

### Buscar por código
```bash
GET /catalogo/servicios-n2?search=SE.12
# Retorna: SE.12, SE.12.01, SE.12.02, etc.
```

### Asignar responsable
```bash
curl -X PATCH http://localhost:3000/admin/servicios-n2/1/responsables \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "seccion_id": 5,
    "usuario_id": 2
  }'
```

### Asignar usuario de otra sección (error 400)
```bash
curl -X PATCH http://localhost:3000/admin/servicios-n2/1/responsables \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "seccion_id": 5,
    "usuario_id": 3  # usuario.puesto.seccion_id != 5
  }'
# → 400: "Usuario no pertenece a la sección especificada"
```

## Pruebas (P09–P11)

- **P09:** POST con `minimo=100`, `maximo=50` → 400; probado en `tests/integration/catalogo.test.js`.
- **P10:** clase/criticidad/tipo/N1/estado combinables; comprobación de página 3 con 30 filas y límite 10 → 10 filas; probado en `tests/integration/catalogo.test.js`.
- **P11:** PATCH con usuario activo de otra sección → 400; probado en `tests/integration/catalogo.test.js`.
- Resultado observado: `POSTGRES_PORT=54329 npm test` → 12 tests aprobados en las cinco suites. El ciclo y límite P12 están en `docs/evidencias/HARNESS.md`.

El estado N2 se devuelve como enum (`activo`, `inactivo`, `en_revision`) para no confundir datos pendientes de revisión con servicios inactivos. Un cambio de `codigo_n2` mediante PUT requiere `justificacion_codigo`.

## Trazabilidad (IA)

- Repositorio: queries complejas con filtros, paginación, búsqueda
- Servicio: centralización de validaciones (catálogos, min/max, sección/usuario)
- Rutas: separación de concerns (auth, admin), manejo de errores

## Continuidad
Las pruebas P01–P12 se implementaron con Jest + Supertest en `tests/integration/`; evidencia y límites en `docs/evidencias/HARNESS.md`. El siguiente paso del plan es Docker y recuperación de volumen.