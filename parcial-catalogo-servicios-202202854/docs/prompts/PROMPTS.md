# Prompts y mejora iterativa

## Iteración de Mejora 3 — Pruebas de integración P01–P12

**Fecha de trabajo:** 2026-10-04 (fecha indicada para esta fase del parcial).  
**Herramienta:** GitHub Copilot en VS Code.  
**Modelo:** no expuesto por el entorno de ejecución; no se atribuye un modelo no verificado.

### Problema observado
El autor reportó: “Paso anterior: obtuve solo package.json, faltan tests/integration/*.test.js”. Al ejecutar el comando de pruebas en el estado inicial de esta iteración, `npm test` detectó 0 tests. La carpeta `tests/` existía, pero no contenía suites ejecutables.

### Prompt inicial (evidencia disponible)
El texto literal del prompt que produjo el estado anterior no está guardado en el repositorio ni en el historial disponible para esta iteración. El fragmento verificable reportado por el autor fue: `Paso anterior: obtuve solo package.json, faltan tests/integration/*.test.js`. No se reconstruye ni presenta como cita exacta un prompt que no se conserva.

### Prompt revisado

> Implementa el Paso 8 como suites de integración Jest en `tests/integration/`: `auth.test.js` para P01–P03, `organizacion.test.js` para P04–P05, `importacion.test.js` para P06–P08, `catalogo.test.js` para P09–P11 y `persistencia.test.js` para P12. Usa Supertest contra la app Express y PostgreSQL de prueba aislado. Cada prueba prepara y limpia sus propios datos; aborta si el nombre de la BD no termina en `_test`. Configura `npm test` para ejecutar Jest. Cubre login válido/inválido, sesión ausente/revocada/usuario inactivo, permisos de consulta, jerarquía y duplicados, importación inicial/repetida/conflictos, mínimo mayor que máximo, filtros combinables/paginación, responsable de otra sección y persistencia al reconectar. No afirmes ejecuciones ni resultados que no se hayan realizado.

### Criterio de aceptación
`npm test` ejecuta 12 casos automatizados distribuidos en cinco archivos, verifica la BD aislada y reporta todos los casos aprobados. Para P12, esta iteración comprueba que el registro persiste al abrir una nueva conexión al mismo PostgreSQL; no equivale a reiniciar un contenedor o volumen.

### Resultado comprobado
La primera ejecución de las cinco suites tuvo 9 casos aprobados y 3 fallos en importación: se insertaron 45 N2 en vez de 46. El análisis del archivo identificó que la fila 101 tenía código `SE.12.3` explícito, pero celda N1 vacía; se resolvió el padre mediante el prefijo jerárquico del código, sin propagar un valor de celda combinada. Tras la corrección, `POSTGRES_PORT=54329 npm test` reportó 5 suites aprobadas y 12 tests aprobados contra PostgreSQL 16 efímero.
