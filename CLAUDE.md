# Mana Ooru — notes for Claude

A bilingual town guide (Telugu/Kannada + English). Live at https://mana-ooru.com. Public repo, Apache-2.0.
Bengaluru pilot: Kodigehalli, measured from Sowmya Sankalp (13.004874, 77.730565), lists cover ~5 km.

## Map of the code
- `backend/` FastAPI + SQLAlchemy + Alembic (Postgres). Routers in `app/routers/`, startup data sync in `app/bootstrap.py`.
- `frontend/` React 19 + TS + Vite + Tailwind. Pages in `src/pages/`, shared parts in `src/components/`.
  Kodigehalli lists: `NearbyRetail.tsx` (cards), `CategoryHero.tsx` (banner), `PilotStart.tsx` (top block),
  `myApartment.ts` (starting point, distances), `areaData.ts` (bundled area lists).
- `frontend/src/townOpening.ts`: which town the plain address opens (nearest, chosen or default), for every town.
- Home page: `frontend/src/components/home/`, `TownHome.tsx` for every town by default, `CityPage.tsx` for the big cities (list in `pages/Home.tsx`).
- Buses page: `frontend/src/pages/buses/BusTop.tsx` (stand, roads, trains) from `backend/app/bus_page.py`; the timetable is in `pages/Buses.tsx`.
- Trains page: `frontend/src/pages/Trains.tsx` + `pages/trains/` from `backend/app/train_page.py`; trains are entered in Admin → Trains (`routers/trains.py`).
- Shops page: `frontend/src/pages/Shops.tsx` (search, filters, lists) opens with `pages/shops/ShopsHome.tsx` from `backend/app/shop_page.py`.
- Market prices: `frontend/src/pages/MarketPrices.tsx` + `pages/market/` from `backend/app/market_page.py`; markets, names and road distances in `data/markets.json` (`scripts/market_roads.py`).
- Places to visit: `frontend/src/pages/visit/TownVisit.tsx` from `backend/app/visit_list.py`; one place's page is `visit/PlacePage.tsx` from `backend/app/visit_near.py`.
  Shared look of town pages: `components/TownPageTop.tsx` + `town-page.css`.
- Villages around a town (`/towns/<slug>`, home page row): `frontend/src/pages/village/VillagePage.tsx`, `components/villages.tsx` from `backend/app/villages.py`; data in `data/places/villages/<town>.json` (`scripts/village_places.py`, never places by hand).
- Area list pages (`/near/<area>/<kind>`): `frontend/src/pages/near/AreaList.tsx` from `near_category` in `backend/app/area_places.py`.
- Road distances: `data/distances.json` (measured by `scripts/road_distances.py`, never by hand), `backend/app/distances.py`, `frontend/src/pages/distance/`.
- `data/places/<area>.json` area lists (bundled by the frontend, synced to `area_places` at bootstrap).
- `scripts/area_import.py` builds/fills area lists from OSM + Overture. `wasm/` Rust crates.
- Progress log: `docs/PROGRESS.md` (append a short section per feature). Pilot notes: `docs/KODIGEHALLI_*.md`.

## Rules (from the owner)
- Commit as the owner, with **no** Claude attribution trailers or PR footers:
  `git -c user.name=Rajuerladinny -c user.email=13023157+rajuerladinny@users.noreply.github.com commit -m "..."`
- One branch per piece of work: `claude/<topic>-<unix time>`. Never force-push.
- Merge only when the owner says so, and only after CI is green. Show screenshots for UI changes; label mock-ups "SAMPLE".
- Never fabricate data. No data copied from Google Maps (coordinates, hours, phones, photos). OSM/Overture/owner-given only.
- No stock photos on shop cards. No brand logos, film posters or lyrics. Brand colour: green.
- Never ask the owner to paste secrets in chat; they add secrets in the Render dashboard. Keep the owner's details private.
- Ayyappa Nagar list is on hold until the owner asks.

## Before committing
`git checkout -- scripts/__pycache__; rm -f scripts/__pycache__/area_import*.pyc; rm -rf frontend/test-results` — never commit `.pyc` or test output.

## Skills (use these instead of re-deriving steps)
- `/e2e` — start the local DB + server and run Playwright tests with compact output (`scripts/e2e.sh`).
- `/ship-pr` — commit, open the PR, wait for CI, merge on instruction, check the Render deploy.
- `/area-data` — rules and commands for Kodigehalli place lists.

## Gotchas
- API calls need the header `X-Location: bengaluru`, or town data comes back empty.
- GitHub: only `gh api` REST works (no `gh pr`). Don't use `npx` downloads (`npx --no-install` is fine).
- Never run two pytest runs at once (shared test DB).

## Shared instructions

@AGENTS.md
