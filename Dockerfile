# Pattikonda: one container serves the API, the built React site and share previews.

FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
COPY data/ /data/
RUN npm run build

# The server's text engine (wasm/textkit, Rust): spelling-tolerant matching for the WhatsApp bot,
# duplicate warnings and lost-and-found matching. See backend/app/textkit.py.
FROM rust:1.85-slim-bookworm AS textkit
WORKDIR /src
COPY wasm/fuzzy wasm/fuzzy
COPY wasm/textkit wasm/textkit
RUN cd wasm/textkit && cargo test --release --quiet && cargo build --release --quiet

# Debian trixie ships a pg_dump new enough for PostgreSQL 16/17 servers (used by app.backup).
FROM python:3.12-slim-trixie
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client libfribidi0 \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/ .
COPY data/ /data/
COPY --from=web /web/dist /app/frontend-dist
COPY --from=textkit /src/wasm/textkit/target/release/textkit /usr/local/bin/textkit
RUN useradd --create-home app && mkdir -p /app/media /app/backups && chown -R app /app/media /app/backups
USER app
# Two memory pools instead of one per thread: glibc keeps freed memory in each, and the server has 512 MB.
ENV MALLOC_ARENA_MAX=2
ENV FRONTEND_DIST=/app/frontend-dist ENVIRONMENT=production TRUST_PROXY_HEADERS=true PORT=8000
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/api/health')"
# Apply database migrations, add built-in content / first admin, then start the web server.
CMD ["sh", "-c", "alembic upgrade head && python -m app.bootstrap && uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
