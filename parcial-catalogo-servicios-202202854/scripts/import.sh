#!/bin/sh
set -eu

file=${1:-data/CatalogoServicios.xlsx}
docker compose exec app npm run import -- "$file"
