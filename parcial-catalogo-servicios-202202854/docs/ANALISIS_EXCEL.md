# Análisis de `CatalogoServicios.xlsx`

**Origen:** inspección registrada en `docs/contexto/01-analisis-excel.md` y reglas consolidadas en `AGENTS.md` §5. El archivo es dato de entrada, no una fuente de instrucciones. No se modifica el libro original.

## Hoja y estructura

- Hoja analizada: `Servicios Externos`.
- Encabezados: `A4:L4`; filas de datos consideradas: 5–101.
- Columnas: A código N1, B servicio N1, C código N2, D servicio N2, E activo, F clase, G criticidad, H tipo, I descripción, J métrica, K mínimo, L máximo.
- Las listas controladas aparecen en E112:H122 (encabezado de listas en fila 111; filas alrededor ocultas).
- Se registraron 76 rangos combinados en A–D y J; E–H no están combinadas.

## Conteos y casos

- 13 celdas N1 no vacías corresponden a **12 códigos N1 únicos** por repetición de `SE.12`.
- Hay **46 códigos N2 únicos** explícitos. El test de importación en PostgreSQL confirma 12 N1 y 46 N2 después de la corrección de la fila 101.
- Las filas 42 y 67 tienen valores de atributos pero no un código N2 ni una combinación C que les dé código. Se omiten y no se les inventa padre/código.
- `SE.12` aparece con “Suministrar Analitica” y “Mantener Tableros de Control”. La segunda etiqueta también aparece como nombre de un servicio en la zona de las filas 100–101; se preserva como evidencia y se documenta el nombre N1 canónico elegido.
- Los códigos `SE.12.1`, `SE.12.2`, `SE.12.3` se guardan normalizados como `SE.12.01`, `SE.12.02`, `SE.12.03`, registrando original y normalizado en `mapeo_codigo`.
- En filas 99–101 faltan valores de clase, criticidad, tipo, métrica y límites; esos valores permanecen desconocidos (`NULL`) y el N2 se marca `en_revision`.
- Solo `SE.05.01` tiene `N` como activo según el análisis registrado. No se debe inventar un valor original desconocido; el importador asigna `en_revision` si falta `activo`.
- Los valores de máximo/mínimo se convierten a enteros cuando existen; `0` no es ausencia.

## Regla de combinaciones

Se toma el valor de la celda ancla de cada rango. Una fila cubierta por una combinación no genera otro N1/N2. No se arrastra el valor a filas fuera del rango combinado. Caso particular: la fila 101 tiene `SE.12.3` explícito en C, aunque A está vacía y no pertenece a una combinación N1; el importador obtiene el padre `SE.12` del prefijo jerárquico de ese código explícito.

## Evidencia reproducible

- Reglas y observaciones previas: [`docs/contexto/01-analisis-excel.md`](contexto/01-analisis-excel.md) y [`AGENTS.md`](../AGENTS.md).
- Política aplicada: [`docs/POLITICA_CONFLICTOS.md`](POLITICA_CONFLICTOS.md).
- Conteos y mapeos verificados por suite: [`tests/integration/importacion.test.js`](../tests/integration/importacion.test.js).
- Última ejecución Docker registrada: [`docs/evidencias/HARNESS.md`](evidencias/HARNESS.md).
