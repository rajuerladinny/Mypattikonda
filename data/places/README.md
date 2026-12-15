# Area place lists

One JSON file per area (`kodigehalli.json`). It is the single source for the area's local reference list:

* the website bundles it (`frontend/src/components/local*.ts` read it), so lists show instantly and offline;
* the server loads it into the `area_places` table at start-up (`python -m app.bootstrap`, see
  `backend/app/area_places.py`) and serves `/api/area-places`, where positions saved on the site
  (editor "I'm here", two residents agreeing) win over the ones in this file.

Each place: `id`, `name`, `category`, `type`, `area` (street / locality / landmark), `band` (approximate
straight-line distance from the anchor, metres), `list` (which website list it belongs to), and, when known,
`lat`, `lon`, `pos` (where the position came from) and `acc` (expected error in metres). `batch` points to the
note in `notes` that describes where that group came from; `note` is a remark about one place.

Position sources, most trusted first: `owner` (one-time pin link opened at the shop), `editor`, `photo` (an editor's photo of the name board, its GPS read on the
phone), `residents` (all four saved on the site, not in this file), `pilot`
(the anchor pin), `osm` (© OpenStreetMap contributors, ODbL), `overture` (Overture Maps Places,
CDLA-Permissive-2.0, exact name inside the band), `estimate` (worked out from the address and band, kept only
when accurate to about 210 m). Nothing is copied from Google Maps; `ChIJ…` ids only open a Google Maps search.

Accuracy on the editors' coverage report (`/api/admin/area-places/coverage`): 50 m or better counts as exact
(good enough to measure walking distance), worse as an estimate. The report lists places with no exact
position, nearest to the anchor first, as a walking list for field visits.

## Adding a new area

`scripts/area_import.py` builds `data/places/<area>.json` from OpenStreetMap (Overpass) and Overture Maps Places
(`scripts/overture_fetch.py` makes the CSV; it needs `pyarrow`). It maps both sources to our categories, merges the
same place found twice (same name within 100 m; OpenStreetMap's position wins) and keeps places that are in OSM or
that Overture is at least 90% sure of. The rest go to `data/places/review/<area>.json` for editors, not to the site.
`--compare data/places/kodigehalli.json` measures an import against a hand-checked list instead of writing a file.

Measured on Kodigehalli (December 2026): the import finds 46% of the hand-checked list — most hospitals (42 of 50),
schools (19 of 24), hotels and banks, about 40% of apartments, but almost no small shops (1 of 23 groceries) — and
about 1,700 places the hand list doesn't have. Small shops still need owner pins, photo pins and field visits.
