#!/bin/sh
set -eu

if [ ! -f .env ]; then
  printf '%s\n' 'Falta .env. Copia .env.example a .env y configura valores locales.' >&2
  exit 1
fi

docker compose up --build -d
docker compose exec app npm run migrate
docker compose exec app npm run seed
docker compose exec app npm run import -- data/CatalogoServicios.xlsx
docker compose exec app npm run assign:responsables
