# Project overview: Mana Ooru

A short map of the code. For setup and features, see [README.md](README.md).

> **Status:** Pre-launch. Pattikonda is the first town; Adoni, Kurnool, Guntakal, Gooty, Anantapur and Bengaluru
> are drafts.

## What it is

A website, installable on phones, that serves several towns from one server.

- **Residents** look up shops, prices, buses, doctors, temples and notices, and send stories, wishes, jobs,
  photos and corrections.
- **Editors** check what residents send, keep listings and timetables current, and enter daily prices.
- **Admins** manage editors, towns, ads and settings, and can undo any editor change.

## Tech stack

| Layer | Technology |
|---|---|
| Web app | React 19, TypeScript, Vite, React Router 7, TanStack Query, Tailwind CSS |
| On-phone code | Rust compiled to WebAssembly (`wasm/`) |
| API | Python 3.12, FastAPI, Pydantic, Uvicorn |
| Database | PostgreSQL 16 through SQLAlchemy, schema changes with Alembic |
| Files | Local disk in development; Cloudflare R2 (S3-compatible) in production |
| Tests | pytest (backend), Playwright (browser), `cargo test` (Rust) |
| Hosting | Docker image, Render blueprint (`render.yaml`), GitHub Actions |

## Directory layout

```
Mypattikonda/
├── backend/
│   ├── app/              # FastAPI application
│   │   └── routers/      # API endpoints, grouped by area
│   ├── alembic/          # Database migrations
│   └── tests/            # pytest suite
├── frontend/
│   ├── src/pages/        # One file per page (Home, Buses, MarketPrices, ...)
│   ├── src/pages/admin/  # Editor screens
│   ├── src/i18n.tsx      # English and Telugu text (Kannada in i18n_kn.ts)
│   └── e2e/              # Playwright browser tests
├── wasm/                 # Rust crates built to WebAssembly
├── scripts/              # Build and photo helpers
├── docs/                 # Guides: setup, launch, security, roadmap, towns
├── Dockerfile            # The production image
└── render.yaml           # Render blueprint (render.free.yaml for a free test)
```

## Backend modules (`backend/app/`)

| Module | Responsibility |
|---|---|
| `main.py` | App setup, security headers, serves the built site and routers |
| `db.py` | Database session, and the hook that adds the current town to every query |
| `locations.py`, `towns.py` | The list of towns and per-town settings |
| `models.py`, `schemas.py` | Database tables and API shapes |
| `auth.py`, `security.py`, `totp.py` | Editor sign-in, password rules, two-step sign-in |
| `audit.py` | Activity log with before/after values and undo |
| `ratelimit.py` | Limits on sign-in and public forms |
| `storage.py`, `backup.py` | Photo storage (disk or R2) and nightly database backups |
| `bootstrap.py`, `seed.py` | First start: content, first admin, optional sample data |
| `news.py`, `mandi.py`, `weather.py`, `auto_alerts.py` | Background jobs: headlines, market prices, weather warnings |
| `autofill.py`, `osm_import.py`, `commons_photos.py` | Fill a new town from OpenStreetMap and Wikimedia Commons |
| `seo.py` | Sitemap, robots.txt, structured data, link previews |
| `routers/public.py`, `routers/local.py`, ... | Public pages and resident forms |
| `routers/admin.py`, `routers/admin_extra.py` | Editor tools |
| `routers/confirm.py` | Residents confirming places, bus times and numbers |

## Rust crates (`wasm/`)

| Crate | Purpose |
|---|---|
| `search`, `fuzzy`, `textkit` | Typo-tolerant search across English, Telugu and Kannada spellings |
| `journey`, `metro` | Bus journey planner, and the Namma Metro planner for Bengaluru |
| `photo` | Shrinks photos on the phone before upload |
| `typing` | Typing Telugu or Kannada with English letters |
| `game` | The daily word game (Padham) |

## Quick start

```bash
SECRET_KEY=local-test-key-change-me docker compose up --build
docker compose exec app python -m app.seed --admin you@example.com "Your Name"
# open http://localhost:8000 (editor: /admin)
```

More: [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) · Going live: [docs/LAUNCH.md](docs/LAUNCH.md) and [DEPLOY.md](DEPLOY.md).
