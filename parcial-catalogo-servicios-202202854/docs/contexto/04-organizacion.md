# Contexto 04 — CRUD Organización (2026-10-04)
**Herramienta:** Claude (chat web). **Fase:** paso 5 del plan.

## Qué se dio al asistente y por qué
- **Pasos 1-4 completados:** BD, migraciones, auth listo.
- **Especificación:** CRUD para Empresa, Área, Departamento, Sección, Puesto, Usuario (admin).
- **Restricciones:** validación de padres activos, política de baja lógica con dependencias, no permitir huérfanos.

## Decisiones de Diseño

### Repositorios
- **organizationRepository.js:** métodos por entidad (findAll, findById, create, update, countDependencies).
- **userAdminRepository.js:** métodos específicos de usuario (findAll, findById, create, update, getPuestoWithAncestors).

### Service (organizationService.js)
- Validaciones centralizadas: padre existe y está activo, código único dentro de padre, dependencias activas.
- Métodos: listEmpresas, getEmpresa, createEmpresa, updateEmpresa (valida: no desactivar si tiene áreas activas).
- Idem para Área, Departamento, Sección, Puesto.
- createUsuario: valida puesto existe y está activo; hash de contraseña.
- updateUsuario: solo nombre, rol, estado; no email/login.

### Routes (organization.js)
- Todos los endpoints requieren middleware `authMiddleware` + `authorize('administrador')`.
- GET /admin/empresas, GET /admin/empresas/:id, POST /admin/empresas, PUT /admin/empresas/:id.
- Idem para areas, puestos, usuarios.
- 201 en creación; 400 si validación falla; 404 si no existe; 500 si error interno.

### Política de Baja Lógica
- Documentada en docs/POLITICA_BAJA.md.
- Empresa no puede desactivarse si tiene áreas activas.
- Área, Departamento, Sección: idem con sus dependencias.
- Puesto: no puede desactivarse si tiene usuarios activos.
- Usuario: puede desactivarse sin restricción (pero no puede loguearse si inactivo).
- Crear hijo en padre inactivo: rechazado con 400.

## Estructura
- `src/repositories/organizationRepository.js` — queries por entidad + helpers (countDependencies, getAncestors).
- `src/repositories/userAdminRepository.js` — usuario queries + getPuestoWithAncestors (árbol completo).
- `src/services/organizationService.js` — validaciones, lógica de negocio.
- `src/routes/organization.js` — endpoints GET/POST/PUT.

## Criterios de Aceptación (Pruebas P04, P05)
- **P04 crear jerarquía:** Empresa → Área → Departamento → Sección → Puesto → Usuario; todo 201 OK; empresa derivada correcta.
- **P05 código duplicado/referencia inexistente:** Crear 2 áreas con mismo código en misma empresa → 400; asociar a empresa inexistente → 404; desactivar empresa con áreas activas → 400.
