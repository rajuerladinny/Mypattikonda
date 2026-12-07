# Mana Ooru (మన ఊరు): a town guide in English, Telugu and Kannada


![README hits](https://hitscounter.dev/api/hit?url=https%3A%2F%2Fgithub.com%2Frajuerladinny%2FMypattikonda&label=README%20Hits&icon=github&color=%230a58ca)


[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![CI](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/ci.yml/badge.svg)](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/ci.yml)
[![Production image](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/docker.yml/badge.svg)](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/docker.yml)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=white)](frontend/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6.svg?logo=typescript&logoColor=white)](frontend/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688.svg?logo=fastapi&logoColor=white)](backend/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1.svg?logo=postgresql&logoColor=white)](backend/)
[![Rust + WebAssembly](https://img.shields.io/badge/Rust-WebAssembly-B7410E.svg?logo=rust&logoColor=white)](wasm/)
[![Languages](https://img.shields.io/badge/languages-English%20%C2%B7%20%E0%B0%A4%E0%B1%86%E0%B0%B2%E0%B1%81%E0%B0%97%E0%B1%81%20%C2%B7%20%E0%B2%95%E0%B2%A8%E0%B3%8D%E0%B2%A8%E0%B2%A1-2ea44f.svg)](#how-it-works)
[![Status: pre-launch](https://img.shields.io/badge/status-pre--launch-orange.svg)](#status)
[![Good first issues](https://img.shields.io/github/issues/rajuerladinny/Mypattikonda/good%20first%20issue?label=good%20first%20issues&color=7057ff)](https://github.com/rajuerladinny/Mypattikonda/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)

One website for small towns: shops, market prices, buses, doctors, temples, notices and local news, in the
town's own language. It works on cheap phones and slow connections, keeps working offline, and lets
residents check the information themselves, so a town doesn't need a full-time editor.

<p align="center">
  <img src="docs/images/home.webp" alt="Home page on a phone, in English" width="270">
  &nbsp;&nbsp;
  <img src="docs/images/home-telugu.webp" alt="The same home page in Telugu" width="270">
</p>

<a id="status"></a>

> **Status:** Pre-launch. Pattikonda (Kurnool district, Andhra Pradesh) is the first town. Adoni, Kurnool,
> Guntakal, Gooty, Anantapur and Bengaluru are set up as drafts. The site is going live at **mana-ooru.com**.
> Screenshots show sample content used for testing.

**What it does:** Residents find shops, today's market prices, the next bus, doctors' OPD timings, temple
timings, emergency numbers and town notices, by typing or speaking in English or Telugu. They can send news,
wishes, jobs, photos and corrections. Editors check what comes in before it goes public, and residents confirm
places and bus times that came from the map.

**Technology:** React 19 · TypeScript · Vite · TanStack Query · Tailwind CSS · Python · FastAPI · SQLAlchemy ·
Alembic · PostgreSQL 16 · Rust compiled to WebAssembly (search, journey planner, photo shrinker, word game) ·
Playwright browser tests · Docker · Render · Cloudflare R2.

**Get involved:** See [CONTRIBUTING.md](CONTRIBUTING.md). Please use sample data only, never real residents'
phone numbers or photos without permission. The code uses the Apache License 2.0; see [LICENSE](LICENSE). Photos
in the repository keep their own free licenses; see [NOTICE](NOTICE).

**Suggested GitHub topics:** `civic-tech`, `local-news`, `india`, `telugu`, `kannada`, `fastapi`, `react`,
`webassembly`, `pwa`, `community`.

## How it works

### System overview

The phone downloads one small React app. Every page then asks the FastAPI server for data. Each request
names its town, and the database keeps every town's content apart. Search, the journey planner and photo
shrinking run on the phone itself, in Rust compiled to WebAssembly, so they are instant and work offline.

```mermaid
flowchart TB
    subgraph Phone["Phone browser (installable, works offline)"]
        R["Residents<br/>Home, prices, buses, doctors,<br/>temples, notices, forms"]
        E["Editors<br/>/admin, 50+ tabs"]
        W["Rust / WebAssembly<br/>search, journey planner,<br/>photo shrinker, games"]
    end

    subgraph API["FastAPI server: backend/app/"]
        P["Public pages and forms<br/>routers/public.py, local.py, ..."]
        A["Editor tools<br/>routers/admin.py, admin_extra.py"]
        T["Town separation<br/>db.py adds the town to every query"]
        J["Background jobs<br/>news, prices, weather alerts,<br/>map import, backups"]
    end

    DB[("PostgreSQL<br/>listings, prices, buses,<br/>posts, editors, activity log")]
    S3[("Cloudflare R2<br/>photos, nightly backups")]
    X["Outside sources<br/>OpenStreetMap, weather,<br/>news feeds, Wikimedia Commons"]

    R --> P
    E --> A
    R -.-> W
    P --> T
    A --> T
    T --> DB
    API --> S3
    J --> X
```

| Part | What it does |
|---|---|
| Resident pages | 80+ pages: shops, prices, buses, trains, doctors, temples, notices, jobs, property, wishes, local news, games. English and Telugu on every page, Kannada for Bengaluru. |
| Editor screens (`/admin`) | Inbox, approvals, prices, listings, bus timetables, photos, ads, statistics, activity log with undo, users and roles. |
| Town separation | Every town-owned table has a town column. The server adds it to every query automatically, so one town's data can't appear in another. |
| Rust / WebAssembly | Typo-tolerant search across English, Telugu and Kannada spellings, a bus and metro journey planner, and a photo shrinker that makes uploads small before they leave the phone. |
| Storage | PostgreSQL holds the records. Photos and nightly database backups go to Cloudflare R2. |

### Flow 1: A resident sends something

Nothing a resident sends goes public by itself. An editor checks it first, and every editor change is logged.

```mermaid
flowchart TB
    A["Resident sends a story, wish,<br/>job, event or photo"] --> B["Saved as waiting<br/>not public, phone number kept private"]
    B --> C{"Editor checks it<br/>in /admin"}
    C -- Publish --> D["Shown on the site<br/>and in the town's live feed"]
    C -- Turn down --> E["Stays hidden"]
    D --> F["Change recorded in the activity log<br/>an admin can undo it"]
```

### Flow 2: Residents check places from the map

New towns start with named places from OpenStreetMap, saved as drafts. Residents confirm them, so a town can
fill itself in before it has an editor.

```mermaid
flowchart TB
    A["Weekly import of named places<br/>from OpenStreetMap, as drafts"] --> B["Help check page<br/>Is it really there, and still open?"]
    B --> C{"3 phones from 2 connections<br/>agree?"}
    C -- "Yes" --> D["Published<br/>marked Confirmed by residents"]
    C -- "No" --> E["Hidden for good"]
    D --> F["Editor can check it later<br/>Checked by editors badge"]
```

Bus times work the same way: when three residents report the same departure within 30 days, it is added
with the note "Reported by residents".

### Key safeguards

- Residents' posts, photos and corrections are hidden until an editor checks them, or until enough residents
  agree.
- Phone numbers, payment references and owners' contact details are never shown on public pages. Tests check this.
- Each town's data stays in its own town. An unknown town returns "not found" and never shows another town's data.
- Every editor change is logged with the before and after values, and an admin can undo it.
- Editors sign in with strong passwords, account lockout and optional two-step sign-in. Editors and admins have different powers.
- Statistics are daily counts only: no tracking cookies, no IP addresses stored.
- Facts that change, such as timings, numbers and fees, show where they came from and when they were last checked.

For security details, see [docs/SECURITY.md](docs/SECURITY.md). For a map of the code, see
[PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md).

## Screenshots

| Home on a computer | Editor screens |
|---|---|
| ![Home page on a computer](docs/images/home-desktop.webp) | ![Editor screen with its tabs and to-do list](docs/images/editor.webp) |

## Roadmap

- [x] Directory of shops, schools, cinemas, offices and temples, with Open-now and a map
- [x] Market prices for 12 crops with charts, price alerts on the phone, and WhatsApp sharing
- [x] Bus and train timetables, and a journey planner in Rust/WebAssembly
- [x] English and Telugu everywhere, Kannada for Bengaluru, voice search and read aloud
- [x] Editor screens with roles, two-step sign-in, activity log and undo
- [x] Many towns in one site (Mana Ooru), with per-town logos, editors and settings
- [x] Residents confirm places and bus times, so towns work without a full-time editor
- [x] Works offline and installs like an app
- [x] Browser tests for every public page, and a production image check on GitHub
- [ ] Go live at mana-ooru.com
- [ ] First editors in Pattikonda, and the Facebook and Instagram pages
- [ ] Telugu review of all text by a native speaker
- [ ] Publish Adoni, then the other draft towns
- [ ] Paid shop pages and local ads (built, switched on after launch)
- [ ] Android app in the Play Store ([docs/ANDROID_APP.md](docs/ANDROID_APP.md))

The full list is in [docs/ROADMAP.md](docs/ROADMAP.md), and what's done so far is in
[docs/PROGRESS.md](docs/PROGRESS.md). Have an idea? Open an
[issue](https://github.com/rajuerladinny/Mypattikonda/issues).

## Contributing

Contributions are welcome, from first-timers too.

- Start with an issue labelled [`good first issue`](https://github.com/rajuerladinny/Mypattikonda/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or [`help wanted`](https://github.com/rajuerladinny/Mypattikonda/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).
- Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup and pull request guidelines.
- Telugu and Kannada speakers: help checking the translations in `frontend/src/i18n.tsx` and `frontend/src/i18n_kn.ts` is very welcome.
- Use sample data only. Never commit real residents' details or photos without permission.

If this project is useful to you, consider giving it a ⭐ and clicking **Watch → Custom → Releases** to hear
about new versions.

## Run locally

**Full instructions for Windows, Mac and Linux, with fixes for common problems: [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md).** Going live: [docs/LAUNCH.md](docs/LAUNCH.md).

Quickest way (needs Docker Desktop):

```bash
git clone https://github.com/rajuerladinny/Mypattikonda.git && cd Mypattikonda
SECRET_KEY=local-test-key-change-me docker compose up --build        # wait for "Uvicorn running"
docker compose exec app python -m app.seed --admin you@example.com "Your Name"   # in a second terminal
# open http://localhost:8000 (editor: /admin)
```

For changing the code (Python 3.12+, Node 22+, PostgreSQL 16):

```bash
# Database (as the postgres admin user, e.g. sudo -u postgres psql)
#   CREATE USER pattikonda WITH PASSWORD 'pattikonda';
#   CREATE DATABASE pattikonda OWNER pattikonda;
#   CREATE DATABASE pattikonda_test OWNER pattikonda;

# API (http://localhost:8000, docs at /docs)
cd backend
python3 -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
cp .env.example .env
alembic upgrade head
python -m app.seed --admin you@example.com "Your Name"   # asks for a password (10+ characters)
python -m app.seed --dev-sample                          # optional sample content, local only
uvicorn app.main:app --reload

# Web (http://localhost:5173, proxies /api and /media to :8000), in a second terminal
cd frontend && npm install && npm run dev

# Tests
cd backend && pytest -q
```

### Run it the way it will run online

FastAPI can serve the built site itself. This is needed for WhatsApp/Facebook link previews
(crawlers don't run JavaScript) and for the offline service worker, which only registers in
production builds:

```bash
cd frontend && npm run build
cd ../backend && FRONTEND_DIST=../frontend/dist SITE_URL=https://your-domain .venv/bin/uvicorn app.main:app
```

`--dev-sample` publishes generated placeholder photos, fictional shops and sample showtimes so you
can see the layouts. **Never run it against production.** The real launch needs permission-cleared
photos uploaded through `/admin`.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Hero with search and photo slider, a scrolling price ticker, **Pattikonda live** (notices, rain alerts, prices, exams, events, board posts, jobs, cricket and cinema headlines; refreshes every minute, urgent items pinned), quick help and section shortcuts. Weather is in the header on every page |
| `/search?q=` | Places and bus routes. Matches Telugu, alternate spellings and landmarks |
| `/shops?q=&category=` | Shop listings. The filters are kept in the URL |
| `/shops/{slug}`, `/education/{slug}`, `/cinemas/{slug}`, `/places/{slug}` | One listing template |
| `/shops/demo/` | Permanent fictional demo: *Malli Sarees and Dress Materials* |
| `/education`, `/cinemas` | Directory sections |
| `/today` | "Good morning Pattikonda": today's prices, weather, notices, events, buses and wishes in one picture to share on WhatsApp (English or Telugu) |
| `/wishes`, `/wishes/post`, `/wishes/{id}` | Birthday, wedding, anniversary wishes, congratulations and condolences (శ్రద్ధాంజలి) with photo and a shareable poster; editors approve each post; optional paid highlight by UPI |
| `/buses`, `/buses/{slug}` | Bus timetable from Pattikonda bus station: next buses with live countdowns, destination filter, full timetable per route (bus type, via, days, service number, free-for-women marks), and a "report a timing" form. Editors type times one per line in Editor → Bus routes → Timetable |
| `/about` | Pattikonda's history: how the name came, a timeline and old photographs. Every entry is sourced and labelled *Recorded*, *Reported* or *Local tradition* |
| `/news/cricket`, `/news/cinema`, `/news/trending` | Headlines from public RSS feeds, each linking to the original publisher, with an English/Telugu filter |
| `/learn`, `/learn/{slug}` | Original beginner guides in English and Telugu (AI basics, using chatbots safely, UPI scams, checking viral messages) |
| `/market-prices` | Today's wholesale tomato price (most common, range, change) and a 30-day chart with a table view |
| `/share-photos` | Old-photo collection drive: residents upload a photo with year, place, credit and consent |
| `/visit`, `/visit/{slug}`, `/visit/trips/{slug}` | Places to visit near Pattikonda (Gooty Fort, Kasapuram, Adoni Lakshmamma Avva, Urukunda Eranna Swamy, Mantralayam, Yaganti, Jogulamba–Alampur, Mahanandi, Ahobilam, Srisailam) with deity, highlights, festivals, tips, directions, nearby places and sources; suggested trips with a Google Maps route |
| `/temples`, `/temples/{slug}` | Temples in Pattikonda town: open now, deity, daily pujas, festivals, upcoming jataras and nearby temples to visit |
| `/emergency` | Tap-to-call emergency and helpline numbers, pharmacies open now, local hospitals and police |
| `/services` | Government offices, banks and ATMs, hospitals, pharmacies, police, with an Open-now filter |
| `/notices` | Town notices (power cuts, water timings, road closures) that disappear when they end |
| `/events` | Festivals, school events, the weekly market day and local sports, grouped by day |
| `/jobs`, `/jobs/post` | Local vacancies; anyone can submit, editors approve |
| `/map` | Places on an OpenStreetMap map with a "Near me" list sorted by distance |
| `/privacy` | Privacy policy in English and Telugu, including the visitor's Google-ads choice |
| `/contact` | Suggestions are saved to the editor inbox and the visitor gets a reference number |
| `/list-your-shop` → `/list-your-shop/preview/{token}` | Merchant application and private draft preview |
| `/admin` | Editor sign-in, inbox, notices, prices, listings (hours, map location), events, jobs, emergency numbers, news, learn, categories, photos & slides, history, bus routes, statistics, activity log with undo, users |

**Everywhere:** a తెలుగు / English switch in the header (remembered on the device); "Open now"
badges and an Open-now filter computed from opening hours in Asia/Kolkata time; installable as a
phone app with offline access to pages already visited; link previews with the shop's name,
landmark and photo when shared on WhatsApp.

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
- **Opening hours** are entered as `Mon-Sat 09:30-13:00, 16:00-20:30; Sun closed`. Lunch breaks
  and hours past midnight are handled.
- **Tomato prices** are entered by editors in ₹/kg, one row per day (re-entering a day replaces it,
  future dates are refused). `--dev-sample` adds 30 days of labelled SAMPLE prices for layout checks.
- **Contributed photos** are saved as private drafts with the contributor's consent noted. They need
  an editor to confirm the permission before they can be published; the contributor's phone or email
  is never public.
- **News headlines** store only the title, a short plain-text summary (max 280 characters), the
  source name and the link, never the article text or images. Headlines older than 7 days are deleted.
  Refresh every 30 minutes with `python -m app.news` from cron, or set `NEWS_AUTO_REFRESH=true` to
  refresh inside the API process. Editors can disable feeds and hide individual headlines; a failing
  feed shows its error in the admin and keeps its existing headlines.
- **Roles:** admins manage people, change roles and undo changes; editors manage content.
- **Activity log:** every editor change is recorded with before/after values. Undo is refused if
  the item was edited again since.
- **Rate limits** on sign-in, contact, photo, job and shop-application forms (per process).
- **Statistics** store only daily counts per page and per search; no cookies, IPs or identifiers.
- **Search engines:** `/robots.txt`, `/sitemap.xml`, and schema.org data (address, hours, phone,
  map location) on each real listing; the fictional demo gets none.
- **Places to visit** are listings in the "Temples and pilgrimage" category with extra travel
  details (admin → Listings → Manage). Distances are straight-line from an approximate town centre
  (`TOWN_LAT`/`TOWN_LNG`) unless an editor enters a checked road distance. Timings and fees are left
  out on purpose. Suggested trips are managed in admin → Trips.
- **Timings** for places to visit were researched on 24 Nov 2026 and are shown with their source and
  check date; only Mantralayam's come from the institution itself (marked "Official"). The seed fills
  hours only where none are set, so editor changes are never overwritten. Adoni Avva and the town
  temples have no published timings yet.
- **Ads:** sponsored banners sold to local businesses are uploaded in `/admin` → Ads, labelled
  "Sponsored", shown only on Home, News, Shop listings, Learn and listing pages (never on Emergency,
  forms or the admin), and removed after their end date. Clicks go through `/api/ads/{id}/click`;
  only daily view/click totals are stored and bots are ignored. **Google AdSense** is off until an
  admin enters the publisher ID; it then fills only placements with no sponsored ad, loads only
  after the visitor allows ad cookies, and the site serves `/ads.txt`.
- **History entries** can't be published without at least one source. Archive photos appear only with recorded permission.
- **Screenings** in the past are hidden, using the Asia/Kolkata time zone.

**Photos in the repository:** permission-cleared photos (temples, Home slider, old photographs) can
live in `frontend/public/assets/photos/` with their details in `photos.json`. They ship with the
website, so they survive restarts, and are registered on every start. See the README in that folder;
`scripts/prepare_photos.py` makes the phone-sized copies. Uploads through the admin still work for
shop owners' and residents' photos.

Uploaded photo files are stored by `app/storage.py`: on local disk under `MEDIA_ROOT` by default, or in an
S3-compatible bucket such as Cloudflare R2 with `STORAGE_BACKEND=s3` (see [DEPLOY.md](DEPLOY.md)).

## Deploying

See [DEPLOY.md](DEPLOY.md): Docker image, Render blueprint, photo storage on S3-compatible buckets,
and daily database backups (`python -m app.backup`).

## Before the pilot

- Have a native Telugu speaker review the interface text in `frontend/src/i18n.tsx`.
- Review the news feeds in `/admin` → News. The defaults are Google News RSS searches; confirm the
  terms of each feed you keep, especially since the site also sells shop listings.
- Check the seven town temples seeded as **drafts** (names from unofficial directories): confirm each is
  in Pattikonda town, add hours, deity, pujas and festivals in admin → Listings → Manage, then publish.
- Confirm temple timings locally (a phone call or the notice board), update them in admin → Listings,
  and record the source and date in the timings fields.
- Check the seeded places to visit against local knowledge, add checked road distances and
  permission-cleared photos, and confirm the map locations.
- Add local hospital and police station numbers in `/admin` → Numbers, calling each to confirm.
- Add map locations (latitude/longitude) to listings so they appear on the map.
- Decide who enters the daily tomato price and from which source (the market committee's daily rates).

- Check the *Reported* history entries against primary records: the *Manual of the Kurnool District* (1886), the Kurnool District Gazetteer and any inscriptions. Then upgrade them to *Recorded* or correct them. Collect old photographs from residents and record written permission for each.

- Approved landmark photos with credits (Tomato Market, Lakshmi Theatre, Government Degree College).
- Check the three starter landmarks and two bus routes, which are seeded as **drafts with no
  contact details**, against local sources, then verify and publish them.
- Confirm the proposed ₹499 / 12-month price with pilot merchants (`PILOT_PRICE_PAISE`).
- The original prototype's eight starter entries weren't in this repository. Import them as drafts
  and keep their existing URLs as slugs.
