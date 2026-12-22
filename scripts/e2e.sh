#!/usr/bin/env bash
# Local end-to-end run with short output: starts Postgres and the app on :8001 if needed, builds the frontend,
# runs Playwright, and prints only the summary and the failing tests.
#   scripts/e2e.sh                         # whole Bengaluru suite
#   scripts/e2e.sh bengaluru -g "banner"   # any Playwright args
#   NO_BUILD=1 scripts/e2e.sh ...          # skip the vite build
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="postgresql+psycopg://pattikonda:pattikonda@localhost:5432/pattikonda_e2e"
LOG="${TMPDIR:-/tmp}/mana-ooru-e2e"
mkdir -p "$LOG"

service postgresql start >/dev/null 2>&1 || true
if [ -z "${NO_BUILD:-}" ]; then
  (cd "$ROOT/frontend" && npx --no-install tsc -b && npx --no-install vite build >"$LOG/build.log" 2>&1) || { echo "BUILD FAILED"; tail -20 "$LOG/build.log"; exit 1; }
fi
if ! curl -sf -o /dev/null localhost:8001/api/health; then
  (cd "$ROOT/backend" && DATABASE_URL="$DB" .venv/bin/alembic upgrade head >"$LOG/migrate.log" 2>&1) || { echo "MIGRATION FAILED"; tail -5 "$LOG/migrate.log"; exit 1; }
  (cd "$ROOT/backend" && DATABASE_URL="$DB" .venv/bin/python -m app.bootstrap >"$LOG/bootstrap.log" 2>&1)
  (cd "$ROOT/backend" && DATABASE_URL="$DB" FRONTEND_DIST=../frontend/dist RATE_LIMITS_ENABLED=false \
    setsid -f .venv/bin/uvicorn app.main:app --port 8001 >"$LOG/server.log" 2>&1 </dev/null)
  for _ in $(seq 1 20); do curl -sf -o /dev/null localhost:8001/api/health && break; sleep 1; done
fi
curl -sf -o /dev/null localhost:8001/api/health || { echo "SERVER DID NOT START"; tail -20 "$LOG/server.log"; exit 1; }

[ $# -eq 0 ] && set -- bengaluru
cd "$ROOT/frontend" && rm -rf test-results
npx --no-install playwright test "$@" --trace off --reporter=line >"$LOG/run.log" 2>&1
code=$?
grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped)" "$LOG/run.log"
grep -E "^\s+\[(phone|desktop)\] ›" "$LOG/run.log" | sort -u
[ $code -ne 0 ] && { echo "--- first errors ($LOG/run.log)"; grep -E "Error:|Expected|Received" "$LOG/run.log" | head -15; }
rm -rf test-results
exit $code
