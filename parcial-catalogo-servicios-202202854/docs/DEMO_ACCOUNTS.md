# Cuentas Demo

Las cuentas se crean idempotentemente al ejecutar `npm run seed`, `npm run seed:demo` o `npm run create-demo-accounts`. Los nombres y contraseñas provienen de `.env` (`DEMO_ADMIN_USER`, `DEMO_ADMIN_PASS`, `DEMO_CONSUL_USER`, `DEMO_CONSUL_PASS`).

## Administrador

- **Usuario de ejemplo:** `admin`
- **Email de ejemplo:** `admin@catalogo.local`
- **Contraseña de ejemplo:** `adminDemo123`
- **Rol:** administrador

Acceso a: CRUD usuarios, organización, catálogos.

## Consultor

- **Usuario de ejemplo:** `consultor`
- **Email de ejemplo:** `consultor@catalogo.local`
- **Contraseña de ejemplo:** `consultorDemo123`
- **Rol:** consulta

Acceso a: lectura de catálogos, lectura de servicios (sin acceso a hashes de usuarios).

---

**Nota:** Son credenciales de demostración definidas en `.env.example`; cámbialas antes de cualquier despliegue compartido.
