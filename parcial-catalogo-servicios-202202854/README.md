# Parcial: Catálogo de servicios de TI (Software Avanzado)
Carné: 202202854 · Individual · Entrega: 04-oct-2026 23:00

El CRUD de catálogo y sus rutas están descritos en [docs/API_CATALOGO.md](docs/API_CATALOGO.md). La fase de contexto del paso 7 está en [docs/contexto/07-crud-servicios.md](docs/contexto/07-crud-servicios.md), la iteración de prompts en [docs/prompts/PROMPTS.md](docs/prompts/PROMPTS.md) y el harness reproducible en [docs/evidencias/HARNESS.md](docs/evidencias/HARNESS.md).

## Docker

Requiere Docker Engine y Docker Compose v2.0 o posterior. Desde un clon limpio:

```sh
cp .env.example .env
```

Reemplaza `JWT_SECRET` y `DB_PASSWORD` por valores locales propios antes de iniciar. `.env` está ignorado por Git; `.env.example` solo contiene valores de demostración.
Compose usa el target `integration` para que `npm test` y Jest estén disponibles dentro de `app`; el target final `production` del Dockerfile instala solo dependencias de ejecución.

```sh
docker compose up --build -d
docker compose ps
docker compose exec app npm run migrate
docker compose exec app npm run seed
docker compose exec app npm run import -- data/CatalogoServicios.xlsx
docker compose exec app npm run assign:responsables
```

La aplicación queda en `http://localhost:3000`; PostgreSQL se publica en el puerto `DB_PORT` (predeterminado `5432`). Las migraciones también se ejecutan al arrancar `app`. `seed` y `create-demo-accounts` preparan la organización demo y las cuentas; ambos nombres ejecutan el mismo seed idempotente.

Para consultar el catálogo, primero inicia sesión y reutiliza el token Bearer:

```sh
curl -X POST http://localhost:3000/auth/login \
	-H 'Content-Type: application/json' \
	-d '{"usuario":"admin","contraseña":"adminDemo123"}'
curl http://localhost:3000/catalogo/servicios-n2 \
	-H 'Authorization: Bearer <token>'
```

Comandos operativos:

```sh
docker compose logs -f app
docker compose logs -f db
docker compose restart
docker compose down
```

`docker compose down` conserva `postgres_data`; `docker compose down -v` elimina ese volumen y destruye los datos. No ejecutes la variante `-v` para un apagado normal.

## Pruebas

Las 12 pruebas de integración Jest cubren P01–P12 y se encuentran en `tests/integration/`. Requieren PostgreSQL accesible y la base aislada `catalogo_test`, creada por `scripts/init-db.sql` en el primer arranque del volumen. Jest aplica las migraciones y cada prueba limpia sus propios registros.

```sh
npm install
npm test
```

Desde Docker ejecuta `docker compose exec app npm test` o `docker compose exec app npm run test:integration`. En host configura las variables `DB_*` o `POSTGRES_*` para el servidor de prueba. La suite fija `POSTGRES_TEST_DB=catalogo_test` y rechaza nombres que no terminen en `_test`.

## Frontend

El frontend es HTML+JS estático servido por Express (`public/`). Sin build step ni framework. Requiere rebuild tras cambios:

```bash
docker compose up --build -d
```