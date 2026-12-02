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

## Phase 2 (done): town addresses, picker, search engines, alerts, bot

### Addresses
- Every town except the default lives under its own address: `/adoni/`, `/adoni/buses`, `/adoni/shops/<shop>`.
- Pattikonda keeps its plain addresses (`/buses`), so existing links and search rankings don't change.
- `/pattikonda/...` redirects (301) to the plain address.
- The server removes the prefix and writes `<meta name="ooru">` into the page. The app uses that as its router base, so every link inside a town stays in that town.
- Town names can never take a page's name (`locations.RESERVED`).

### Town picker
- "📍 Change town" appears in the header (inside the menu on phones). It is shown once two towns are live, or while viewing a draft town.
- The choice is remembered on the phone: opening the plain home page goes to the remembered town's home.

### Search engines
Each town gets its own titles, descriptions, canonical and hreflang addresses, structured data (WebSite, City with the town's coordinates, events, places) and crawlable links. The sitemap lists every live town. Draft towns are `noindex` and stay out of the sitemap.

### Alerts and links
- Push alerts open the subscriber's own town (`/adoni/today`).
- QR posters, private owner links and organiser links all use the town's address.

### WhatsApp bot
One number serves every town. Starting a message with a live town's name ("adoni bus", "ఆదోని ధర") answers for that town. The PIN code reply uses each town's checked facts, and says when a town has none yet.

## Phase 3 (done): adding towns without code

Admins get a **Mana Ooru towns** tab:
- **Add a town:** address, English and Telugu names, district, state, the town centre (for weather and distances) and its market name. The town starts as a draft at `/<address>/`.
- **Launch readiness**, counted from the town's own content:
  - a local editor
  - 5 or more emergency numbers
  - 10 or more checked shops and services
  - bus routes
  - PIN and STD codes with a source
  - market prices from the last week
- **Publishing:** possible with items still missing, after a confirmation. Publishing adds the town to the picker, the sitemap and the WhatsApp bot. "Back to draft" hides it again.
- **Main town:** Pattikonda is always live.
- **Edits:** details can be changed, but not the address, so shared links keep working. Moving the centre clears the cached forecast.
- **Income by town:** this month and last month for each town, plus the total. Each town's Income tab keeps its own detailed list.

Town changes are recorded in the activity log.

## Phase 4 (next): the Adoni pilot

This is local work, not code. The readiness list in the admin tab tracks it.

1. Find one or two Adoni editors, open `/adoni/admin`, and add them from the Users tab. They will then belong to Adoni.
2. Add emergency numbers and checked shops and services. Add PIN and STD codes, each with a source (India Post / RBI lists).
3. Photograph the Adoni bus station timetable and enter the routes.
4. Prices: the Adoni market is already in the automatic mandi import, once `DATA_GOV_API_KEY` is set.
5. Publish from the Mana Ooru towns tab, then share `/adoni/` in local WhatsApp groups.

## Known limits
- One UPI ID, AdSense account and WhatsApp number serve all towns.
- Pattikonda-specific copy stays as written: the About page history, the poster subtitles, and the search box example.
