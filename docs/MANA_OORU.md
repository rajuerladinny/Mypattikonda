# Mana Ooru: one app, many towns

Mana Ooru (మన ఊరు, "our town") is the same app serving several towns. Each town has its own content, editors and settings. Pattikonda is live. Adoni is the pilot, kept as a draft until it has been filled in.

## Phase 1 (done): the foundation

### How a request knows its town
- The web app sends `X-Location: <town>` on every API call.
- Images and beacons can't send headers, so they use `?ooru=<town>` instead.
- With neither, the request is for Pattikonda. Old links, the WhatsApp bot and search engines keep working.
- An unknown town returns 404. It never falls back to another town's data.
- Responses carry `Vary: X-Location`, so browsers, CDNs and the service worker keep one copy per town.

### How towns stay apart (`backend/app/db.py`)
- Town-owned tables (47 of them) have `location_id`.
- New rows get the current town automatically.
- A SQLAlchemy hook adds `location_id = <current town>` to every ORM SELECT, UPDATE and DELETE. That includes joins, relationship loads and `Session.get`.
- Router code doesn't have to remember to filter, so it can't forget.
- Creating town content with no town set fails with an error instead of guessing.
- Shared tables are not filtered: categories, government schemes, how-to guides, mandi prices, national headlines, settings and accounts.
- Addresses (slugs), IFSC codes and similar values are unique per town. Both towns can have `/shops/sri-lakshmi-medicals`.

### Background jobs and scripts
Run them with `with locations.using("adoni"):`. The 7 am morning alert loops over every published town. Price alerts look across all towns, because one market serves several towns.

### Editors
- Admins work on every town.
- Editors and town editors belong to the town they were added in, and are refused anywhere else.

### Per-town settings
Weather (from the town's own coordinates), the "at a glance" facts, farm advice and the morning alert are stored as `key@town`. A new town shows only its district and state until editors add checked facts.

### Private links
Shop owner links and organiser links for other towns include `?ooru=<town>`, so they open correctly on any phone.

### Frontend
- `src/ooru.tsx` (`useOoru()`) provides the town's name and details.
- Interface text writes `{town}` / `{townTe}`, filled in by `t()` and `pick()`. Text from the database is never changed.

### Performance
- **Splitting the download:** every page except Home is its own file, loaded on first visit (`src/routes.tsx`).
- **Prefetching:** a page's file starts downloading when a link to it is touched, hovered or focused. This is skipped in data-saver mode.
- **Library files:** React, the router and TanStack Query are separate files cached across deploys.
- **First download:** 500 KB fell to 327 KB, or 160 KB to about 112 KB compressed.
- **Error boundary:** a broken page shows a message instead of a blank screen. After a deploy, stale page files trigger one automatic reload.
- **Server responses:** gzip compression is on, and fingerprinted build files are cached for a year (`immutable`).

### Starter towns

| slug | status | market | centre |
|---|---|---|---|
| pattikonda | published | Pattikonda | 15.40, 77.52 |
| adoni | draft (pilot) | Adoni | 15.63, 77.28 (approximate) |

A draft town is reachable, so editors can prepare it. It isn't on the town picker.

## Next phases
- **Phase 2:**
  - Town addresses (`/adoni/buses`) and a town picker.
  - Per-town SEO: titles, sitemap and server-rendered pages. These still describe Pattikonda today.
  - Per-town push topics.
  - A per-town WhatsApp bot.
- **Phase 3:** an admin "Add a town" form, and income totals per town.
- **Phase 4:** the Adoni pilot.
  - Adoni editors, checked facts (PIN, STD), bus timetable and shops.
  - Then publish.

## Known limits in phase 1
- Search engines and server-rendered previews show Pattikonda only, until phase 2 adds town addresses.
- One UPI ID, AdSense account and WhatsApp number serve all towns.
- Pattikonda-specific copy stays as written: the About page history, the poster subtitles, and the search box example.
