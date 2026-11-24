# Pattikonda Local

A community guide to shops, schools, cinemas and bus routes in Pattikonda (పత్తికొండ), with paid
pages for shop owners.

- `frontend/`: React, TypeScript, Vite, React Router and TanStack Query
- `backend/`: Python, FastAPI, Pydantic, SQLAlchemy, Alembic and PostgreSQL

## Run locally

```bash
# Database
createuser -P pattikonda          # password: pattikonda
createdb -O pattikonda pattikonda

# API (http://localhost:8000, docs at /docs)
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed --admin you@example.com "Your Name"   # prompts for a password
.venv/bin/python -m app.seed --dev-sample                          # optional, local only
.venv/bin/uvicorn app.main:app --reload

# Web (http://localhost:5173, proxies /api and /media to :8000)
cd frontend && npm install && npm run dev
```

Tests: `createdb -O pattikonda pattikonda_test && cd backend && .venv/bin/pytest`

`--dev-sample` publishes generated placeholder photos, fictional shops and sample showtimes so you
can see the layouts. **Never run it against production.** The real launch needs permission-cleared
photos uploaded through `/admin`.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Landmark slider (manual), search, categories, shops, today's movies, bus routes |
| `/search?q=` | Places and bus routes. Matches Telugu, alternate spellings and landmarks |
| `/shops?q=&category=` | Shop listings. The filters are kept in the URL |
| `/shops/{slug}`, `/education/{slug}`, `/cinemas/{slug}`, `/places/{slug}` | One listing template |
| `/shops/demo/` | Permanent fictional demo: *Malli Sarees and Dress Materials* |
| `/education`, `/cinemas`, `/buses`, `/buses/{slug}` | Directory sections |
| `/about` | Pattikonda's history: how the name came, a timeline and old photographs. Every entry is sourced and labelled *Recorded*, *Reported* or *Local tradition* |
| `/contact` | Suggestions are saved to the editor inbox and the visitor gets a reference number |
| `/list-your-shop` → `/list-your-shop/preview/{token}` | Merchant application and private draft preview |
| `/admin` | Editor sign-in, inbox, listings, categories, photos & slides, bus routes |

## Rules the backend enforces

- **Publishing** is a separate editor action. Submissions never change a listing.
- **Paid pages** are published only by `POST /api/admin/places/{slug}/payments`, and only after the
  editor has verified the business contact and image permissions and the owner has approved the
  draft. One payment reference creates exactly one listing term, so repeated or concurrent
  confirmations are safe. A page drops out of the directory when its term expires. If an editor
  edits a draft, the owner has to approve it again.
- **Verification badge** ("Checked by editors") comes only from an editor setting the last-checked
  date. Payment never sets it, and fictional listings never show it.
- **Private data** is never returned by public endpoints. This covers owner contact, prices,
  payment references and the reply contact on submissions. Tests check this.
- **Photos** appear only when they are published and have a recorded permission. Uploads are
  stored as resized WebP files at 480, 960 and 1600 px with an editor-set focal point. A merchant
  page can have at most five photos.
- **History entries** can't be published without at least one source. Archive photos appear only with recorded permission.
- **Screenings** in the past are hidden, using the Asia/Kolkata time zone.

Photo files are stored by `app/storage.py` (local disk under `MEDIA_ROOT`). For production, swap in
an S3-compatible class with the same `save`/`delete`/`url` methods.

## Before the pilot

- Check the *Reported* history entries against primary records: the *Manual of the Kurnool District* (1886), the Kurnool District Gazetteer and any inscriptions. Then upgrade them to *Recorded* or correct them. Collect old photographs from residents and record written permission for each.

- Approved landmark photos with credits (Tomato Market, Lakshmi Theatre, Government Degree College).
- Check the three starter landmarks and two bus routes, which are seeded as **drafts with no
  contact details**, against local sources, then verify and publish them.
- Confirm the proposed ₹499 / 12-month price with pilot merchants (`PILOT_PRICE_PAISE`).
- The original prototype's eight starter entries weren't in this repository. Import them as drafts
  and keep their existing URLs as slugs.
