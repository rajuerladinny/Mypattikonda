#!/bin/sh
set -eu
: "${REVIEW_PASSWORD:?missing review credential}"
: "${RENDER_EXTERNAL_URL:?missing review origin}"
export SITE_URL="$RENDER_EXTERNAL_URL" CORS_ORIGINS="$RENDER_EXTERNAL_URL"
export SECRET_KEY="$(python -c 'import secrets;print(secrets.token_hex(32))')"
export DATABASE_URL="postgresql+psycopg://app@/postgres?host=/tmp/review-socket"
export ADMIN_EMAIL=reviewer@example.com ADMIN_PASSWORD="$REVIEW_PASSWORD" ADMIN_NAME="Review Editor"
export SEED_DEV_SAMPLE=true NEWS_AUTO_REFRESH=false MORNING_PUSH=false TOWN_AUTOFILL=false
export PGDATA="$(mktemp -d)"
mkdir -p /tmp/review-socket
chmod 700 /tmp/review-socket
initdb --no-locale -E UTF8 -U app --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -o "-k /tmp/review-socket -h '' -c shared_buffers=16MB -c max_connections=32 -c jit=off -c fsync=off" -w start
alembic upgrade head
exec python review.py
