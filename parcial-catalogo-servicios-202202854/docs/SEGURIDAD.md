# SEGURIDAD.md — Auditoría de código

**Fecha:** 2026-10-29 · **Commit:** `<SHA>` · **Rama:** main

## Hallazgos

| # | Sev | Archivo | Descripción | Estado |
|---|---|---|---|---|
| F1 | ALTA | `public/index.html`, `agente.html`, `tablero.html` | XSS en `innerHTML` con datos de usuario | abierto |
| F2 | ALTA | `src/services/authService.js:8` | `JWT_SECRET` con fallback hardcodeado | abierto |
| F3 | MEDIA | `src/services/ticketService.js` `addAttachment` | MIME spoofing | **cerrado (Ciclo 3)** |
| F4 | MEDIA | `src/routes/indicadores.js` | `/indicadores/tablero` sin auth | **cerrado (Ciclo 2)** |
| F5 | MEDIA | `src/services/workflowService.js` `vincular` | Sin `canView` en ticket destino | abierto |
| F6 | BAJA | `src/repositories/importRepository.js` `getCatalogValue` | Interpolación `${tabla}` | abierto |
| F7 | MEDIA | `src/routes/pausas.js` | Pausa en estado final | **cerrado (Ciclo 1)** |
| F8 | BAJA | `src/services/colaService.js` `canActOnCola` | `puede_administrar` dead flag para `consulta` | intencional |

## Ciclos de corrección

### Ciclo 1 — Pausa sobre ticket en estado final
- **Antes:** `POST /tickets/:id/pausar` → 201 en `cerrado`
- **Test:** `tests/integration/cycle1_pausa_cerrado.test.js` (P-C1, P-C1b)
- **Después:** 400
- **Impacto:** distorsión de aging/resolución en P17.
- **Criterio de salida:** P-C1 y P-C1b verdes, P17 sigue 10/10.
- **Iteraciones:** 1.
- **Intervención humana:** confirmar bloqueo duro.
- **Fallo provocado a propósito:** no.

### Ciclo 2 — Tablero accesible a `consulta`
- **Antes:** `GET /indicadores/tablero` → 200 para `rol='consulta'`
- **Test:** `tests/integration/cycle2_tablero_auth.test.js` (P-C2)
- **Después:** 403
- **Criterio de salida:** P-C2 verde.
- **Iteraciones:** 1.
- **Fallo provocado a propósito:** no.

### Ciclo 3 — MIME spoofing en adjuntos
- **Antes:** `.exe` disfrazado de PDF → 201
- **Test:** `tests/integration/cycle3_mime_spoof.test.js` (P-C3, P-C3b)
- **Después:** 400; PDF real → 201
- **Criterio de salida:** P-C3 y P-C3b verdes, P05/P15 siguen 16/16.
- **Iteraciones:** 1.
- **Fallo provocado a propósito:** no.

## Hallazgos abiertos — parche y test propuestos

- **F1 XSS**: `App.escapeHtml()` en `public/app.js` + escape en plantillas. Test: `POST /tickets` con `<script>` → 400 o título escapado.
- **F2 JWT_SECRET**: fail-fast en `authService.js` si `!process.env.JWT_SECRET` (salvo `NODE_ENV=test`). Test: spawn de Node sin env → exit ≠ 0.
- **F5 `vincular`**: `canView(user, destino)` → 404 si no se puede ver. Test: vincular a ticket ajeno → 404.
- **F6 `getCatalogValue`**: `TABLAS_PERMITIDAS = Set(['cat_clase','cat_criticidad','cat_tipo'])` + throw si no está. Test: `getCatalogValue('usuario', 'admin')` → throw.

## Fuera de alcance (deliberado)

- Rate limiting en `/auth/login` (requiere dependencia nueva).
- CSRF: tokens en `Bearer`, sin cookies.
- Helmet/CSP: mitigable con F1.