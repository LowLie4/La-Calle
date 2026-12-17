#!/usr/bin/env bash
# Prepara un Postgres en Docker con una imitación de Supabase, aplica las migraciones, comprueba los permisos
# y ejecuta los tests del servidor contra él. Uso: herramientas/probar-bd.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PUERTO_BD="${PUERTO_BD:-54329}"
if ! docker ps --format '{{.Names}}' | grep -qx la-calle-bd; then
  docker rm -f la-calle-bd >/dev/null 2>&1 || true
  docker run -d --name la-calle-bd -e POSTGRES_PASSWORD=prueba -p "$PUERTO_BD:5432" postgres:16-alpine >/dev/null
  until docker exec la-calle-bd pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
  sleep 1
fi
docker exec la-calle-bd psql -U postgres -q -c "drop database if exists prueba" -c "create database prueba"
for f in supabase/pruebas/00_imitacion_supabase.sql supabase/migrations/*.sql supabase/pruebas/10_permisos.sql; do
  echo "· $f"
  docker exec -i la-calle-bd psql -U postgres -d prueba -v ON_ERROR_STOP=1 -q < "$f"
done
BD_PRUEBA="postgres://postgres:prueba@localhost:$PUERTO_BD/prueba" node --test tests/servidorPostgres.test.js
