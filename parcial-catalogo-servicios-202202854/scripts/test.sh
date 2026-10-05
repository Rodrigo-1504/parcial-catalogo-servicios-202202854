#!/bin/sh
set -eu

if [ -z "${POSTGRES_TEST_DB:-}" ]; then
  export POSTGRES_TEST_DB=catalogo_test
fi
case "$POSTGRES_TEST_DB" in
  *_test) ;;
  *) printf '%s\n' 'POSTGRES_TEST_DB debe terminar en _test.' >&2; exit 1 ;;
esac
if [ -n "${DB_NAME:-}" ] && [ "$POSTGRES_TEST_DB" = "$DB_NAME" ]; then
  printf '%s\n' 'La BD de pruebas debe ser distinta de DB_NAME.' >&2
  exit 1
fi

docker compose exec -e POSTGRES_TEST_DB="$POSTGRES_TEST_DB" app npm test
