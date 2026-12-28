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

## Apartments waiting for a check

Overture files many apartment blocks under the wrong category, most often "historic site", "real estate" or
"construction" (Ravoos Nandan was one). `scripts/area_import.py … --rescue data/places/<area>.json` finds them by
their names ("… Apartments", "… Enclave", "… Residency", "… Meadows", builder names), skips names that say business
(offices, agents, shops, PGs, hotels), and appends the ones the file doesn't have, marked `"check": true`. Run it
again after new data: it adds only what is still missing.

A `check` place is not shown on the site. Residents see it on the Help check page (and from "Can't find your
apartment?" in the My apartment picker): three phones from two connections answering "yes, an apartment here"
confirm it, and it joins the lists and My apartment by itself; three saying "no" hide it. An editor's answer decides
at once. The decision lives in the database (`area_places.decided`), so later file syncs keep it.

## Filling a shop category the list is missing

The Kodigehalli list started as a hand-checked list, and the map import was only used to rescue apartments, so a
category nobody hand-listed stayed empty. Home & hardware had one shop (December 2026), and the import had no rule
for hardware shops either (OpenStreetMap's `shop=hardware` fell into "other retailers", Overture's
`hardware_home_and_garden_store` was ignored). `scripts/area_import.py … --fill home-hardware --into
data/places/<area>.json` appends the category's shops the file doesn't have:

* OpenStreetMap shops (hardware, paint, electrical, lighting, tiles, building materials, furniture…) are listed;
* Overture shops need a hardware or home word in the name (Overture files appliance showrooms, nurseries and design
  studios under the same category). At least 50% sure: listed. 30–50%: marked `check` for residents;
* company offices (Private Limited, factory, warehouse…) and services (construction, works, contractors) are left out.

Run it again after new data: it adds only what is still missing. Any shop category works the same way (December 2026: groceries, food, cafés, clinics, salons and 10 more). Web
addresses, street names and shops the map data files under the wrong category are left out.

### Apartments residents add on the site

Places whose id starts with `added-` aren't in these files: residents added them from "Can't find your apartment? Add it" (`POST /api/area-apartments`). They wait for a check like the rescued apartments and are never retired by the start-up sync. To make one permanent, copy it into the file with the same id.

## details/ (opening hours, phone numbers and food)

`details/<area>.json` holds, per place id, OpenStreetMap opening hours (`hours`) and a phone number (`phone`, from
OpenStreetMap or Overture Maps), one place per line. It is made by `scripts/place_details.py` and bundled by the site
(`frontend/src/components/placeDetails.ts`), which shows an Open now / Closed badge and a Call button. Nothing comes
from Google Maps. Apartments, parks, places of worship and stops never get a phone. Hours the site can't read for
certain show no badge. The server does not read this folder.

Restaurants, cafes and bakeries can also have `diet` (`veg` = pure veg, `both`, `veg-options`, `non-veg`), `food`
(up to two kinds such as `south_indian`, `biryani`, `chinese`) and `fsrc` (where those came from: `osm`, `overture`,
`name`, or a mix). Order of trust: OSM `diet:*` / `cuisine` tags, then the Overture category, then only what the
place's own name says outright ("Pure Veg", "Chicken", "Biryani"). Veg / non-veg is never guessed from words like
"Udupi" or "Biryani".

## Wrong-place sweep

Overture sometimes pins a place near the area while its own address is somewhere else (a Coorg OYO, an Apollo
Pharmacy in Dandeli). `scripts/area_sweep.py --area <file>` reads the Overture addresses of the list's rows and reports
them. With `--apply`, a place whose address names another town is removed (and its line in `details/`), and one whose
address is in a distant part of Bengaluru (Ulsoor, Rajajinagar, JP Nagar, Hennur, Yelahanka, ...), has a 562xxx PIN
or a branch name ("... Jayanagar") gets `check: true`, hidden until residents or an editor confirm it. Addresses no
rule can read safely are decided by hand in `REVIEWED`. Run it after every import or `--fill`.

## Whole-city lists (`city/<town>.json.gz`)

`scripts/city_import.py` builds a whole city's list (Bengaluru: ~50,000 places, ~28 km from the centre) from Overture
Maps Places (and OpenStreetMap via `scripts/osm_tiles.py` when Overpass answers), with the localities (Overture
divisions, Kannada names) for "choose your area". The file is gzipped and **not** bundled by the site: the server
loads it into `area_places` as area `<town>-city` (`area_places.sync_city`) and answers `/api/nearby` for any point,
merging in the hand-checked area lists, which win. Re-run the import to refresh (monthly, with a new Overture release).

## Area pages that must stay

`city/near-pages.json` lists every area page that has been live. New map data never removes one of them. Don't take
entries out by hand; `python scripts/near_pages.py` adds the pages that went live since (the monthly refresh does it).
