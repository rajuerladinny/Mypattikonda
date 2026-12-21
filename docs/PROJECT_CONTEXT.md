# Mana Ooru project context

Baseline on 21 December 2026 is [#270](https://github.com/rajuerladinny/Mypattikonda/pull/270). Use the [delivery plan](PRODUCT_ROADMAP.md) for current priorities and [progress](PROGRESS.md) for evidence.

## Where to work

| Concern | Start here | Constraint |
| --- | --- | --- |
| React and TypeScript | frontend/src/App.tsx, routes.tsx and ooru.tsx | Preserve town URLs and language selection |
| Search | frontend/src/pages/Search.tsx, components/smartSearch.ts and components/KodigehalliHits.tsx | Keep Rust/Wasm offline suggestions usable |
| City coverage | backend/app/area_places.py and scripts/city_refresh.py | Retain local corrections when upstream data changes |
| FastAPI routing | backend/app/seo.py and backend/app/locations.py | Direct links and reserved town names must agree |
| Operations | backend/app/backup.py, backend/app/ops.py and .github/workflows/uptime.yml | Storage and age checks alone cannot prove recoverability |

## Handoff

The November launch notes in [ROADMAP.md](ROADMAP.md) provide background. Bengaluru has city-wide discovery. Hyderabad, Vijayawada and Visakhapatnam were introduced as drafts. Check publication state and [city launch tasks](CITY_LAUNCH.md) before announcing them. Imported counts are snapshots, not verified active businesses.

Start M1.1 with a synthetic archive and a disposable database. Review the nonzero return path in restore_latest and add failure tests before changing runtime behaviour. Keep migration and recovery work separate from city publication.
