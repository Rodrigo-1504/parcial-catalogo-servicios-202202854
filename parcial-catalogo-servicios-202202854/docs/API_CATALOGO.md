# API del catálogo de servicios

Todas las rutas requieren `Authorization: Bearer <token>`. Las consultas permiten roles `administrador` y `consulta`; las escrituras solo permiten `administrador`.

## Servicios N1

| Método | Ruta | Resultado |
|---|---|---|
| GET | `/catalogo/servicios-n1` | Lista `{id, codigo, nombre, estado}`; estado booleano |
| GET | `/catalogo/servicios-n1/:id` | N1 con `servicios_n2` relacionados |
| POST | `/admin/servicios-n1` | Crea `{codigo, nombre, estado}`; `estado` predeterminado `true` |
| PUT | `/admin/servicios-n1/:id` | Actualiza `codigo`, `nombre` o `estado` |
| DELETE | `/admin/servicios-n1/:id` | Baja lógica |

## Servicios N2

| Método | Ruta | Resultado |
|---|---|---|
| GET | `/catalogo/servicios-n2` | Lista paginada, filtros combinables y búsqueda |
| GET | `/catalogo/servicios-n2/:id` | Ficha con los campos N2 y objeto `n1` relacionado |
| GET | `/catalogo/servicios-n2/:id/responsables` | IDs y nombres de responsables |
| POST | `/admin/servicios-n2` | Crea con `codigo_n2`, `nombre_n2`, `n1_id`, `clase`, `criticidad`, `tipo` y campos opcionales |
| PUT | `/admin/servicios-n2/:id` | Actualización parcial; cambiar `codigo_n2` requiere `justificacion_codigo` |
| DELETE | `/admin/servicios-n2/:id` | Baja lógica (`inactivo`) |
| PATCH | `/admin/servicios-n2/:id/responsables` | Asigna sección activa y usuario opcional de esa sección |

Ejemplo de creación N2:

```json
{
  "codigo_n2": "SE.13.01",
  "nombre_n2": "Analítica operacional",
  "n1_id": 13,
  "clase": "RECURRENTE",
  "criticidad": "High",
  "tipo": "Backend",
  "descripcion": "Procesamiento de datos",
  "metrica": "Horas",
  "minimo": 1,
  "maximo": 100,
  "estado": true,
  "seccion_id": 7,
  "usuario_id": 21
}
```

`seccion_id` y `usuario_id` son opcionales; usuario requiere sección. Los nombres de catálogos aceptan sus IDs o etiquetas, tolerando espacios/guiones bajos para clase y tipo. El N1 debe existir y estar activo. La sección y el usuario asignados deben estar activos; el puesto del usuario debe pertenecer a la sección indicada. Si ambos límites existen, `minimo <= maximo`; ausencia y `null` se guardan como SQL `NULL`, no como cero.

## Búsqueda y filtros

`GET /catalogo/servicios-n2` acepta parámetros combinables:

- `page=1`, `limit=20`; límites válidos: página desde 1, límite de 1 a 100.
- `n1_id=12`.
- `estado=true|false|ambos`; `en_revision` se conserva y se devuelve como estado enum.
- `clase=RECURRENTE,A_DEMANDA`.
- `criticidad=High,Normal`.
- `tipo=Backend,Reporting`.
- `search=SE.12` busca parcialmente en código y nombre con `ILIKE`.

Respuesta: `{servicios, total, pagina, limite}`. Cada servicio incluye códigos y nombres N1/N2, clase, criticidad, tipo, métrica, límites, estado, descripción y nombres de responsables.

Los errores de validación son `400`, los recursos inexistentes `404`, la falta de sesión `401` y un rol no autorizado `403`.

## Pruebas de integración

Las suites están en `tests/integration/`. Requieren PostgreSQL accesible y una base de prueba cuyo nombre termine en `_test`; la preparación aplica migraciones idempotentes y cada prueba elimina solo sus registros. Consulta `docs/evidencias/HARNESS.md` para el comando y los límites de P12.
