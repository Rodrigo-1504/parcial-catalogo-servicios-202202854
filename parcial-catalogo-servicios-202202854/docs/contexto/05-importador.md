# Contexto 05 — Importador Excel (2026-10-04)
**Herramienta:** Claude (chat web). **Fase:** paso 6 del plan.

## Qué se dio al asistente y por qué
- **Pasos 1-5 completados:** BD, auth, CRUD organización listos.
- **Especificación:** Importador CLI que lee Excel "Servicios Externos", aplica reglas del análisis, inserta N1+N2, es repetible.
- **Requisitos:** Manejar celdas combinadas, SE.12 con nombre canónico, filas 99-101 sin atributos, trazabilidad.

## Decisiones de Diseño

### Entrada
- Archivo: `data/CatalogoServicios.xlsx` (suministrado; no modificar).
- Hoja: "Servicios Externos".
- Rango: filas 5-101 (encabezados en A4:L4).

### Procesamiento
- **ExcelJS**: lectura nativa de Excel, acceso directo a celdas y valores.
- **Celdas combinadas**: ExcelJS maneja automáticamente; se obtiene el valor de la celda ancla.
- **SE.12**: nombre canónico "Suministrar Analitica" aplicado en lógica (no en Excel).
- **Filas 99-101**: si faltan clase/criticidad/tipo, se importan con estado `en_revision` (no se inventan valores).
- **Códigos N1/N2**: se conservan como texto (ej: "SE.12.1").
- **Búsqueda de catálogos**: JOIN con cat_clase, cat_criticidad, cat_tipo para obtener IDs.

### Repetibilidad
- Buscar N1 por código; si existe, omitir (no duplicar).
- Buscar N2 por código; si existe, omitir (no actualizar en paso 6, pero schema permite UPDATE en futuro).
- Resultado: primer import 12 N1 + 46 N2 creados; segundo import: todos omitidos.

### Trazabilidad
- Tabla `import_log`: registra hoja, fila, acción ("creado"), observación.
- excel_origen en servicio_n2: hoja + fila + código.
- Observaciones de conflictos (SE.12, filas vacías) se guardan en reporte.

### Reporte
- Stdout + archivo `docs/IMPORT_REPORT.md`.
- Formato: resumen (N1/N2 creados/omitidos), observaciones, errores.
- Ejemplo:
  ```
  === IMPORTACIÓN CATÁLOGO ===
  Archivo: data/CatalogoServicios.xlsx
  Fecha: 2026-10-04 ...
  
  N1: 12 creados
  N2: 46 creados
  
  OBSERVACIONES:
    • SE.12: resuelto a "Suministrar Analitica"
    • Fila 99: atributos vacíos → estado 'en_revision'
  ```

## Estructura
- `src/services/importService.js` — clase ImportService con método importCatalog(filePath).
- `src/cli/importCatalog.js` — script ejecutable: lee filePath de argumento, llama importService, imprime reporte.
- `scripts/importCatalog.js` — wrapper para `npm run import` (igual al CLI, pero sin el shebang).

## Criterios de Aceptación (Pruebas P06-P08)
- **P06 importar:** 12 N1 + 46 N2 creados; resultado = "12 creados, 46 creados".
- **P07 reimportar:** 0 nuevos; resultado = "0 creados, 58 omitidos".
- **P08 SE.12 y vacíos:** SE.12 aparece una sola vez en BD; filas 99-101 con estado `en_revision`; observaciones registradas.
