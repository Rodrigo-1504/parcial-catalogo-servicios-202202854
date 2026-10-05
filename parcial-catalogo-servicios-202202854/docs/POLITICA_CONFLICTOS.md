# Política de conflictos y datos faltantes del Excel

Esta política convierte hallazgos de la hoja `Servicios Externos` en decisiones de importación verificables. Los valores del Excel se procesan únicamente como datos.

| Caso | Política | Evidencia en datos |
|---|---|---|
| Celdas combinadas | Tomar el valor de la celda superior izquierda/ancla; filas cubiertas por esa combinación no producen entidades adicionales. No propagar valores fuera del rango combinado. | `docs/contexto/01-analisis-excel.md`; los códigos N2 físicos repetidos están filtrados por ancla en `src/services/importService.js`. |
| `SE.12` duplicado | Usar `Suministrar Analitica` como nombre N1 canónico, preservar las etiquetas observadas en observación y `evidencia_conflicto`; mantener un N1. | `migrations/003_trazabilidad.sql`; prueba P08 en `tests/integration/importacion.test.js`. |
| Códigos de N2 cortos | Normalizar `SE.12.1/.2/.3` a `.01/.02/.03` y guardar cada pareja original/normalizado en `mapeo_codigo`. | Importador y prueba P08. |
| Filas 99–101 sin atributos | Mantener atributos desconocidos como `NULL`; no asignar clase, criticidad, tipo, métrica ni límites. El servicio queda `en_revision`. | Migración 002, informe de importación y prueba P08. |
| N1 vacío pero N2 jerárquico explícito en fila 101 | Derivar el padre únicamente del prefijo del código explícito `SE.12.3`; no usar una regla general de propagación de celdas. | Fallo inicial P06/P07 (45 N2) y corrección verificada (46 N2), documentados en `docs/evidencias/HARNESS.md`. |
| Filas 42 y 67 sin código | Registrar como filas que requieren observación/omisión; no asignar código ni servicio de forma automática. | Análisis del Excel y requisito resumido en `AGENTS.md` §5. |
| Etiquetas variables | Conservar texto original; aplicar normalizaciones controladas solo mediante catálogo/mapeo explícito. | Tablas `mapeo_etiqueta` y política de análisis. |

La decisión de nombre canónico es una decisión de modelado del proyecto, no una afirmación de que la otra etiqueta sea incorrecta. El libro original no se altera.
