#!/bin/sh
set -eu
name="noelyaxley-billing-postgres"
if docker inspect "$name" >/dev/null 2>&1; then
  docker start "$name" >/dev/null
else
  docker run --name "$name" -e POSTGRES_USER=billing -e POSTGRES_PASSWORD=billing_local_only -e POSTGRES_DB=billing -p 127.0.0.1:55432:5432 -d postgres:17-alpine >/dev/null
fi
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  docker exec "$name" pg_isready -U billing -d billing >/dev/null 2>&1 && break
  sleep 1
done
if ! docker exec "$name" psql -U billing -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='billing_test'" | grep -q 1; then
  docker exec "$name" createdb -U billing billing_test
fi
printf '%s\n' 'Local billing PostgreSQL is starting on localhost:55432.'
printf '%s\n' 'DATABASE_URL=postgres://billing:billing_local_only@localhost:55432/billing'
printf '%s\n' 'TEST_DATABASE_URL=postgres://billing:billing_local_only@localhost:55432/billing_test'
