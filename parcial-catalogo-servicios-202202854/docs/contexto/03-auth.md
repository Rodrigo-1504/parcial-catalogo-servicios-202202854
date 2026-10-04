# Contexto 03 — Autenticación Local (2026-10-04)
**Herramienta:** Claude (chat web). **Fase:** paso 4 del plan.

## Qué se dio al asistente y por qué
- **Pasos 1-3 completados:** BD diseñada, migraciones SQL listas.
- **Especificación de paso 4:** endpoints POST /auth/login, middleware JWT, autorización por roles, script de cuentas demo.
- **Restricciones:** bcrypt salt ≥10, JWT exp ≤ 1h, mensajes genéricos en 401, sin revelar si usuario existe.

## Decisiones de Diseño

### Hash y Contraseña
- **bcryptjs** con 10 rondas (recomendado; 10+ es seguro).
- Salt automático generado por bcrypt; nunca texto plano en BD.
- Password en login: hash contra password_hash con bcrypt.compare().

### JWT
- **Secret:** generado en .env (JWT_SECRET); no hardcodeado en código.
- **Payload:** {id, login, rol} (sin password, sin email).
- **Expiración:** 1h (JWT_EXPIRES_IN = "1h").
- **Formato:** Authorization: Bearer <token> (req.headers.authorization).

### Autenticación y Autorización
- **authMiddleware:** extrae token de header, verifica con jwt.verify(), inyecta req.user.
- **authorize(...roles):** middleware que rechaza roles insuficientes con 403.
- **Rutas públicas:** /auth/login (POST), /health (GET sin protección).
- **Rutas protegidas:** /me (GET usuario autenticado), /admin/usuarios (GET solo admin).

### Logout
- **Implementación simplificada:** cliente descarta el token.
- **Alternativa:** tabla de blacklist (no implementada en paso 4; se puede agregar en paso 7).

### Cuentas Demo
- **Creadas por script:** `npm run seed:demo`.
- **Estructura previa:** script crea empresa → área → dept → sección → puesto (si no existen).
- **2 cuentas:**
  - Admin: usuario `admin`, email `admin@catalogo.local`, rol `administrador`.
  - Consultor: usuario `consultor`, email `consultor@catalogo.local`, rol `consulta`.
- **Contraseñas:** en .env.example (solo referencia); no en Git.
- **Almacenadas:** en BD con hash bcrypt; scripts calcula hash en tiempo de creación.

## Estructura de Código
- `src/config/database.js` — Pool conexión PostgreSQL.
- `src/repositories/userRepository.js` — queries usuario (findByLoginOrEmail, findById, create).
- `src/services/authService.js` — lógica criptográfica y tokens (hashPassword, comparePassword, generateToken, verifyToken, login).
- `src/middleware/auth.js` — middleware JWT: extrae token, verifica, inyecta req.user.
- `src/middleware/authorize.js` — middleware autorización: rechaza roles insuficientes.
- `src/routes/auth.js` — endpoints POST /auth/login, POST /auth/logout.
- `src/index.js` — servidor Express: monta rutas, middleware, error handler.
- `scripts/runMigrations.js` — ejecuta SQL en orden, registra en schema_migrations.
- `scripts/createDemoAccounts.js` — crea cuentas demo (admin, consultor).

## Criterios de Aceptación (Pruebas P01-P03)
- **P01 login válido/inválido:** usuario/contraseña correctos → token; incorrectos → 401 genérico.
- **P02 sin sesión, logout, usuario inactivo:** sin token → 401; token revocado/expirado → 401; usuario.estado = 'inactivo' → 401.
- **P03 consulta intenta modificar:** GET /me → 200; POST /admin/usuarios (consulta) → 403; PUT/DELETE cualquier (consulta) → 403.
