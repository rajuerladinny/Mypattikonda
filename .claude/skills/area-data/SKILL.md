---
name: area-data
description: Rules and commands for the Kodigehalli (Bengaluru) place lists in data/places/*.json — adding, filling or checking shops, schools and apartments. Use when the owner reports missing or wrong places.
---

# Area place lists

Files: `data/places/<area>.json` (see `data/places/README.md` for the full format). The frontend bundles them
(`frontend/src/components/areaData.ts`); bootstrap syncs them to the `area_places` table.

Rules
- Sources: OpenStreetMap and Overture Maps only, plus names/distances the owner gives. **Never** Google Maps data.
- Never guess coordinates or distances. Unsure rows get `"check": true` (hidden until 3 phones on ≥2 connections, or an editor, confirm).
- `added-…` ids come from residents and are never retired.
- New shop types need a label in `localPlaces.ts` (`placeLabels`) and, if new, an icon alias in `ShopIcon.tsx`, or the list crashes.
- Ayyappa Nagar list: on hold until the owner asks.

Commands
- Fill a category the list is missing: `python scripts/area_import.py --fill <category> --into data/places/kodigehalli.json` (see README "Filling a shop category the list is missing"). OSM dumps can be passed with `--osm`.
- After any import or fill, run the wrong-place sweep: `python3 scripts/area_sweep.py --area data/places/kodigehalli.json` (report), then `--apply`. Another town in a place's own Overture address → removed; a distant part of Bengaluru or a branch name → `check`. Add hand-checked exceptions to `REVIEWED`.
- Overpass (overpass-api.de) is blocked by the proxy here; use a saved OSM dump or Overture.
- After changing data: `backend/.venv/bin/pytest backend/tests/test_area_import.py -q`, then update e2e counts if a test counts rows.
- Live coverage check: `curl -s -H "X-Location: bengaluru" https://mana-ooru.com/api/...`.

Log the change in `docs/PROGRESS.md`.
