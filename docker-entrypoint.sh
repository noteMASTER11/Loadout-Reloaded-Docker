#!/bin/sh
set -e

# Wait for MySQL to be reachable (best-effort). This avoids the app coming up
# before the db container is ready.
DB_HOST="${DB_HOST:-db}"
DB_PORT="${DB_PORT:-3306}"

echo "[entrypoint] waiting for MySQL at ${DB_HOST}:${DB_PORT} ..."
for i in $(seq 1 60); do
  if nc -z "$DB_HOST" "$DB_PORT" >/dev/null 2>&1; then
    echo "[entrypoint] MySQL is reachable"
    break
  fi
  sleep 1
  if [ "$i" -eq 60 ]; then
    echo "[entrypoint] WARNING: MySQL not reachable after 60s; starting anyway"
  fi
done

exec "$@"
