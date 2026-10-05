# Historial de contexto del proyecto

Este índice resume cómo evolucionó el contexto de trabajo disponible para las fases. Las etiquetas v1.0/v2.0/v3.0 se asignan retrospectivamente a partir de commits y notas existentes; no son snapshots históricos independientes de `AGENTS.md`.

| Versión de contexto | Evidencia temporal | Estado resumido |
|---|---|---|
| v1.0 | Commit `7879a7e` (2026-10-04 15:28 -06:00) | Enunciado, límites, análisis Excel, modelo y migraciones iniciales. |
| v2.0 | Commits `c757b99` (15:43) y `6a46470` (18:29) | Auth, organización e importador; notas de fases `03` a `05`. |
| v3.0 | Commits `5818705` (22:56) y `f80fa03` (23:24); correcciones y Docker en el árbol de trabajo actual | CRUD de catálogo, pruebas Jest P01–P12, Docker y resolución final. Los archivos Docker de esta última iteración no están aún en un commit. |

## Actualizaciones justificadas

1. **Análisis Excel → modelo/importador.** Se encontraron 12 códigos N1 únicos pese a la repetición de SE.12; celdas combinadas que no deben multiplicar servicios; filas 42 y 67 sin código utilizable; y códigos `SE.12.1/.2/.3`. El contexto fijó un nombre canónico, la política de no inventar padres y el mapeo de códigos.
2. **Primera suite de importación → corrección de fila 101.** Una ejecución de integración obtuvo 45 N2 y falló P06–P08. El registro del test y la corrección documentan que `SE.12.3` sí contiene un prefijo N1 explícito aunque la columna A de esa fila esté vacía; se usó ese prefijo, no propagación de una celda combinada.
3. **Paso de app a Compose.** El runtime usaba `POSTGRES_*` mientras Compose exponía `DB_*`; P12 falló al abrir su conexión nueva en contenedor. Se alinearon las variables y se protegió que la BD de test sea diferente de `DB_NAME`.

## Fuentes de contexto

- [`../../AGENTS.md`](../../AGENTS.md): alcance, reglas de confianza, requisitos y comandos.
- [`01-analisis-excel.md`](01-analisis-excel.md) y [`../ANALISIS_EXCEL.md`](../ANALISIS_EXCEL.md): hallazgos de la hoja.
- [`02-modelo-datos.md`](02-modelo-datos.md), [`03-auth.md`](03-auth.md), [`04-organizacion.md`](04-organizacion.md), [`05-importador.md`](05-importador.md), [`07-crud-servicios.md`](07-crud-servicios.md): decisiones por fase.
- [`../prompts/PROMPTS.md`](../prompts/PROMPTS.md): prompts conservados y límites de reconstrucción.
- [`../evidencias/HARNESS.md`](../evidencias/HARNESS.md): comandos y resultados efectivamente observados.

Las notas `06-catalogo.md` y algunos resúmenes preliminares mencionados durante el trabajo no están en el estado actual del repositorio. No se presentan como archivos entregados.
