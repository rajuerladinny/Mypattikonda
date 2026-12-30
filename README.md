# Mana Ooru (మన ఊరు): a town guide in English, Telugu and Kannada


![README hits](https://hitscounter.dev/api/hit?url=https%3A%2F%2Fgithub.com%2Frajuerladinny%2FMypattikonda&label=README%20Hits&icon=github&color=%230a58ca)


[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![CI](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/ci.yml/badge.svg)](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/ci.yml)
[![Production image](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/docker.yml/badge.svg)](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/docker.yml)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=white)](frontend/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6.svg?logo=typescript&logoColor=white)](frontend/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688.svg?logo=fastapi&logoColor=white)](backend/)
[![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1.svg?logo=postgresql&logoColor=white)](backend/)
[![Outage alarm](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/uptime.yml/badge.svg)](https://github.com/rajuerladinny/Mypattikonda/actions/workflows/uptime.yml)
[![Rust + WebAssembly](https://img.shields.io/badge/Rust-WebAssembly-B7410E.svg?logo=rust&logoColor=white)](wasm/)
[![Languages](https://img.shields.io/badge/languages-English%20%C2%B7%20%E0%B0%A4%E0%B1%86%E0%B0%B2%E0%B1%81%E0%B0%97%E0%B1%81%20%C2%B7%20%E0%B2%95%E0%B2%A8%E0%B3%8D%E0%B2%A8%E0%B2%A1-2ea44f.svg)](#how-it-works)
[![Status: live](https://img.shields.io/badge/status-live-2ea44f.svg)](https://mana-ooru.com)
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

> **Status:** Live at **[mana-ooru.com](https://mana-ooru.com)** since 12 December 2026. Pattikonda (Kurnool
> district, Andhra Pradesh) is the first town. **Bengaluru** is live as **Namma Ooru** (ನಮ್ಮ ಊರು) in Kannada and
> English, with a neighbourhood pilot in **Kodigehalli**. **Hyderabad**, **Vijayawada** and **Visakhapatnam** are set up
> as Telugu city drafts with area pages. **Adoni, Kurnool, Guntakal, Gooty and Anantapur** are live too, each with its own
> shops, doctors, schools, services, temples and bus stands from open map data.
> Screenshots are from the live site; the editor screen shows sample content.

**What it does:** Residents find shops, today's market prices, the next bus, doctors' OPD timings, temple
timings, emergency numbers, town notices, local and trending news, health alerts and farming advice, by
typing or speaking in English, Telugu or Kannada. They can send news,
wishes, jobs, photos and corrections. Editors check what comes in before it goes public, and residents confirm
places and bus times that came from the map.

**Technology:** React 19 · TypeScript · Vite · TanStack Query · Tailwind CSS · Python · FastAPI · SQLAlchemy ·
Alembic · PostgreSQL 17 · Rust compiled to WebAssembly (search, journey planner, photo shrinker, word game) ·
Playwright browser tests · Docker · Render (web, cron and Postgres) · Cloudflare R2.

**Get involved:** See [CONTRIBUTING.md](CONTRIBUTING.md). Please use sample data only, never real residents'
phone numbers or photos without permission. The code uses the Apache License 2.0; see [LICENSE](LICENSE). Photos
in the repository keep their own free licenses; see [NOTICE](NOTICE).

**Suggested GitHub topics:** `civic-tech`, `local-news`, `india`, `telugu`, `kannada`, `fastapi`, `react`,
`webassembly`, `pwa`, `community`.

## How it works

### System overview

The phone downloads one small React app. The server writes the small answers every page needs into the page
itself, and the app asks the FastAPI server for the rest. Each request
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

For security details, see [docs/SECURITY.md](docs/SECURITY.md). When something goes wrong, follow [docs/INCIDENTS.md](docs/INCIDENTS.md). For a map of the code, see
[PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md).

## Recently added

See the [changelog](CHANGELOG.md) for the latest website changes and a comparison with the previous release.

### Every town's own pages (December 2026)

- **Places from the open map** in Pattikonda, Adoni, Guntakal, Gooty, Kurnool and Anantapur: the Shops, Doctors,
  Education, Services (with petrol bunks, post offices and police stations), Temples, Buses and Cinemas pages list each town's places by kind, nearest first, with a map link. They
  come from OpenStreetMap and Overture, never Google Maps, and say that nobody from Mana Ooru has visited them yet.
- **"Is this your shop?"** on each shop: its owner can ask for the page, and nothing shows until it is checked.
- **Bus and temple times** show only where we have them. Where a town has no bus times yet, its Buses page says so and
  shows the bus stands and railway stations.
- **Last dates to apply**, each with a link to its official source, and **pages that are still empty stay out of the menus**.
- **Faster opening:** a town's home page now makes 8 to 15 requests as it opens; Kurnool's made 32 before.
- **What comes next** is in the [product roadmap](docs/PRODUCT_ROADMAP.md).

### Telugu cities and an outage alarm (December 2026)

- **Hyderabad, Vijayawada and Visakhapatnam** (drafts): whole-city place lists from OpenStreetMap and Overture
  (40,253, 4,097 and 5,342 places), a Telugu home page, and area pages such as
  [Pharmacies near Patamata](https://mana-ooru.com/vijayawada/near/patamata/pharmacies). Each city has its own
  emblem (Charminar, Prakasam Barrage, a lighthouse) and temple trips (Kanaka Durga, Simhachalam, Annavaram).
  Launch steps are in [docs/CITY_LAUNCH.md](docs/CITY_LAUNCH.md); Telugu area names wait for a native speaker's check
  in [docs/telugu-review/](docs/telugu-review/).
- **Outage alarm:** Render checks the site every few seconds, restarts it if it stops answering and can email the
  owner. GitHub checks it from outside when its scheduler allows (often hours apart); every morning it also checks the nightly backup, the database size and the `www` redirect
  ([workflow](.github/workflows/uptime.yml), status at `/api/health/status`).
- **Database on Render Postgres** since 21 December 2026, restored from the nightly backup after the old host ran
  out of quota.

### Bengaluru pilot: Kodigehalli

**[Open Neighbourhood Pulse](https://mana-ooru.com/bengaluru/neighbourhood?tab=home&show=pulse&lang=en)** · [Progress and release notes](docs/PROGRESS.md)

Choose 1, 3 or 5 km around Sowmya Sankalp. Pulse brings together this week's public requests, newly confirmed places and updated map pins. Open a place for directions or select a previous request to review it before voting again. The Opportunity Map compares demand and directory coverage. A missing listing alone cannot establish a business opportunity.

The chart covers eight completed weeks, Monday to Sunday in India. A category appears when three or more browser keys request it at the same radius. Missing bars have no published value. The current partial week stays out of the comparison. No search terms, voter locations or apartment buying activity appear in Pulse.

**For developers** apply Alembic migration `0087`. The existing retention job snapshots public totals during cleanup. No separate scheduler is needed. The Bengaluru endpoint is `GET /api/neighbour-needs/pulse?radius=3` with `X-Location: bengaluru`. Run `pytest tests/test_pulse.py` from the backend and `npm run e2e -- e2e/pulse.spec.ts` from the frontend with the [browser test server](frontend/e2e/README.md) running.

#### More ways to explore the neighbourhood

A neighbourhood guide for the streets around Kodigehalli, in Kannada and English: what's near **your** apartment,
and how far.

<p align="center">
  <img src="docs/images/kodigehalli-list.webp" alt="Restaurants near Kodigehalli with a photo banner and closest picks" width="250">
  &nbsp;
  <img src="docs/images/kodigehalli-cards.webp" alt="Place cards with distance, Map button and the ⋯ menu open" width="250">
  &nbsp;
  <img src="docs/images/bengaluru-kannada.webp" alt="Bengaluru home page in Kannada" width="250">
</p>

- **3,200+ places in 24 groups** (food, groceries, doctors, schools, apartments, repairs and more) from
  OpenStreetMap and Overture Maps, about 93% with an exact map position. Nothing is copied from Google Maps.
- **Distances from where you live:** pick your apartment or use your phone's location; every list re-sorts by
  walking distance and groups places as within 500 m, 1 km, 2 km and so on.
- **Open now and Call:** cards show "Open · till 11 pm" or "Closed · opens 9 am" from OpenStreetMap hours, and a
  Call button where OpenStreetMap or Overture has the shop's phone number (never for apartments).
- **Veg / non-veg and type of food:** food cards carry the green "Pure veg" or brown "Non-veg" mark and say what they
  serve ("Biryani", "South Indian", "Momos"), with filter chips on the list. From OpenStreetMap, Overture, or what the
  place's own name says outright.
- **Walking time and ★ My places:** cards say "7 min walk" (or "6 min by auto" further out) under Next door /
  Short walk / Auto ride headings; star a place to keep it in **My places** at the top of the list, saved on your phone.
- **Clean place cards:** each card shows the type, name, area and distance, with one **Map** button that opens the
  exact spot (or **Walk** for directions from your apartment). **Edit info** and **Not here / closed?** sit
  behind the ⋯ button.
- **Residents keep it right:** three phones saying a place has closed or moved hide it (an editor can restore it);
  anyone can add a missing shop or apartment, and neighbours confirm it.
- **Bengaluru pilot** covers Kodigehalli (KR Puram) near Sowmya Sankalp. Cards distinguish local and editor-verified listings and offer WhatsApp sharing. See [launch metrics and checks](docs/PROGRESS.md) for the editor report.
- **Category banners** use 24 AI-generated examples with English and Kannada descriptions. Each banner identifies the image as a sample.
- **Search engines:** every page the app shows is known to the server, so Google never gets a false
  "Not found"; private pages and forms stay out of search.

### Earlier

- **Health alerts (`/nipah`):** when health news is fresh (under 10 days old), a banner on Home and News and
  the first line of the town ticker point to a page with precautions, symptoms, when to go to hospital and
  live news.
- **Trending news:** keeps Google News' own order, adds Andhra Pradesh, Telangana and Karnataka feeds, and pins
  a **big story** when six or more publishers carry the same name within 48 hours.
- **Modern farming for young people (`/agri`):** natural and organic farming basics, small agri business
  ideas, free training, government schemes and live farming news.
- **Market prices from data.gov.in:** with a free `DATA_GOV_API_KEY`, Agmarknet prices import automatically
  every 6 hours (Admin → Market prices → *Fetch now* runs it on demand). CSV upload still works.

## Screenshots

<p align="center">
  <img src="docs/images/nipah.webp" alt="Nipah virus precautions page" width="250">
  &nbsp;
  <img src="docs/images/trending.webp" alt="Trending news with a pinned big story" width="250">
  &nbsp;
  <img src="docs/images/agri.webp" alt="Modern farming page in Telugu" width="250">
</p>

| Home on a computer | Editor screens |
|---|---|
| ![Home page on a computer](docs/images/home-desktop.webp) | ![Editor screen with its tabs and to-do list](docs/images/editor.webp) |

## Roadmap

Follow the [Mana Ooru 2.0 delivery plan](docs/PRODUCT_ROADMAP.md) for the 16 milestones and acceptance checks.
The [isolated recovery drill](docs/RELEASE_CHECKLIST.md#recovery-drill) passed in #272. See [system health](docs/RUNTIME_HEALTH.md) for monitoring and alert checks.
See [project context](docs/PROJECT_CONTEXT.md) for code locations and [pilot comparisons](docs/COMPETITOR_ANALYSIS.md) for evaluation tasks.

- [x] Directory of shops, schools, cinemas, offices and temples, with Open-now and a map
- [x] Market prices for 12 crops with charts, price alerts on the phone, and WhatsApp sharing
- [x] Bus and train timetables, and a journey planner in Rust/WebAssembly
- [x] English and Telugu everywhere, Kannada for Bengaluru, voice search and read aloud
- [x] Editor screens with roles, two-step sign-in, activity log and undo
- [x] Many towns in one site (Mana Ooru), with per-town logos, editors and settings
- [x] Residents confirm places and bus times, so towns work without a full-time editor
- [x] Works offline and installs like an app
- [x] Health alerts, trending news with a pinned big story, and a farming section for young people
- [x] Browser tests for every public page, and a production image check on GitHub
- [x] Go live at mana-ooru.com (12 December 2026)
- [x] Bengaluru live as Namma Ooru, with the Kodigehalli neighbourhood pilot (3,200+ places, distances from your apartment)
- [x] Residents report closed or moved places; exact map spots; photo banners for every category
- [x] Weekly demand radar, opportunity map and Neighbourhood Pulse
- [x] Member buying pools and a personal savings tracker
- [ ] Opening hours and quick checks by residents for Kodigehalli places
- [ ] First editors in Pattikonda, and the Facebook and Instagram pages
- [ ] Telugu review of all text by a native speaker
- [x] Hyderabad, Vijayawada and Visakhapatnam as Telugu city drafts with area pages
- [x] Place lists for Pattikonda, Adoni, Guntakal, Gooty, Kurnool and Anantapur, and the five new towns published
- [x] Outage alarm, backup and database-size checks; database on Render Postgres
- [ ] Publish the Telugu cities after the Telugu name review ([docs/CITY_LAUNCH.md](docs/CITY_LAUNCH.md))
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

Every page works in English and Telugu (Kannada for Bengaluru). Town pages live under each town's own
address, for example `/` for Pattikonda and `/adoni/...` for a draft town.

### Home and everyday

| Route | What it is |
| --- | --- |
| `/` | Hero with search (typed or spoken) and photo slider, the **town ticker** (health alerts first, then weather, Rahu kalam, sunrise and sunset, prices, notices), the health alert banner, **town live** (notices, rain alerts, prices, exams, events, board posts, jobs, headlines; refreshes every minute, urgent items pinned), quick help and section shortcuts |
| `/search?q=` | Places and bus routes. Typo-tolerant, matches Telugu, Kannada, alternate spellings and landmarks; works offline (Rust/WebAssembly) |
| `/today` | "Good morning" card: today's prices, weather, notices, events, buses and wishes in one picture to share on WhatsApp |
| `/this-week` | Weekly digest built from what's already published, ready to share |
| `/weather` | Today's weather and the 7-day forecast, with rain alerts |
| `/timings` | Sunrise, sunset, Rahu kalam, Yamagandam and Gulika for today |
| `/holidays` | Festival and public holiday list |
| `/notices` | Power cuts, water timings and road closures; they disappear when they end |
| `/report` | Report a power, water or road problem; editors turn it into a notice |
| `/alerts` | Phone alerts for notices, prices, exams and festivals |
| `/links` | Big buttons to the most-used pages, for sharing with older relatives |
| `/emergency` | Tap-to-call emergency numbers, pharmacies open now, hospitals and police |
| `/blood` | Blood donor list (encrypted, never public; volunteers call donors) |

### News, health and learning

| Route | What it is |
| --- | --- |
| `/news/trending` | Trending headlines in Google News' own order, with Andhra Pradesh, Telangana and Karnataka feeds and a pinned **big story** when six or more publishers carry it |
| `/news/cricket`, `/news/cinema`, `/news/tech`, `/news/jobs`, `/news/tirumala`, `/news/agri`, `/news/health` | Headlines from public RSS feeds, each linking to the original publisher, with an English/Telugu filter |
| `/nipah` | Nipah virus: precautions, symptoms, when to go to hospital, and live health news |
| `/local-news`, `/local-news/post`, `/local-news/{id}` | News sent in by residents, checked by editors |
| `/tech` | Free AI and coding courses, open-source tools, AI news and job notifications |
| `/learn`, `/learn/{slug}` | Beginner guides: AI basics, using chatbots safely, UPI scams, checking viral messages |
| `/guides`, `/guides/{slug}` | How-to guides for everyday tasks, checked on the ground by editors |
| `/schemes`, `/schemes/{slug}` | Government schemes, with sources |
| `/exams`, `/deadlines` | Exam and result notices; last dates for applications, with phone reminders and calendar files |
| `/ask`, `/ask/new`, `/ask/{id}` | Ask the town: residents ask and answer questions |
| `/polls` | Neutral town polls, one vote per person |

### Town directory

| Route | What it is |
| --- | --- |
| `/shops?q=&category=`, `/shops/{slug}` | Shop listings with hours, Open now, call, WhatsApp, directions and UPI |
| `/education`, `/cinemas`, `/places/{slug}` | Schools and colleges, cinemas and other places, on the same listing template |
| `/doctors`, `/clinic-token` | Doctors' OPD timings; a live token display a clinic assistant updates with one tap |
| `/services`, `/banks`, `/banks/{ifsc}` | Government offices, banks and ATMs (with IFSC), hospitals, pharmacies, police |
| `/temples`, `/temples/{slug}` | Town temples: open now, deity, pujas, festivals and jataras |
| `/directory` | The town at a glance: key facts (each with a source) and every essential service in one place |
| `/towns`, `/towns/{slug}` | Nearby towns and villages (drafts until checked) |
| `/map` | Places on an OpenStreetMap map, with "Near me" |
| `/help-check`, `/add-place` | Residents confirm places imported from the map and add missing ones; agreed answers publish automatically |
| `/weddings` | Function halls with free dates, caterers, decorators, photographers, purohits and more |
| `/society` | Notices for apartments and residents' associations |
| `/missing`, `/missing/report` | Lost and found, with automatic matching |

### Getting around and visiting

| Route | What it is |
| --- | --- |
| `/buses`, `/buses/{slug}` | Bus timetable with live countdowns; residents can report timings, which are added when reports agree |
| `/trains` | Trains at the town's station |
| `/journey` | Journey planner: bus and train connections with changes (Rust/WebAssembly) |
| `/metro` | Namma Metro planner (Bengaluru only) |
| `/visit`, `/visit/{slug}`, `/visit/trips/{slug}` | Places to visit nearby, with timings, festivals, tips, directions and suggested trips |
| `/tirumala`, `/mantralayam-route` | Tirumala bookings and TTD news, with a Vaikunta Ekadasi guide linking to official queue reports and entry rules on 20–29 December 2026 IST; food, fuel and rest stops on the way to Mantralayam |

### Farming and money

| Route | What it is |
| --- | --- |
| `/market-prices`, `/market-prices/{crop}` | Daily wholesale prices with charts, price alerts and a "check price" photo; imported from Agmarknet (data.gov.in) when an API key is set |
| `/agri` | Modern farming for young people: natural and organic farming, small business ideas, free training, schemes and news |
| `/farmers` | Farmer corner: today's field advice from the weather forecast, 5-day outlook, MSP table, procurement dates |
| `/farm-hire` | Tractors, harvesters, sprayers and drones for hire, plus "workers needed" and "available for work" posts |
| `/gold` | Today's gold and silver price range across town shops, with a 30-day chart |
| `/jobs`, `/jobs/post` | Local vacancies; anyone can submit, editors approve |
| `/property`, `/plots`, `/rentals`, `/property/{id}` | Houses and plots to buy or rent, posted by owners and dealers, checked by editors |

### Community and fun

| Route | What it is |
| --- | --- |
| `/about`, `/stories` | Town history and local stories, every entry sourced and labelled *Recorded*, *Reported* or *Local tradition* |
| `/events`, `/events/submit` | Festivals, school events, the market day and local sports |
| `/sports`, `/sports/scores` | Local cricket, kabaddi and volleyball tournaments; organisers update scores from the ground |
| `/wishes`, `/wishes/post` | Birthday, wedding and anniversary wishes and condolences, with a shareable poster |
| `/board` | Buy and sell, wanted, to rent and residents' notices, approved by editors |
| `/90s` | Remember the 90s: tap what you remember, share memories, take the quiz |
| `/play`, `/quiz`, `/me` | Padham daily word game (Rust/WebAssembly), the weekly town quiz, and your points and level |
| `/photo-contest`, `/share-photos`, `/instagram` | Monthly photo contest, old-photo collection, and Instagram posts about the town |
| `/posters` | Posters to print and put up in shops |
| `/volunteer` | Become your town's editor |
| `/feedback`, `/contact` | Feedback in ten seconds; suggestions with a reference number |

### For shops and advertisers

| Route | What it is |
| --- | --- |
| `/list-your-shop`, `/list-your-shop/preview/{token}` | Shop application and private draft preview |
| `/owner` | Private link where a shop owner updates hours, photos, offers and free dates |
| `/offers` | Shop offers, marked "Sponsored" |
| `/advertise`, `/ad-report` | Local ads and the advertiser's report |
| `/get-a-website` | Websites and apps for local businesses |

### Other

| Route | What it is |
| --- | --- |
| `/privacy`, `/terms` | Privacy policy and terms, in English and Telugu |
| `/admin` | Editor sign-in with two-step login: inbox, notices, prices, listings, events, jobs, news feeds, property, polls, statistics, activity log with undo, and users |

**Everywhere:** a తెలుగు / English switch in the header (remembered on the device); "Open now"
badges computed in Asia/Kolkata time; read aloud; installable as a phone app with offline access to
pages already visited; link previews with the page's own title and picture when shared on WhatsApp.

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
and daily database backups (`python -m app.backup`). Production runs on Render: the web service, the backup cron
job (02:01 IST) and the `manaooru-db` Postgres database share one `DATABASE_URL`. Moving to a new database:
set `RESTORE_LATEST=1` on the backup job and run it once (see `backend/app/backup.py`). The outage alarm
(`.github/workflows/uptime.yml`) emails the owner when the site, the backup or the database size needs attention.

## Still to do after launch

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
- Market prices: add a free data.gov.in API key as `DATA_GOV_API_KEY` on the server (never in the
  repository) so Agmarknet prices import every 6 hours, or decide who uploads the daily CSV.

- Check the *Reported* history entries against primary records: the *Manual of the Kurnool District* (1886), the Kurnool District Gazetteer and any inscriptions. Then upgrade them to *Recorded* or correct them. Collect old photographs from residents and record written permission for each.

- Approved landmark photos with credits (Tomato Market, Lakshmi Theatre, Government Degree College).
- Check the three starter landmarks and two bus routes, which are seeded as **drafts with no
  contact details**, against local sources, then verify and publish them.
- Confirm the proposed ₹499 / 12-month price with pilot merchants (`PILOT_PRICE_PAISE`).
- The original prototype's eight starter entries weren't in this repository. Import them as drafts
  and keep their existing URLs as slugs.
