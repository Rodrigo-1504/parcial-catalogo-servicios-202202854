# Política de Baja Lógica

## Definición
La baja lógica es marcar un registro como inactivo (estado = false) sin eliminar físicamente el dato. Permite trazabilidad e historial.

## Reglas por Entidad

### Empresa
- **¿Puedo desactivar si tiene áreas activas?** NO
- **Validación:** Contar áreas con estado = 'activo'; si count > 0, rechazar con HTTP 400.
- **Mensaje:** "No se puede desactivar: N área(s) activa(s)"

### Área
- **¿Puedo desactivar si tiene departamentos activos?** NO
- **Validación:** Contar departamentos con estado = 'activo' dentro del área; si count > 0, rechazar.
- **Mensaje:** "No se puede desactivar: N departamento(s) activo(s)"

### Departamento
- **¿Puedo desactivar si tiene secciones activas?** NO
- **Validación:** Contar secciones con estado = 'activo'; si count > 0, rechazar.

### Sección
- **¿Puedo desactivar si tiene puestos activos?** NO
- **Validación:** Contar puestos con estado = 'activo'; si count > 0, rechazar.

### Puesto
- **¿Puedo desactivar si tiene usuarios activos?** NO
- **Validación:** Contar usuarios con estado = 'activo' en el puesto; si count > 0, rechazar.

### Usuario
- **¿Puedo desactivar si está activo?** SÍ (sin restricción)
- **Nota:** Usuario inactivo no puede iniciar sesión (validar en login: `usuario.estado = 'activo'`).

## Asociaciones
- **¿Puedo crear una nueva área en una empresa inactiva?** NO
- **Validación:** Antes de crear, verificar que el padre (empresa) esté activo (estado = 'activo'); si no, rechazar.
- **Mensaje:** "No se puede asociar a [entidad] inactiva"

## Implementación
1. **En servidor (no confiar en cliente):** Antes de desactivar, contar dependencias activas.
2. **Validación de FK:** Tabla tiene FK; BD rechaza asociaciones a padres no existentes.
3. **Validación de estado:** App valida estado del padre antes de permitir crear hijo.

## Ejemplos

### Caso 1: Desactivar empresa con áreas
```
PUT /admin/empresas/1
{ "estado": false }
→ 400 "No se puede desactivar: 3 área(s) activa(s)"
```

### Caso 2: Desactivar empresa sin áreas
```
PUT /admin/empresas/1
{ "estado": false }
→ 200 { "id": 1, "estado": "inactivo", ... }
```

### Caso 3: Crear área en empresa inactiva
```
POST /admin/areas
{ "empresa_id": 1, "codigo": "A01", "nombre": "Área Test" }
→ 400 "No se puede asociar a empresa inactiva"
```

### Caso 4: Desactivar usuario (sin restricción)
```
PUT /admin/usuarios/5
{ "estado": false }
→ 200 { "id": 5, "estado": "inactivo", ... }
```
