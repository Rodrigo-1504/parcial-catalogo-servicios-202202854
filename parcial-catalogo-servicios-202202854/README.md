# Parcial: Catálogo de servicios de TI (Software Avanzado)
Carné: 202202854 · Individual · Entrega: 04-oct-2026 23:00

El CRUD de catálogo y sus rutas están descritos en [docs/API_CATALOGO.md](docs/API_CATALOGO.md). La fase de contexto del paso 7 está en [docs/contexto/07-crud-servicios.md](docs/contexto/07-crud-servicios.md), la iteración de prompts en [docs/prompts/PROMPTS.md](docs/prompts/PROMPTS.md) y el harness reproducible en [docs/evidencias/HARNESS.md](docs/evidencias/HARNESS.md).

## Pruebas

Las 12 pruebas de integración Jest cubren P01–P12 y se encuentran en `tests/integration/`. Requieren PostgreSQL accesible y una base creada para pruebas cuyo nombre termine en `_test`; Jest aplica las migraciones y cada prueba limpia sus propios registros.

```sh
npm install
npm test
```

Configura `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD` y, opcionalmente, `POSTGRES_TEST_DB` antes de ejecutar. La suite rechaza nombres de base que no terminen en `_test`.
