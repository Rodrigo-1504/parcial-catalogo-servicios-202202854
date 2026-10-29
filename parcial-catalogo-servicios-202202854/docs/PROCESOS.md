# Procesos, colas y política de asignación

## 1. Procesos y colas

Cada **proceso** agrupa un flujo de trabajo (7 en total). Cada **cola** pertenece a
**exactamente un proceso** (`cola.proceso_id NOT NULL`, migración 005). Un proceso
puede tener varias colas para distintos niveles de soporte o turnos.

| Proceso | Cola por defecto | Nivel |
|---|---|---|
| `nuevos_servicios` | `COLA-NUEVOS_SERVICIOS` | 1 |
| `cambios` | `COLA-CAMBIOS` | 1 |
| `incidentes` | `COLA-INCIDENTES` | 1 |
| `eventos` | `COLA-EVENTOS` | 1 |
| `problemas` | `COLA-PROBLEMAS` | 1 |
| `accesos` | `COLA-ACCESOS` | 1 |
| `servicios_tecnologia` | `COLA-SERVICIOS_TECNOLOGIA` | 1 |

## 2. Política de asignación: **MIXTA**

El sistema implementa una política **mixta**, configurable por cola:

- **Manual** — un agente autorizado ejecuta `POST /agente/tickets/:id/asignar`
  para tomar un ticket específico.
- **Automática por reclamo** — un agente ejecuta `POST /agente/colas/:id/tomar`.
  El servidor selecciona **el siguiente ticket elegible** usando el orden
  determinista descrito en §3.
- **Coexistencia segura** — ambas vías usan la misma atomicidad
  (ver §4), por lo que no hay doble asignación.

El administrador puede forzar reasignación al **desactivar** una cola
(ver §6).

## 3. Orden determinista (automático)

`POST /agente/colas/:id/tomar` selecciona:

```sql
ORDER BY
  COALESCE(ticket_prioridad.orden, 999) ASC,   -- crítica=1 primero
  ticket.fecha_creacion ASC,                    -- más antiguo primero
  ticket.id ASC                                 -- desempate estable