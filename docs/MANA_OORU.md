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
- Categories, schemes, guides, holidays, last dates, news and Tirumala are shared between towns. Editors add drafts; only admins publish them or change live ones (`shared_admin` and `check_shared` in `app/auth.py`).
- Editors keep the mandi prices of their own town's market only, and see only their own town's activity log.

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
| pattikonda | published | Pattikonda | 15.39542, 77.50140 |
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

## Phase 5 (done): Find my town, and Bengaluru as a city

### Find my town
- "🧭 Find my town" in the town picker asks for the phone's location only when tapped.
- The location is compared with the live towns' centres on the phone. It is never sent or stored.
- If a town is within 40 km, the phone shows "You seem to be near Bengaluru (5 km). Switch?". It never switches by itself.

### Bengaluru (draft city, `/bengaluru/`)

**Town fields.** Towns now have:
- `kind`: `town` (with nearby villages) or `city` (with areas). For a city, "Nearby towns" reads "Areas" (ಪ್ರದೇಶಗಳು).
- `second_lang`: Telugu or Kannada. The visitor's choice is "English or the town's own language", so it carries over between towns.
  - For a Kannada town, the `*_te` database fields hold Kannada.
  - Interface text comes from `frontend/src/i18n_kn.ts`, which covers the header, footer, home page, search and map. The rest falls back to English, never Telugu.
  - The Kannada font is a separate download, loaded only in Kannada towns.
  - The brand reads "ನಮ್ಮ ಊರು · Mana Ooru".
- `mandi_district`: the market-price import covers every town's Agmarknet district (Kurnool, Bangalore).

**State-wide content.** Government schemes and how-to guides carry a state. Central schemes apply everywhere; Andhra Pradesh's schemes and MeeSeva guides never show in Bengaluru. A state scheme added while working on Bengaluru is Karnataka's.

**Search engines and alerts.** Search engines get Bengaluru's pages in English (no Telugu alternates). Phone alerts in Kannada towns are sent in English until Kannada alert text exists.

**Admin form.** The "Add a town" form has town or city, the town's language, and the price-data district.

### Before Bengaluru launches (local work)

**Language**
- A native speaker reviews the Kannada interface text.
- The less-used pages still show English in Kannada mode; translate them as needed (`i18n_kn.ts`).

**People**
- Editors for Bengaluru, ideally a few per zone.

**Content**
- Areas (e.g. Whitefield, HSR Layout, Koramangala) under the Towns tab while in Bengaluru, each with its centre.
- Karnataka schemes and guides (Seva Sindhu, Bangalore One), each with an official .gov.in source.
- BMTC/KSRTC routes, emergency numbers and checked shops.

**Data to confirm**
- That Agmarknet's Bengaluru market name contains "Bangalore", once `DATA_GOV_API_KEY` is set.
- The home page art shows the Pattikonda market. A Bengaluru picture (licensed) would be better before launch.

## Phase 6 (done): every town shows only its own things

Opening Bengaluru shows Bengaluru, never Adoni or Pattikonda (like a delivery app shows the restaurants
of your city).

**Slider and photos**
- Each photo in `photos.json` names its `town`; its listing and slide belong to that town.
- This also fixes a startup bug: since phase 1, registering the repository photos needed a town.
- The home page background is the town's own first slider photo, with its credit. Pattikonda keeps its painting. A town with no photo shows a plain background, never another town's picture.

**Landmarks (`backend/app/town_landmarks.py`)** come from each place's Wikipedia article, with the article linked as the source. Coordinates appear only where Wikipedia gives them.
- **Bengaluru:** Vidhana Soudha, Lalbagh, Bengaluru Palace, Tipu Sultan's Summer Palace, Dodda Basavana Gudi and Cubbon Park. Three of them have Wikimedia Commons photos, credited and freely licensed.
- **Gooty:** Gooty Fort, with its existing photos.
- **Guntakal:** the Kasapuram Anjaneya temple (with photo) and Guntakal Junction.
- **Kurnool:** Konda Reddy Fort (no photo yet).
- **Adoni:** the fort, Sri Ranamandala Konda and Shahi Jamia Masjid, kept as **drafts**. Wikipedia only names them, so Adoni's editors must add the details before they show.

**New draft towns:** Kurnool (city), Guntakal, Gooty and Anantapur (city), in migration 0030. Their market prices are imported from the Kurnool and Anantapur districts.

**Other fixes**
- **News:** news feeds belong to a state. Telugu feeds and Telugu cinema show in Andhra towns; Kannada cinema shows in Bengaluru.
- **WhatsApp:** the channel and bot links are per town (migration 0031).
- **Wording:** Pattikonda-only wording (the home intro card, the search example, poster subtitles) is replaced with plain wording in other towns.
- **Language mentions:** Kannada towns say "English and Kannada", never Telugu. A page check finds no Telugu letters on Bengaluru's pages.

**Still to do**
- Photos from Wikimedia Commons, with credit and licence in `photos.json`: Kurnool (Konda Reddy Fort, day and night) and Adoni (the fort's west entrance, a protected monument; the town seen from Ranamandala hill). Still to add, as Commons kept rate-limiting downloads: Anantapur (`File:ANANTAPUR TOWER CLOCK.jpg`, CC BY-SA 3.0) for the new draft listing `anantapur-clock-tower`, whose source is its Commons category. Slides for draft listings (Adoni's, Anantapur's) stay hidden until the listing is published.
- Anantapur's landmarks are still to be chosen, from sources.

## Phase 7 (done): areas in cities

Cities (Bengaluru, Kurnool, Anantapur) are organised in areas, like choosing your area in a delivery app.

**Areas.** An area is a "nearby town" record of kind `area`, with English and local names and a centre.
- Bengaluru starts with 16 areas from Wikipedia (`AREAS` in `backend/app/town_landmarks.py`).
- 10 have Wikipedia's coordinates: Whitefield, Koramangala, HSR Layout, Electronic City, Malleshwaram, Basavanagudi, Rajajinagar, Vijayanagar, Yelahanka and K R Puram.
- 6 have no coordinates there, so their centre is left empty: Jayanagar, BTM Layout, Banashankari, Bellandur, Hebbal and Marathahalli. They work as filters but aren't suggested by "Find my area".

**Listings.** Shops and services can belong to an area: the admin listing form has an Area field, and shop cards show the area. `GET /api/places?area=whitefield` filters by area.

**For visitors**
- Shops and Services have a "📍 Your area" picker and "🧭 Find my area". The phone finds the nearest area within 6 km, and the location never leaves it.
- The choice is remembered per city, and the home page shows it ("📍 Koramangala · Bengaluru Urban district").
- Towns (not cities) show no area picker. Their nearby villages work as before.

**For editors.** Notices, events, local news and board posts already take a village or area; in a city the field reads "Area".

## Phase 8 (done): town launch kit, and Adoni's sourced facts

**Adoni's banks and facts (`backend/app/town_data.py`)**
- **Source:** RBI's list of bank branch IFSC codes, the same source as Pattikonda's.
- **Published:** 28 branches of 21 banks.
- **Kept hidden for checking:**
  - two codes RBI lists with addresses outside Adoni (Hyderabad, Chhattisgarh)
  - a co-operative bank whose name RBI cuts short
  - the three APGB codes RBI lists under Union Bank
- **Left out:** SBI's currency administration cell (not a customer branch) and head-office phone numbers.
- **Facts:** Adoni's PIN 518301 and STD code 08512, from the same list's branch addresses and phone numbers.

**Bulk import (Listings and Numbers tabs)**
- Paste or upload a spreadsheet saved as CSV.
- "Check" lists what would be added and every problem by line number: unknown category or area, bad phone number, half a location, unreadable opening hours, a number already listed. It saves nothing.
- "Add as drafts" then adds the rows as drafts in the current town. Editors check each one and publish it.
- Columns are matched by name, so a Google Sheet exported as CSV works as it is.

**Launch checklist links.** Each missing item in the Mana Ooru towns tab links to that town's editor on the right tab (`/adoni/admin?tab=Numbers`). Only published emergency numbers count.

**Fixes**
- The activity log failed when an editor changed an existing setting, such as the town facts. That's fixed.
- The bank search example no longer mentions Aspari outside Pattikonda.
- Banks without their own badge now show their initials (BOB, BOI, CUB).

## Phase 9 (done): Bengaluru in Kannada, and money per town

**Kannada phone alerts.** Phones that chose Kannada in a Kannada town get Kannada alerts:
- Notices, from the local-language field, which holds Kannada for Bengaluru.
- The 7 am morning alert ("☀️ ಶುಭೋದಯ ಬೆಂಗಳೂರು").
- The daily tomato-price alert.

Telugu text never reaches a Kannada phone; English is the fallback.

**More Kannada interface text** (`frontend/src/i18n_kn.ts`) covers prices, shops, opening hours, listing pages, services, alerts, buses, weather and doctors. Long explanatory notes are still in English. All of it needs a native speaker's review before launch.

**Prices and UPI account per town**
- A town can have its own prices (a big city may charge more) and its own UPI account, overriding the shared ones field by field.
- Towns without their own keep using the shared settings.
- Admins choose "All towns (shared)" or "Only <town>" when saving, and "Use the shared one again" removes a town's own.

## Phase 10 (done): one advertiser in several towns

A shop with branches in several towns (a jeweller in Adoni and Kurnool, a chain of mobile shops) can
pay once and appear in each of them.

- **Copy, don't share.** An admin opens the banner (Ads tab) or morning-card sponsor (Income tab) in its
  first town and uses **Show in other towns**. Each chosen town gets its own copy, with the same dates and
  status. Each town still shows only its own rows, and counts its own views and clicks. The copies share
  a `campaign` key (migration 0033), and banner copies share the uploaded image files. Deleting one copy
  keeps the image files until the last copy is deleted.
- **One sponsor a day per town.** A published sponsor copy that would clash with another sponsor already on
  that town's card is added as a draft, and the reply says why.
- **One payment.** The amount entered while copying is recorded once, in the first town, with a note
  naming every town.
- **Overview.** "Advertisers in several towns" on the Mana Ooru towns tab lists each campaign with its
  towns, status and clicks. It also has Show / Pause / Stop buttons that act on every copy.
- **Fix:** the click link of a banner in any town other than Pattikonda now names its town
  (`?ooru=adoni`). Before, a click from Adoni opened the Pattikonda lookup and failed.

## Phase 11 (done): city features for Bengaluru

### Notices and alerts by area
- **Notices page:** in a city, the Notices page has the area picker. With an area chosen, it shows that
  area's notices and city-wide ones. Other areas' notices are folded under "Notices for other areas".
- **Phone alerts:** a phone can choose its area on the Alerts page. In a city, a notice for one area
  (`town_slug: whitefield`) is pushed only to phones that chose that area; city-wide notices go to
  everyone. Migration 0034 adds `push_subscriptions.area_id`.
- **Towns are unchanged:** in towns like Pattikonda, every phone still gets every notice, villages
  included.
- **Editors:** in a city, the editor's Alerts tab can send to "Only phones in this area" and shows the
  count per area.

### Air quality (off by default)
- **Source:** CPCB's monitoring stations, from data.gov.in ("Real time Air Quality Index from various
  locations"). It is published under the Government Open Data License, which allows commercial use with
  credit. It uses the same `DATA_GOV_API_KEY` as market prices.
- **Not Open-Meteo:** Open-Meteo's free API is for non-commercial use only, and this site sells ads.
- **Where it shows:** the weather page shows the nearest station within 25 km with its index and band
  (Good to Severe), plus other nearby stations. Towns with no station that close show nothing.
- **Before turning it on:** the feed's field names come from developer write-ups, and the sandbox
  couldn't reach data.gov.in to test them. An admin switches it on in the Mana Ooru towns tab, after
  comparing one Bengaluru reading with the same station on airquality.cpcb.gov.in.

### Kannada editor screens
- **Language:** in a Kannada town, the editor follows the site's language switch into Kannada. The tabs,
  buttons and common labels are translated (`adminLang_kn.ts`); longer help text stays English and is
  never shown in Telugu.
- **Field labels:** "Title (Telugu)" reads "Title (Kannada)" there.
- **Morning-alert preview:** shows the Kannada greeting.
- **Review:** a native speaker should review the Kannada before launch.
- **City wording:** Bengaluru's footer and alerts intro no longer mention tomato prices.

### Houses, rooms and PGs to rent (`/rentals`)
- **Posts:** "to rent" board posts gain the type of place (house/flat, room, PG/hostel, shop/office),
  monthly rent, deposit, bedrooms (houses), who it's for (rooms and PGs), and whether the poster is the
  owner or a broker. Migration 0035 adds these columns.
- **Rules:** editors approve every post, as on the board. Rent fields are cleared on any other kind of
  post.
- **Page:** in a city it is filtered by the chosen area (`/api/board?kind=rent&area=whitefield`), with a
  warning never to pay a token advance before seeing the place. It works in every town, in English,
  Telugu and Kannada.

### Bengaluru civic helplines (drafts)
- **Numbers:** BBMP 1533, BESCOM 1912, BWSSB 1916, BMTC 1800 425 1663 and Namma Metro 1800 425 12345,
  as the agencies publish them.
- **Drafts:** they are seeded as drafts. An editor calls each one and publishes it only once it
  answers.

## Phase 12 (done): delivery areas, doctors seeing patients now, rental highlights

### Shop delivery areas
- **Editor form:** a listing has "Also delivers to" checkboxes for the town's villages or city areas.
  Editors tick only what the shop told them.
- **Area filter:** choosing an area (Koramangala) shows the shops there and the shops that deliver
  there. Each card says "🛵 Delivers to …".
- **Data:** the table `place_delivery_areas` (migration 0036). Only published areas are shown publicly.

### Doctors seeing patients now
- **Filter:** the Doctors page has an "Only doctors seeing patients now" box (`?now=1`, API
  `open_now=true`). It works from OPD timings. A doctor with no timings is left out; nobody is shown
  as available without them.
- **By area:** in a city the Doctors page has the area bar. It shows doctors whose linked clinic
  listing is in that area. Doctors without a linked clinic appear only under the whole city.

### Rental highlights
- **Already working:** rentals are board posts, so the highlight offer worked before this phase:
  ₹49 for 7 days, confirmed by an editor in the Income tab.
- **New:** the offer now talks about a "listing" and finding a tenant, with Kannada in Kannada
  towns. Editors see rentals marked "Rental" in the highlight list.

## Phase 13 (done): events by area, lost and found matches, advertiser reports, Rahu kalam

### Events by area
- **Filter:** the Events page has the area bar in cities. Choosing an area shows its events, events at
  listings in that area, and events for the whole city.

### Lost and found matches (editors)
- **Where:** the Board tab shows "Possible lost and found matches".
- **Rule:** an open "lost" post and an open "found" post match when they are in the same village or
  area, were posted within 30 days of each other, and share at least two words about the item.
- **Only a suggestion:** the editor calls both people and checks the details before passing on a
  number. "Not the same item" hides a pair for good.

### Advertiser report
- **Making a link:** under each banner in the Ads tab, "Report link for the advertiser" makes a
  private link. Send it on WhatsApp.
- **What it shows:** views, taps and tap rate per town and month. A campaign in several towns shows
  every town.
- **Privacy:** only a hash of the link is stored. Making a new link stops the old one. The page is
  `noindex` and blocked in robots.txt.

### Rahu kalam, sunrise and sunset (`/timings`)
- **What it shows:** today's Rahu kalam, Yamagandam and Gulika kalam, with sunrise, sunset and a
  7-day table. It has a share button for WhatsApp.
- **Search:** it is in the sitemap, with titles such as "Rahu kalam today in Adoni".
- **How it is worked out:** calculated from the town centre (`app/suntimes.py`, NOAA solar
  equations) and checked against published sunrise tables. Daytime is split into eight parts, with a
  fixed part for each weekday, as in printed calendars. The page says that local panchangams can
  differ by a few minutes.
- **No outside data:** nothing to verify or keep up to date.

## Phase 14 (done): holidays and festivals, Rahu kalam every morning

### Holidays and festivals (`/holidays`)
- **What it covers:** government, optional and bank holidays, and festival days. The top of the page
  shows the next holiday ("in 3 days"), with a share button.
- **Search:** it is in the sitemap, with titles such as "Holidays and festivals in Adoni this year".
- **Adding a year (editors):** in the Holidays tab, paste the year's list, one line per day:
  `2027-01-14 | Sankranti | సంక్రాంతి | public`. Name the source (the G.O. number or RBI page).
  Everything is added as a draft; editors check it against the order, then publish all.
- **Per state:** each row belongs to the town's state, so Karnataka's list and its Kannada names never
  show in Andhra Pradesh. State orders already include the national holidays.
- **Before launch:** an editor in each state adds the 2027 list from the government order.

### Rahu kalam and holidays on the home page and morning card
- **Home page:** a small card shows today's Rahu kalam and sunrise. When a holiday is within two
  weeks, it shows that too.
- **Morning card image:** shows the Rahu kalam, sunrise and sunset, and today's festival if there is
  one.
- **7 am alert:** now ends with "Rahu kalam 10:45–12:10" and names today's holiday.

## Phase 15 (done): what happened to my report, and last-checked helplines

### "What happened to my report?"
- **For the sender:** after sending a correction or suggestion, they get a link. On the Contact page
  they can type their reference (PTK-…) and see its status: received, being checked, done, or closed
  without a change.
- **Editor's reply:** in the Inbox, each report has a "Reply shown to the sender" box, for example
  "Phone number corrected."
- **Privacy:** the lookup never shows the message, the sender's contact or the editor's private
  note. It only works in the town where the report was sent.

### Helplines: last checked
- **Editors:** each number in the Numbers tab has a "📞 Called, it works" button.
- **Visitors:** the Emergency page shows "Checked 4 Dec 2026" under each helpline.
- **Re-check list:** local and state helplines are due every 3 months.
- **Never test-called:** emergency lines (100, 108…) and national numbers stay out of the list, so
  nobody ties up the line.
- **Stale warning:** listings and doctors last checked over a year ago show "Last checked over a
  year ago: call before you go."

## Phase 16 (done): clinic token display and the weekly digest

### Clinic token ("Now seeing token 14")
- **Editors:** in the Doctors tab, "🎫 Token link for the clinic" makes a private link. Send it to the
  clinic on WhatsApp, only with the doctor's agreement. A new link replaces the old one, and "Turn off
  token" stops it. Only a hash of the key is stored (migration 0040).
- **Clinic (`/clinic-token`):** the assistant taps **Next** as each patient goes in. There is also −1,
  "set a number", "Doctor away" and "Close for today". The phone remembers the link. No sign-in is
  needed, and nothing about patients is stored.
- **Patients:** the Doctors page shows "🎫 Now seeing token 14 · updated by the clinic 3 min ago" and
  refreshes every minute. Yesterday's number is never shown; each day starts again from 0.

### Weekly digest (`/this-week`)
- Since December 2026 the site writes and publishes it itself every Monday (`app/week_page.py`); an editor can hide a week or save their own text.
- Phones that chose "Your week in town" get one message about it on Sunday evening, unless the week is quiet.
- **Editors:** a "Weekly digest" tab builds a draft for the week (Monday to Sunday). It uses only what
  is already published: holidays, events (a weekly market appears once), notices, today's market
  prices and the number of new jobs. Editors correct it, save it and publish it. Two texts are
  kept: English, and Telugu (Kannada for Karnataka towns). From Saturday on, the draft is for next week.
- **Visitors:** `/this-week` shows the latest digest with "Send on WhatsApp" and "Copy text", a
  language switch, and earlier weeks. It is in the sitemap and the footer.
- **Each town** has its own digest (migration 0041).

## Phase 17 (done): each town its own logo

Before this, every town showed Pattikonda's tomato, and installed apps and alerts were all named
"Pattikonda". Now each town has its own emblem: a coloured disc with a white picture of what the town
is widely known for.

| Town | Emblem | Why |
|------|--------|-----|
| Pattikonda | Tomato with a hill | The original mark: tomato market, konda (hill) |
| Adoni | Cotton boll | A major cotton market |
| Bengaluru | Tree | The Garden City |
| Kurnool | Fort tower | Konda Reddy Buruju |
| Guntakal | Railway track | A railway junction and division headquarters |
| Gooty | Hill fort | Gooty Fort above the town |
| Anantapur | Groundnut | Known for groundnut farming |
| Any new town | Its first letter | On a colour of its own, until an admin picks a picture |

- **Where it shows:** the header, footer, town picker, browser tab, home-screen app icon, phone alerts
  and the WhatsApp/Facebook share picture.
- **One drawing, two outputs:** `app/logos.py` draws each emblem once as SVG for pages and once as PNG
  for icons and the share picture, served from `/api/brand/<town>/…`. Addresses carry a version, so a
  new choice shows at once.
- **Installed app per town:** each town has its own app manifest, with its name, icons, start page
  (`/adoni/`) and shortcuts. Adoni installs as "Adoni", not "Pattikonda".
- **Admins:** in the Mana Ooru towns tab, "🎨 Logo" chooses another picture (temple tower, fort,
  tree…) or colour, with a preview. "Back to the built-in logo" undoes it (migration 0042).

## Phase 18 (done): train timings, and apartment and society notices

### Train timings (`/trains`)
- **Editors (Trains tab):** name the town's station, or the nearest one with its distance (Pattikonda
  has no station of its own). Paste trains one per line from the Indian Railways timetable (NTES app or
  indianrail.gov.in): `number | name | from | to | arrives | departs | days | platform`. Days can be
  `daily`, `Mon-Sat`, `Tue,Fri` or `except Sun`. Every line names its source and is added as a draft;
  publishing records the day it was checked, and "Checked today" updates it later.
- **Visitors:** the next trains from now (today and tomorrow, in India time), then every train with a
  search box and a "Running today" filter. The page shows the oldest check date and asks people to
  confirm live running with the railway (NTES app or 139) before they travel. It is in the sitemap and
  the footer (migration 0043).
- **No timetable is entered yet.** The page says so until an editor adds one.

### Apartment and society notices (`/society`)
1. A residents' association asks to join from the notices page: name, area, building, number of homes,
   and a contact person with a phone number. Only editors see the phone number.
2. The request arrives in the Inbox and in the new **Societies** tab. An editor calls the contact,
   then presses Approve; the site shows a private link once, to send on WhatsApp.
3. From that link the association posts short notices: water, power, road or parking, health camp,
   meeting. They go live at once on the notices page in its area, marked "🏢 association name".
   Limits: 5 live at a time, 6 a day, each for at most 14 days, starting within 30 days.
4. The association can remove its own notices. Editors can remove any notice, give a new link (the old
   one stops working), suspend the association (its live notices come down) or delete it
   (migration 0044). The page is not indexed by search engines.

## Phase 19 (done): Tirumala darshan and TTD news (`/tirumala`)

Many people ask how to book Tirumala darshan and when tickets open. The page is the same in every town.

- **Ways to get darshan:** free SSD tokens at the Tirupati counters, ₹300 Special Entry (online only),
  seniors and the differently-abled, SRIVANI Trust, sevas (lucky dip or direct) and rooms, each with
  how it is booked. Then "Before you go": official site only (TTD warns about fake sites), dress code,
  no phones inside, and the TTD call centre 155257. In English, Telugu and Kannada.
- **We never sell or book tickets.** Every booking goes to TTD's official site, ttdevasthanams.ap.gov.in.
- **When TTD opens bookings:** editors copy each date from TTD's own press note on news.tirumala.org
  (Editor → Tirumala), naming it as the source. Each is a draft until checked and published.
- **Phone alert:** people who choose "Tirumala" on the alerts page (the page links to `/alerts?topic=tirumala`,
  which ticks it) get one message about 16 hours before booking opens: 6 pm the evening before a 10 am
  opening. Each town sends it once (migration 0045).
- **TTD news:** headlines from TTD's official news site and Google News (English everywhere, Telugu in
  Andhra towns), linking to the publisher. Admins can hide any headline in the News tab.
- **Checking the guide:** rules change often. "Guide checked today" in the Tirumala tab records when an
  editor last read the text against TTD's site; the page shows that date.

## Phase 20 (done): TTD fees, checked against TTD's official pages every day

The site never copies prices from TTD's pages on its own: a wrong read would show a wrong price.
Instead:

- **Editors enter each fee** (Editor → Tirumala → TTD fees) with the address of the official TTD page it
  was read from. Only pages on ttdevasthanams.ap.gov.in or tirumala.org (including news.tirumala.org)
  are accepted. A fee is a draft until published; publishing records that it was checked today.
- **Every day the server re-reads those pages** and records the rupee amounts on each one. It ignores
  scripts and ASP.NET view state, so only a real change in prices counts.
- **A fee is flagged** on the public page ("TTD's page has changed since; confirm the fee there") when:
  the amounts on its page changed after it was last checked, its own amount is no longer on the page,
  or nobody has checked it for 4 months. "Checked today" (or a corrected amount) clears it.
- **Editors see** for each page when it was read, the amounts found on it, and any error.
  "Read the TTD pages now" runs the check at once. A page that shows no amounts (TTD's booking site
  draws its prices with JavaScript) cannot be watched: link a page or press note that lists the fee in
  its text.
- **Starting fees (drafts, not shown):** ₹300 Special Entry Darshan, ₹50 laddu, SRIVANI ₹10,000 donation
  and ₹500 ticket. An editor checks each on TTD's site and links the exact page before publishing.
  Seva fees are not added: sources disagree and TTD may have raised them.
- The daily check runs where outbound fetching is on (`NEWS_AUTO_REFRESH`). Migration 0046.

## Phase 21 (done): the Telugu / Kannada calendar day (panchangam), hidden until checked

- **Calculated on the server** (`backend/app/panchang.py`, plain Python, no extra package): the sun and
  moon positions follow Meeus, *Astronomical Algorithms* (chapters 25 and 47), with the Lahiri ayanamsa.
  New and full moons come out within 2 minutes of published times; tithi end times within a few minutes
  of printed panchangams. Tests check Ugadi 2025 (Vishvavasu), Ugadi 2026 (Parabhava), Deepavali 2025
  and the Adhika Jyeshtha of 2026.
- **For each day, at sunrise in the town:** samvatsara, masa (amanta, with adhika months), paksha,
  weekday, tithi, nakshatra, yoga and karana, each with the time it ends and what comes next.
  Names are in English, Telugu and Kannada.
- **Hidden until an admin switches it on.** Editor → Panchangam shows a week (any start date) to compare
  with a printed Telugu or Kannada panchangam. Only an admin can switch it on, and must name the
  panchangam and days compared; that is recorded with the date. "Hide it" turns it off again.
- **Where it shows once on:** a "Panchangam today" panel on `/timings` (with a note to follow your priest
  for muhurtams), and one line under Rahu kalam on the home page.
- Also fixed: in Kannada, times said Telugu day-part words; they now use Kannada ones.
- No migration (the switch is a site setting).

## Phase 22 (done): Last dates to apply (`/deadlines`), with phone reminders

People miss exam fee dates, admissions, scheme applications and card updates (ration e-KYC, Aadhaar
linking) because the date reaches them late, or wrongly, through forwarded messages. This page lists the
last date for each, checked on the official website, and reminds phones before it passes.

- **Editors add each last date** (Editor → Last dates): kind (exam and jobs, admission, scheme, cards and
  documents, tax and bills, other), title in English and the local language, who it is for and the fee,
  the opening date (optional), the last date and the official page.
- **Only official pages can be published:** https sites ending in gov.in, nic.in, ac.in, edu.in, res.in or
  .gov, and a few exam bodies on their own domains (ibps.in, sbi.co.in, rbi.org.in). Anything else stays a
  draft with a warning. Publishing records the day it was checked ("Checked again today" renews it);
  changing the link puts it back to draft.
- **State or all India:** a last date belongs to the town's state, so Andhra Pradesh's ration e-KYC never
  shows in Bengaluru. Tick "For all of India" for NEET, income tax and similar.
- **Public page:** open ones first, soonest first, with a coloured "3 days left / Last day tomorrow /
  Last day today" label, the official link, **Add to calendar** (an .ics file with an alarm the day
  before) and Share. Ones that closed in the last week stay at the bottom, greyed, with a note that dates
  are sometimes extended.
- **Reminders:** phones that chose the new "Last dates" alert get one 3 days before and one the day before,
  from 9 am, once per town (in English, Telugu or Kannada).
- **Also shown** on the home page (the nearest last date within a week, under Rahu kalam) and on the good
  morning card (last dates within 3 days).
- Also fixed: on phones narrower than 420px the header's Menu button was pushed off the screen; the
  weather chip is now hidden there (weather stays on the home page).
- Migration 0047. No last dates are added by the migration: editors enter each from the official page.

## Phase 23 (done): alerts the site works out by itself (no editor work)

- **Heat and heavy-rain warnings** from the MET Norway forecast the site already fetches:
  very hot (42 °C or more), extreme heat (45 °C or more, IMD's heatwave mark) and heavy rain
  (30 mm or more in a day), for today and the next two days. Each comes with what to do (water, shade,
  field work early; no crossing flooded roads or low bridges, crop covered, away from poles in lightning),
  in English, Telugu and Kannada.
  - Shown under the price ticker at the top of the home page and on `/weather`, which says it is worked
    out from a forecast that can change.
  - Phones that chose the new "Weather warnings" alert get it the evening before (from 6 pm), or in the
    morning (6 to 10 am) if it first appears the same day. Once per town per day; a heat warning is not
    repeated when it turns into extreme heat.
- **Ekadashi, Purnima and Amavasya** from the calculated panchangam, each on the day it is current at
  sunrise, as printed calendars list them (a tithi that falls between two sunrises goes to the day it
  falls in; one that spans two sunrises goes to the first). Checked against Rama Ekadashi and Deepavali
  Amavasya 2025, Kartika Purnima 2025, Vaikuntha Ekadashi 2025 and Pushya Purnima 2026; a year has
  23 to 26 Ekadashis and 12 or 13 of each of the others.
  - Listed on `/timings` (next six), and "Tomorrow: Margashira Shukla Ekadashi" on the home page.
  - Phones that chose "Ekadashi, Purnima and Amavasya" are told the evening before, with a short line on
    the custom (fasting broken on Dwadashi; Satyanarayana vratam; tarpanam).
  - Only while the panchangam is switched on (Phase 21): the one check an admin does once. The alert is not
    even offered until then. The page notes that some temples observe Ekadashi a day apart.
- No migration. Runs where morning alerts are on (`MORNING_PUSH`).

## Phase 24 (done): prices this week, and a search page for every crop (automatic)

- **This week vs last week** on the market prices page (`#week`): for every crop at the town's market,
  the average of the last 7 days against the 7 days before, the week's low and high, and the number of
  market days. Worked out only from the saved daily prices; a change is shown only when both weeks have at
  least two market days, so nothing is guessed. Tapping a crop opens it.
- **Every Sunday evening** (6 to 11 pm), phones that chose prices get the week's three biggest moves, e.g.
  "Groundnut ₹6,400/quintal ▼9% · Tomato ₹21/kg ▲5% (vs last week)". Once a week per town; nothing is
  sent when there are not enough market days.
- **A page per crop**: `/market-prices/groundnut`, `/market-prices/onion` and so on (old `?crop=` links still
  work). The server writes each page's title ("Groundnut price today at Pattikonda market (₹ per
  quintal)"), a description with the latest price and the week's change, and a table of the last market
  days, so search engines can list "<crop> price today <town>". Crops with a price in the last 30 days go
  in the sitemap; tomato stays at `/market-prices`.
- No migration, no editor work: it uses the prices that are already imported or entered each day.

## Phase 25 (done): Namma Metro route planner for Bengaluru (Rust, in the browser)

- **`/metro`** (Bengaluru only): type two stations and see the line, which way ("towards Challaghatta"),
  where to change trains, the number of stops and a rough time (about 2.2 minutes a station, 5 to change;
  waiting time not included, and the page says so). Spelling mistakes and other names work: "majestc",
  "whitefeild", "silk board", "kr puram", "kempegowda", "ecity". Each trip has a shareable link
  (`/metro?from=…&to=…`), and the last trip is remembered on the phone.
- **Written in Rust** (`wasm/metro`), compiled to WebAssembly (~96 KB) and run in the visitor's browser:
  typo-tolerant search (edit distance) and the quickest route (Dijkstra over every station on every line,
  with a cost for changing). No server call per search, so it is instant, and after the first visit it works
  offline (the file is cached for a year under a content-hashed name). The page's security policy allows
  WebAssembly only (`'wasm-unsafe-eval'`), not JavaScript eval.
- **Fares and first/last trains are not guessed**: the page links to BMRCL's official site.
- **One admin check, no editor upkeep**: the "Metro" editor tab (Bengaluru only) lists every line's stations
  in order, with a trip preview. An admin compares them with BMRCL's network map and switches the planner on,
  naming what they compared with. Until then the page says it is being checked and no link to it shows
  (home, footer, sitemap). When BMRCL opens a new section (e.g. the Pink line), hide it, update
  `wasm/metro/src/data.rs`, run `scripts/build-wasm.sh`, and switch it on again.
- Tests: `cargo test` (10 Rust tests, in CI) and `tests/test_metro.py`.

## Phase 26 (done): search that forgives spelling and understands Telugu typed in English (Rust)

- **Suggestions as you type** in every search box, worked out on the phone by a second Rust engine
  (`wasm/search`, ~70 KB WebAssembly, loaded the first time someone taps a search box):
  - spelling mistakes: "srisailm" → Srisailam, "doctr" → Doctors, "kurnol" → the Kurnool bus;
  - Telugu and Kannada typed in English letters, and the other way round: "tamata" → Pattikonda Tomato
    Market and Market prices; "మంత్రాలయం" → Mantralayam; "ಮೆಟ್ರೋ" → Namma Metro;
  - several words: "kasapuram temple";
  - the site's own pages by the words people use ("rahu" → Rahu kalam, "ifsc", "pension", "108").
- **Works with no signal** once loaded: the town's index (`/api/search-index`, public entries only, about
  10 KB for Pattikonda) and the engine are cached, so every key press is answered on the phone.
- **"Did you mean"** on the search page when the server finds nothing spelled exactly that way.
- **Shared Rust text code** (`wasm/fuzzy`): Telugu and Kannada letters to English letters, a sound-alike
  spelling (aspirates, long vowels, doubled letters and the Telugu final "-u" folded together), edit
  distance and scoring. The metro planner now uses it too.
- Nothing to enter: the index is built from shops, places, bus routes and doctors already published.
- Tests: `cargo test` in `wasm/fuzzy`, `wasm/metro` and `wasm/search` (CI job `rust-wasm`), and
  `tests/test_search_index.py`.

## Phase 27 (done): metro from where you are (Rust)

- **"📍 Nearest station to me"** on `/metro`: the phone's location goes into the Rust engine, which returns
  the three nearest stations with the straight-line distance. Tap one to start from it. The location stays
  on the phone (never sent).
- **Type your area instead of a station**: "Koramangala" offers "nearest station: Central Silk Board
  (1.07 km)", using the city's areas (already on the site) and the station positions. A note under the box
  says which station was picked and why.
- **Station positions** (81 of 83) come from each station's English Wikipedia article (credited on the
  page), in `wasm/metro/src/data.rs`. Attiguppe and Banashankari have no position there and are left out
  rather than guessed.
- **An automatic check for wrong positions**: next stations on a line should be 0.3 to 4.5 km apart.
  It finds Wikipedia's mistakes (South End Circle given Jayanagar's exact position; Konanakunte Cross and
  Doddakallasandra 10 m apart; Mysuru Road and Nayandahalli 170 m apart). Those stations are not offered as
  "nearest" until fixed, and the Metro editor tab lists them for the admin's one-time check against BMRCL's
  map. Fix a position in `data.rs`, run `scripts/build-wasm.sh`, and the warning goes away.
- Tests: 13 Rust tests in `wasm/metro` (nearest station, distance, the checks).

## Phase 28 (done): type Telugu or Kannada with English letters, anywhere on the site (Rust)

- **One switch for every text box** (asking the town, wishes, board posts, lost and found, contact, and the
  editors' Telugu fields): while a box is focused, "అ తెలుగు typing" shows at the bottom of the screen
  (ಕನ್ನಡ in Kannada towns). When on, each word becomes Telugu letters as it is finished (space, full stop,
  comma, new line): `namaskaaram` → నమస్కారం, `sundaram` → సుందరం, `ammaku` → అమ్మకు.
  Backspace straight after a word brings the English letters back (and leaves that word in English).
  The choice is remembered on the phone. Phone, e-mail, number and search boxes are never changed;
  all-capital words (ATM, SBI) stay as typed.
- **The scheme** (shown on the switch: "type as it sounds"): long vowels aa, ee/ii, oo/uu, E, O;
  capitals inside a word for ట డ ణ ళ ష (`konDa` → కొండ, `ganTalu` → గంటలు); n before a consonant and a
  final m are written ం. It is a typing aid without a dictionary, so English words typed with English
  spelling come out as they sound letter by letter (`bus` → బుస్; type `bas`).
- **Rust**: `fuzzy::from_latin` (shared with search), compiled into `wasm/typing` (~34 KB), loaded only when
  someone switches it on; nothing typed leaves the phone.
- Tests: `cargo test` in `wasm/fuzzy` and `wasm/typing`.

## Phase 29 (done): the same text engine on the server (Rust)

The matching behind site search (`wasm/fuzzy`) now also runs on the server, as a small native program
(`wasm/textkit`, ~370 KB) that the backend calls through `backend/app/textkit.py`. Three places use it:

- **WhatsApp bot**: each word of a message is matched against what the bot knows (its commands, crops,
  markets, the town's bus destinations, town names), so `bus kurnol` → buses to Kurnool, `wether` → the
  forecast, `doctr` → doctors, and Telugu typed in English letters works: `tamata dhara`, `pathi dhara`,
  `vaatavaranam`. The reply stays in the language the message was written in. New command: **doctor** /
  డాక్టర్ (link to the doctors page). Careful by design: a word is only changed when its first letter agrees
  and, across scripts, short words must sound exactly the same (so `very` is not read as వరి, `fine` not as
  పిన్); ordinary words (hello, thanks, when, where) stay as sent.
- **Duplicate warnings** in the editors' inbox: a "Suggest a listing" message that names a listing already on
  the site, in any spelling or script ("Sree Sai Medical" or "శ్రీ సాయి మెడికల్స్" for *Sri Sai Medicals*),
  shows "⚠️ Already listed?" with a link, before anyone adds it twice. Single short names ("Sai") never
  count.
- **Lost and found matches** now meet across spellings and scripts: "purse" and "పర్సు", "mobail" and
  "mobile". Common Telugu words (దగ్గర, పోయింది, దొరికింది…) are ignored like the English ones.

If the program is missing (a local setup without Rust), everything falls back to the old plain matching.
The Docker image builds it (a Rust stage, tested during the build); CI builds it before the backend tests.
The shared sound-alike key also learnt two folds, which search in the browser gets too: the silent final
e of English spelling ("purse", "temple") and Telugu "ayi" for "ai" (సాయి = Sai).
Tests: `cargo test` in `wasm/textkit`; `backend/tests/test_textkit.py`.

## Phase 30 (done): metro Pink Line, and automatic re-check when the network changes

- **Pink Line, first section** (opened 14 Nov 2026): Kalena Agrahara, Hulimavu, Bilekahalli IIMB,
  NS Palya - JP Nagar 4th Phase, Jayadeva Hospital, SG Palya (Suddagunte Palya). Jayadeva Hospital is the
  change to the Yellow Line, so `Kalena Agrahara → Electronic City` is one change. Station list and positions
  from Wikipedia (read 4 Dec 2026); searchable as `iimb`, `ns palya`, `suddagunte`, `bannerghatta road`.
  The underground section on to Nagawara (expected 2027) and the Blue (Airport) Line are not open yet.
- **A changed list is never shown unchecked.** The station list carries a version (`VERSION` in
  `wasm/metro/src/data.rs`, the date the newest section opened; `NETWORK` in `backend/app/routers/metro.py`
  must match, a test checks). Switching the planner on records which list was compared. When the list
  changes, the planner hides itself and the Metro tab says "The station list has changed … compare with
  BMRCL's map again"; an admin compares and switches it on, as the first time.
- **To add a section later:** add the stations (and positions) in `data.rs`, set `VERSION` and `NETWORK` to the
  opening date, run `scripts/build-wasm.sh`, then an admin re-checks in the Metro tab.

## Phase 31 (done): Padham, the daily word game (Rust)

Something fun to come back to every day, aimed at young people as much as anyone (`/play`):
- **One word a day for the whole town**, in the town's language (Telugu, or Kannada in Bengaluru): an emoji
  clue and the word's letters shuffled with two decoys. Tap the letters in order against the clock; a wrong
  order shakes and counts as a try. Hints fill in a letter (fewer hints, more ⭐). "Type it" accepts the answer
  in either script or as it sounds (`nimmakaya`). An **Aa** switch shows the tiles in English letters
  (`ni · mma · kaa · ya`) for those who speak the language better than they read it.
- **Reasons to come back and share:** a 🔥 streak and best streak (kept on the phone), a WhatsApp share card
  that shows the score without the answer (`🧩 Padham #4 · Pattikonda / 🟩🟩🟨🟩 ⭐⭐ 0:42 🔥3`), "faster than 67%
  of Pattikonda today", how many played, a countdown to the next word, and unlimited practice rounds.
  The home page shows a "Today's word just dropped" card while the game is on.
- **Rust** (`wasm/game`, 66 KB): cuts words into the letters people read (క్యా · రె · ట్, not code points),
  shuffles the same way on every phone for the day, picks decoys, and checks typed answers with the shared
  sound-alike matching. Runs on the phone, so the game is instant and works on a weak signal.
- **Privacy:** only a time and a hint count are sent (no name, number or device id), kept 90 days.
- **Editors** (Games tab): read the starter list (58 Telugu, 52 Kannada everyday words with emoji clues),
  hide any word that is wrong, add local words; an admin switches the game on. After that nothing needs
  doing: the word of the day is fixed the first time someone opens it and does not repeat within 45 days,
  and the tab shows the last week's words, players and typical time.
- Tests: `cargo test` in `wasm/game`; `backend/tests/test_games.py`.

## Phase 32 (done): our own ad, "A website or app for your shop"

- A page at `/get-a-website` (all towns, English, Telugu and Kannada) offering websites and apps for local
  shops, clinics, schools and businesses: what we make, why us, how it works, and "price on request".
- A "From Mana Ooru" card on the home page and a footer link. Both stay hidden, and the page is left out of
  the sitemap, until an admin fills in an email or WhatsApp number under **Admin → Ads** (shown publicly).
  The name shown defaults to "Websites & apps by Mana Ooru" and can be changed there.
- The WhatsApp button opens a chat with a ready-made message; a 10-digit number gets +91 added.
- A "Freelance" section for companies anywhere: full-stack web apps, AI features, WhatsApp/chat bots,
  automation, Rust, and fixing existing apps, with its own enquiry buttons and message.

## Phase 33 (done): the weekly photo contest

- `/photo-contest` in each town where an admin switches it on (Admin → Photo contest). A new theme every
  Monday from a list of 14 (sunrise, market day, fields, food, animals, temples, rain, colours…), picked
  automatically; next week's theme is shown so people can plan.
- Anyone can send a photo (two a week per phone, with a "I took it and everyone in it agreed" box). A photo is
  shown only after an editor approves it; rejected photos are deleted with their files.
- One vote per phone per week, which can move to another photo; at most 25 votes a week from one connection.
  Only keyed hashes of the phone's random id and the IP address are stored.
- When the week ends, the photo with the most votes wins: it is shown at the top of the page and on the home
  page card all next week, and stays in the winners' list. Photos that did not win are deleted after 8 weeks.

## Phase 34 (done): the weekly town quiz

- `/quiz`: five multiple-choice questions every Monday, the same for the whole town, made automatically from
  what the site already publishes and editors have checked: this week's market prices (costliest per kg,
  biggest rise), the first daily bus to a destination, train times, upcoming holidays, history dates, and the
  town's places (which is a temple, how a name is written locally). Wrong options are other real values of
  the same kind, so nothing is invented. Ties and part-week buses are left out.
- The week's questions are stored the first time anyone opens the quiz, so later edits never change them.
- Each answer links to the page it came from. Scores are anonymous (score and time) for "better than 70% of
  the town"; a share card (🟩🟥) for WhatsApp; a home page nudge until this phone has played.
- Admin → Games shows this week's questions with the answers marked; an admin switches it on (only possible
  once the site holds enough checked information for 5 questions).

## Phase 35 (done): My badges

- `/me`: a level (New in town → Regular → Local hero → Town legend), points, stats (streak, best streak, words
  solved, quiz average, sections explored, contest wins) and 14 badges with progress bars: Padham streaks of
  3/7/30 days, no-hint and under-30-second solves, quiz starter / 5 out of 5 / 4 weeks, photo contest voter /
  photographer / champion, and explorer badges for opening 10 and 25 sections.
- Kept on the phone only: worked out from what the games already store in the browser plus the sections the
  phone has opened. The contest part asks `/api/contest/me` with the phone's own random id (only keyed hashes
  are stored). No account; a "Clear" button removes it. Badges of games that are off in a town are hidden.
- Linked from the Padham result, the quiz score card, the photo contest and the footer; a share card for WhatsApp.
  Not indexed by search engines.

## Phase 36 (done): For you, and the evening game reminder

- **For you** (top of the home page's side column): a phone pins up to 4 crops and 4 bus routes. The card
  shows each crop's latest price with this week's change (from `/api/market-prices/week`) and each route's
  next departure in India time ("in 25 min · 4:30 pm", "tomorrow 5:30 am"), from the bus timetable,
  soonest first. A "your day" row shows whether today's word is done, the 🔥 streak and the quiz, but only
  once the phone has played. Nothing pinned: a "Make this page yours" prompt. Pins stay in the browser
  (`mana-ooru-pins:{town}`); nothing is sent to us. Hidden in towns with no prices and no bus timings.
- **Evening game reminder**: push topic `games`, chosen by the person. At 6:30 pm India time, once a day per
  town (`app/game_reminder.py`, same claim-once pattern as the morning push), "🧩 Today's word is live" with
  the real number of people from the town who already played (said only from 3 players up). On Mondays it
  adds that a new quiz is out; in a town with only the quiz on, it is sent on Mondays only. Never sent, and not
  offered in Alerts, where both games are off. Runs with the other loops when `MORNING_PUSH` is on.
- **🔔 Remind me daily** button on the Padham result, the quiz score card and My badges: one tap asks for
  notification permission and adds `games` to whatever alerts the phone already has.

## Phase 37 (done): the town goal and the town league

- `/api/games/league` (`app/routers/league.py`), worked out from the anonymous game results each town
  already keeps; no names anywhere, nothing for editors to do.
- **Town goal** (works with one town): this week's finishes (Padham plus quiz) against last week's, as
  a progress bar: "Beat last week: 87 of 120 plays", then "🎉 We beat last week!". Shown once either week
  has 5 finishes.
- **Town league** (from two published towns with a game on): "Most played" and "Sharpest" (median Padham
  solving time) boards. A town needs 5 finishes in the week to be ranked, so one person can't put a town on
  top. Your town is highlighted, last week's winners are named, and a WhatsApp button reads "Help
  Pattikonda climb the town league!".
- Shown under the Padham result, on the quiz score card and on My badges, and refreshed right after a finish.
- **Monday look back**: on Mondays the 6:30 pm game reminder starts with last week's numbers, e.g. "Last week
  120 plays, up from 95 🎉 · 🏅 2nd of 3 towns." Only real counts, only once last week had 5 finishes, and
  the league place only when two or more towns were ranked.

## Phase 38 (done): town starter from OpenStreetMap

- Listings tab → "🗺️ Town starter from OpenStreetMap": named hospitals, clinics, pharmacies, banks and ATMs,
  schools, colleges, police, post offices, petrol bunks, cinemas, restaurants, lodges, government offices,
  markets, places of worship, forts and shops within 3 km of a town's centre (6 km for a city; editors can
  change it), from the public Overpass API (`app/osm_import.py`, `POST /api/admin/import/osm`).
- "Check" shows counts by category and a sample; "Add as drafts" saves them as **drafts**. Nothing is public
  until an editor checks it (calls the number, looks at the location) and publishes it.
- Telugu/Kannada names come from OSM's `name:te` / `name:kn` where mappers added them; phone numbers only
  when they look like a number. Places already listed (same OSM id, or the same name within 150 m) are
  skipped, so it can be run again as OSM improves.
- Licence: OSM data is © OpenStreetMap contributors, ODbL. Each listing keeps its OSM link as its source,
  and its page shows "Map data © OpenStreetMap contributors" with that link.
- `OVERPASS_URL` setting: a mirror can be used if the public server is busy. It could not be reached from
  the build environment, so the first real run will be on the live server; the logic is tested with
  recorded OSM-shaped data.

## Phase 39 (done): residents keep listings fresh

- Listings not checked for 90 days ask "Is this still right? ✅ Yes, still right / ✏️ Something changed".
  "Something changed" opens the existing correction form (editors' inbox).
- When 3 different phones, from at least 2 different connections, confirm a listing within 60 days after
  its last check, its last-checked date becomes today (`app/routers/confirm.py`, table `place_confirms`,
  migration 0050). The page then says "✅ Confirmed by residents" under the date, until an editor checks it.
- Only keyed hashes of the phone's random id and of the connection are kept. Rate-limited.
- This takes listings off the editors' re-check list without more editor hours (roadmap item 2).

## Phase 40 (done): town health for the owner

- Mana Ooru towns tab: each town shows its last 7 days: visitors, the share who came back, phones with
  alerts, drafts waiting to be checked, listings not checked for a year, and the top searches that found
  nothing. Drafts and stale listings link straight to that town's editor tab.
- Today's list for editors gains two items: draft listings to check (e.g. from the town starter) and the
  number of searches that found nothing this week (the Stats tab lists them).
- From numbers already counted (visits, searches, listings); nothing new is stored about visitors.

## Phase 41 (done): residents confirm bus times and local numbers

- Bus route page: when the timetable hasn't been checked for 30 days, "Are these bus times still right?
  ✅ Yes / ✏️ A time changed" (the second jumps to the existing "Know a bus time?" form).
- Emergency page: local and state helplines not checked for 90 days ask "Called this number recently?".
  National numbers (100, 108, 1098…) are never asked about.
- Same rule as listings: three different phones from at least two connections since the last check renew
  the date (`record_confirms` table, migration 0051), and the page shows "✅ Confirmed by residents" until
  an editor checks it again. Only keyed hashes of the phone's random id and the connection are kept.
- One shared prompt component (`components/stillRight.tsx`) now serves listings, buses and numbers.

## Phase 42 (done): today's price card, shared from the site

- The daily price card now carries the town's name, the change since the last price under each crop
  (+₹3 / −₹2), and puts the crops this phone pinned in "For you" first. Telugu, Kannada and English.
- "💬 Send as text" opens WhatsApp with the prices written out (works on any phone, no picture needed).
- On the home page, right under the price strip, as well as on the market prices page. Fully automatic:
  editors do nothing.
- Shares are counted per card per day per town (no visitor details) and shown in town health as
  "cards shared". The daily-count key of `promo_stats` now includes the town (migration 0052).

## Phase 43 (done): every share counted, WhatsApp channel on the home page

- Every share button now counts (per card, per day, per town; nothing about the person): Padham and
  quiz results, "My badges", the town league, the morning card, wishes, bus routes, holidays and the
  price card. Town health shows "cards shared" and taps on the WhatsApp channel.
- Home page: "📢 <town> on WhatsApp" with a Follow button, under "For you". Hidden until an admin sets
  the channel link (WhatsApp tab), and for good on a phone once it was tapped or closed.
- The launch checklist for a town gains "The town's WhatsApp channel link".
- The morning card's file name uses the town (was always "pattikonda").

## Phase 44 (done): income per town, with the local editor's share

- Each town can give its local editors a share (0–60%, set by an admin under Income) of what they sell:
  shop plans, featured listings, offers, sponsor days, highlights, listing fees. Default 0%.
- The rate is fixed on each payment when it is recorded (`payments.share_pct`), so changing it later
  never rewrites past deals. Only an editor who works for that town earns; admins' sales don't.
- Income → "Local editor's share": the month's town income and, per editor, sold / share / paid / still
  due. An editor sees only their own line. Admins record payouts with the UPI reference
  (`editor_payouts`, migration 0053); a payout can't exceed what is due.
- Listing fees confirmed on a shop listing now also go into the income ledger (they were only in the
  listing's terms before), once per payment reference.
- Town health shows the town's income this month.

## Phase 45 (done): temple circuits for every town

- The Temples tab has a "Temple circuits" section: trips where at least half the stops are temples, with
  days, stops and the order to visit them. English, Telugu and Kannada.
- `app/temple_circuits.py` holds ten circuits (Mantralayam, Kasapuram, Adoni–Urukunda–Mantralayam,
  Nandyal, Srisailam, Mantralayam–Alampur, Lepakshi, Tadipatri, Nandi Hills–Ghati Subramanya,
  Srirangapatna–Melukote) and the seven extra temples they need, checked against public references
  (Wikipedia) and marked "not yet checked locally".
- Each town automatically gets the circuits whose farthest temple is within 220 km (straight line), with
  stops ordered nearest-first from that town and 2 days when the round trip is long. Kannada towns get
  Kannada names. Existing trips (Pattikonda's hand-written ones) are never overwritten; seeding twice adds
  nothing. A town added from the admin screen gets its circuits straight away.
- The town readiness count "Checked shops and services" no longer counts places to visit.

## Phase 46 (done): trip planner — buses and weather for each stop

- **Bus to each stop.** Under each stop of a trip, the town's published bus routes that get you there: a route
  to the stop's own town (named in the stop), or one that ends within 25 km of it (e.g. Pattikonda → Guntakal
  for Kasapuram, "then about 5 km to get there"). Matched automatically from where each route ends (a town on
  the site, or a nearby town with a location); draft routes are never suggested. Up to two per stop.
- **Weather on the way.** `GET /api/trips/{slug}/weather`: MET Norway's forecast at each stop for the next
  3 days, with the same heat and heavy-rain warnings as the town's own weather. Cached 30 minutes per spot
  (about 1 km), shared by all towns; if MET can't be reached the section is simply not shown.
- **Search pages.** Each trip's page for search engines lists its stops in order with links, and carries
  schema.org `TouristTrip` data (stops with their locations).
- **Shares.** "Share this trip on WhatsApp" is counted in town health as the `trip` card.

## Phase 47 (done): towns that fill themselves in (no editor needed)

- **Places from the map, checked by residents.** With `TOWN_AUTOFILL=true` (on in `render.yaml`), each town's
  named places from OpenStreetMap are added once a week as drafts (`app/autofill.py`). Places already
  listed, published, hidden or turned down are never added again.
- **Help check** (`/help-check`, and a card on Home while places are waiting): residents answer "Is it really
  there, and still open?" Three different phones from at least two connections saying yes publish the place,
  marked "confirmed by residents". Three saying no hide it for good. Only drafts that came from
  OpenStreetMap are offered; editors' own drafts and paid listings never are. (`place_checks`, migration 0054)
- **Bus times from residents.** On Buses, "Know a bus time? Add it": pick where the bus goes (a place the site
  knows) and the time. When three different phones (two connections) report the same place and time (to
  5 minutes) within 30 days, the departure is added with the note "Reported by residents". A route to a new
  place is created too, with the boarding point "Not reported yet". (`bus_time_tips`, migration 0054)
- Only keyed hashes of the phone's random id and of the connection are stored, as for "Still right?".
- Editors are still needed for money (payments, the editor share) and for things where a fake post could
  hurt someone (societies, missing-person alerts), and to correct anything residents flag.

## Phase 48 (done): residents fix phone numbers; photos from Wikimedia Commons

- **"Number wrong?"** on a shop's page: a resident gives the right number (mobile, or a landline with its STD
  code), or says "it doesn't work". Three different phones (two connections) giving the same answer within
  60 days change the listing (or remove a dead number); the old number is kept (`phone_tips`, migration 0055).
  Only shops and ordinary services (caterers, photographers, tent houses, petrol bunks…). Hospitals, police,
  banks, gas agencies, government offices and listings an owner manages stay with editors and owners.
- **Photos from Wikimedia Commons** (`app/commons_photos.py`, weekly with `TOWN_AUTOFILL`): temples, forts and
  landmarks without a photo get one when a Commons photo was taken within 300 m, its file name contains a
  distinctive word of the place's name (not "temple", "sri"…), and its licence is CC0, public domain, CC BY or
  CC BY-SA. The author and licence are the credit; the Commons page is the source. Each place is looked up at
  most once every 90 days. Not yet tried live from the build environment (Commons rate-limits it); it runs
  from the server.
- **Changed without an editor** (top of the Re-check tab): every phone change, map place published or hidden,
  bus time added and Commons photo from the last 30 days, with a link to correct it.

## Phase 49 (done): journey planner and smaller photos, both in Rust

- **Plan a journey** (`/journey`, `wasm/journey`): "Pattikonda → Srisailam leaving after 4:30" gives the
  earliest arrivals, with where to change. The network (`GET /api/journeys/network`, cached 10 minutes) is
  every published town's published bus routes and trains, plus the town being viewed. A bus leg uses the
  route's travel time, or an estimate from the straight-line distance (× 1.3 at 35 km/h, shown as "about" and
  "estimated"); routes with neither are left out. A train leg is the same train number in two towns' station
  timetables, under 16 hours apart. Rust does the planning on the phone (a round-based connection scan, up to
  4 legs, 10 minutes to change buses and 15 for a train), so it is instant and works with no signal once
  loaded. Place names are found in English, Telugu or Kannada with the shared `fuzzy` matching. When nothing
  connects, the page asks for a bus time (Phase 47: three residents agreeing add it).
- **Photos made smaller before upload** (`wasm/photo`, `components/photoShrink.ts`): the browser decodes the
  picture (including the camera's rotation), Rust resizes it with an area average and writes a fresh baseline
  JPEG, lowering the quality and then the size until it fits: 1600 px and 300 KB for wishes, news and missing
  reports; 2800 px and 1.2 MB for old photos and contest entries. Nothing else from the file is kept, so no
  camera details or location go up. If the phone can't decode it, the original is sent as before. In the
  browser check, an 8.7 MB camera photo went up as 1.2 MB in about 1.5 seconds.
- `/journey` and `/help-check` are now known pages (title and description, status 200, reserved names).

## Phase 50 (done): residents add missing shops

- **Add a shop or service** (`/add-place`, `POST /api/places/add`): a search that finds nothing offers "Add this
  shop or service" with the search words filled in. A resident gives the name, what it is (shops, caterers,
  tent houses, photographers, purohits, band/DJ, beauty and mehendi, petrol bunks), a landmark, the shop's
  phone (optional) and, if they are there, its location (dropped if it is far from the town).
- It becomes a draft marked "Added by a resident" on the Help check page, with the adder's own "yes". The
  same agreement as map places publishes it: three phones from at least two connections. Three saying it
  isn't there hide it. Adding a name that is already waiting counts as a "yes"; a name already on the site
  links to it. Its phone number is shown only once it is published.
- Hospitals, police, banks, government and agriculture offices, schools and paid listings are never added
  this way. Ten additions a day per connection; a hidden trap field stops form-filling bots.
- The editors' "Changed without an editor" list includes these places.

## Phase 51 (done): become your town's editor

- `/volunteer` (footer: "Become your town's editor"): name, mobile, optional email, languages, hours a week
  and a few words. A town without an editor says "be the first". Nothing is shown publicly; one open offer
  per number per town (a second one updates it); three a day per connection.
- Admins see offers from every town at the bottom of the Mana Ooru towns tab: call, mark "Called", then
  "Accept and add as editor" opens that town's Users tab. Closed offers are deleted after 90 days, open ones
  after 180 (`volunteer_applications`, migration 0056).
- Fixed: the form agreement checkbox (`.consent`) shared its name with the cookie banner, so on the old
  photos form it was pinned to the bottom of the screen. The banner is now `.consent-bar`.

## Phase 52 (done): a compact, modern footer

- The footer was a long list of links (1,632 px tall on a phone). It now has a bento-style layout:
  - **Brand card** with the town's name, a "↑ Top" button and **Today**: the current temperature, the latest
    tomato price (with its date when it isn't today's) and today's Rahu kalam. Each one links to its page. They
    come from data the site already has (weather, market prices, timings); a missing or stale reading is left out.
  - **8 quick tiles.** They are the town's most-visited pages in the last 30 days, from `/api/site/popular-pages`.
    Until a town has 100 views, a default set is shown: market prices, buses, journey, weather, doctors,
    Ask the town and Add a missing shop. Emergency is always the last tile, in red.
  - **4 groups** (Everyday, Community, Explore, Help & info). On phones they fold, with a link count. On
    desktop they are tabs, with one group's links shown below as chips. All 53 links stay in the page (folded ones
    are inert), so search engines still see them.
  - **A one-line base**: ©, "Made for {town}", Contact, Privacy and Terms.
- On desktop the brand card sits on the left and the tiles in a 4×2 grid on the right.
- Height: desktop 809 → 527 px. Phone 1,632 → 806 px with all groups folded, including the Today card.
  Respects reduced motion, and the footer is still hidden in print.

## Phase 53 (done): works without signal

- A few seconds after the site opens, when the phone is idle, it saves what people need most when the
  signal drops. That's emergency numbers, hospitals and police, bus times, doctors, the tomato price and the weather, plus
  the code and pages for Emergency, Buses, Doctors, Prices and Weather (`components/offlineReady.ts`). These
  pages then open with no signal even if they were never visited.
- It runs at most every 6 hours per town, and never on Data Saver, offline, or without the service worker.
- With no signal, the banner says when the data was saved ("Saved 6 Dec, 10:57 am") and links to the saved pages.
- Each town's data is kept separately (the API sends `Vary: X-Location`), so one town never shows another's
  numbers. A page with no saved copy now falls back to that town's own home page, not the default town's
  (service worker v5).
- Nothing new is stored on the server.

## Phase 54 (done): faster, steadier pages on a slow phone

Measured in the browser on a phone-sized screen with "Slow 4G" (150 ms, 1.6 Mbps) and a 4× slower CPU
(scratchpad script with Playwright; Lighthouse itself could not be installed in the build environment).

| Page | Layout shift before → after | Fonts |
|---|---|---|
| Home | 0.004 → 0.000 | 249 → 218 KB |
| Buses | 1.045 → 0.008 | 249 → 218 KB |
| Emergency | 0.706 → 0.008 | 249 → 218 KB |
| Market prices | 0.623 → 0.023 | 268 → 236 KB |
| Doctors | 0.570 → 0.008 | 249 → 218 KB |

(Under 0.1 counts as good.) What changed:
- The main area is at least one screen tall, so the footer no longer jumps down when a page arrives.
- Buses, Emergency and Prices show their lower sections (forms, notes, pharmacies, this week's table) only
  once the main data has loaded, so nothing is pushed down as it arrives.
- Noto Sans Telugu is loaded for Telugu letters only (`src/fonts.css`); English uses DM Sans as before.
- The home page asks for its top photo in the page's HTML (`<link rel="preload">`, default town), so it is
  downloading before the app has started. The photo still shows at about 3.1 s on this profile (was 3.3 s),
  because it appears once the app has drawn the page; drawing the top of the page on the server would be the next step.

## Phase 55 (done): what's used, and a home page that tidies itself

- `app/usage.py` works out, from the page-view counts only, which sections carry each town's visits and
  which are **quiet**: known sections under 0.5% of the town's views in the last 60 days. A town needs
  500 views in that time before anything is called quiet. Emergency, About, Alerts, Contact, Privacy and Terms are never quiet.
- **Home page:** the "Everything in one place" grid shows the town's most-visited sections first (once it
  has 100 views in 30 days) and its quiet sections last, behind "All sections". Nothing is removed. The
  footer keeps its fixed order, and every page stays in the sitemap.
- **Editors' Stats tab:** "What's used (last 60 days)": how many sections carry 80% of visits, the
  10 most used with their share, and the quiet list ("is it empty, out of date, or not needed here?").
  `GET /api/admin/usage`; `/api/site/popular-pages` now also returns the quiet list.

## Phase 56 (done): today's WhatsApp channel post, ready-written

- WhatsApp has no way for a website to post to a channel by itself, so the site does everything but the
  last tap. Every morning it writes the post (`morning.channel_post`) from the same facts as the 7 am alert:
  tomato price, weather, holiday, Rahu kalam and notices, one per line, in the town's language and English,
  with a link to the morning card. Facts that are missing are left out.
- Editors' Alerts tab → "Today's WhatsApp channel post": Share on WhatsApp (choose the channel), Copy, and
  "Posted". The Today list's WhatsApp item is ticked once it's posted (per town, per day).
- `GET /api/admin/channel-post`, `POST /api/admin/channel-post/posted`.

## Phase 57 (done): gold and silver rate, from the town's own jewellers

Online "gold rate today" figures are city averages; what people pay is what the shops on their own
street ask. So the rates here come from the town's jewellers, not from a feed.

- **Who enters it:** any shop in the *Jewellers* category (new; also filled from OpenStreetMap
  `shop=jewelry` by the automatic place import). On its private owner link the shop sees a small form:
  22 carat and 24 carat per gram, silver per kg, prefilled with yesterday's numbers, so on most days
  it's one tap. No editor checks it; the shop's name is shown with the rate, which is what keeps it honest.
- **Typo guards:** rates must be in a sensible range; 24K must be above 22K and at most 15% more; a
  change of over 10% from the shop's last rate asks "tap Save again" before it goes on the site.
  Saving again the same day replaces that day's rate.
- **The page (`/gold`):** today's range across shops for each metal, a 30-day line of the median with
  the change in %, and a table of each shop with the time it gave its rate. Rates older than 3 days are
  not shown. If no shop gave a rate today, the page says which day the rates are from.
- **Hidden until used:** like other optional pages, `/gold` stays out of the menus, footer and home page
  until a jeweller in that town has given a rate in the last 3 days.
- API: `GET /api/gold-rates` (public, cached 10 minutes), `GET/POST /api/owner/metal-rates` (owner link).
  Table `metal_rates` (migration 0057), one row per shop per day.

## Phase 58 (done): a gentle "you seem to be in Gooty" instead of switching towns by itself

The site never moves anyone to another town on its own: people away from home (at a hospital in
Kurnool, at a relative's in Gooty) usually still want their own town.

- **Suggestion strip:** only on phones that have *already* allowed this site to use their location
  (no permission pop-up is ever shown for it), and only when the phone is clearly closer to another
  listed town than to the one on screen (within 40 km of it, more than 12 km from this one, and at least
  10 km closer). It offers "Switch to Gooty" or "Stay on Pattikonda"; "Stay" hides it for 30 days for
  that town. The location is compared on the phone and never sent or stored.
- **First visit:** the home page shows "📍 Not in Pattikonda? Find my town" under the town line (only on
  the first day, and only when there are at least two towns). Tapping it opens the town picker (and the
  phone menu it sits in) and asks for location only then.

## Phase 59 (done): Property: houses, plots, land and shops to buy, sell or rent

One page for everything property, replacing the old "rent" option on the community board.

- **Pages:** `/property` (Buy / Rent tabs, kind chips, area, sort by newest or price), `/plots` (plots
  only), `/rentals` (to rent only), `/property/{id}` (photos, price in lakh/crore, size, ₹ per sq yd for
  sales, facing, approval "as given by the seller", call and WhatsApp, a safety note about token
  advances and documents, share and report).
- **Posting is free and live at once** (`/property/post`): up to 5 photos (shrunk on the phone),
  automatic checks instead of an editor: a 10-digit mobile number, a sensible price for that kind,
  plots and land must give a size, no links, no repeats, and 2 free live listings per mobile number.
  Listings show for 30 days. The poster gets a private link (`/property/manage#REF.KEY`) with views,
  calls, renew, "sold / rented" (kept on the site 7 more days, marked) and remove.
- **Reports:** three reports from different people hide a listing; it waits in Editor → Property.
- **Money:**
  - *Highlight:* ₹49 for a rental, ₹99 for a sale, for 7 days: shown first with a star, paid by UPI
    and confirmed in Editor → Growth like other highlights.
  - *Dealer plan* (brokers and layout builders): ₹699 a month for up to 15 listings at once with the
    firm's name, through one private link (`/property/dealer#key`). Started or extended in
    Editor → Property; the payment is recorded with the others.
  - *Layout banners:* a new ad placement "Property (new layouts)" at the top of the property pages,
    sold through the Ads tab.
  Prices can be changed in Editor → Income.
- **Home page:** "🏠 Property in Pattikonda" with counts (plots, houses for sale, land, to rent) and a
  row of the newest listings, highlighted first. Before anything is listed it shows one "Selling a plot
  or a house?" invitation instead.
- **Moved across:** migration 0058 copies live rentals from the community board into `properties`
  (same reference and manage link) and archives them on the board; the board now points to Property.
- API: `GET /api/property`, `/api/property/summary`, `/api/property/{id}`, `POST /api/property`
  (multipart), `POST /api/property/manage`, `/api/property/dealer/*`, `/api/admin/property*`,
  `/api/admin/property-dealers*`. Tables `properties` and `property_dealers`.

## Phase 60 (done): Instagram, step 1: Story pictures and a link-in-bio page (no Meta approval needed)

- **"📸 Instagram Story" button** on the gold page, the market prices page, each property listing and each
  event. It draws a 1080 × 1920 picture on the phone in the site's green, with the town's emblem, the
  figures (rates, prices, price and size, date and place) and the page's address at the bottom. The
  phone's share sheet sends it to Instagram (Story, post or Direct); the page's link is copied at the
  same time so it can be added with Instagram's link sticker. Phones that can't share pictures, and
  computers, get a download instead. Works in English, Telugu and Kannada; counted as the "story" share.
- **Link-in-bio page (`/links`)** for each town: large buttons to today's card, prices, gold, property,
  "post your plot free", jobs, events, weather, buses, Ask the town, shops and advertising, plus the
  WhatsApp channel and Instagram account when set. Empty sections are left out by themselves.
- **The town's Instagram account** is entered in Editor → WhatsApp (as `@name` or its instagram.com
  link). A "Follow on Instagram" button then shows in the footer and on `/links`; taps are counted
  separately from shares (`instagram_taps` in town health). The tab shows the `/links` address to put in
  the account's bio.
- Next steps (need a Meta developer app and approval): automatic daily posts and Reels from each town's
  account, and "posted on Instagram" as part of highlights and shop boosts.

## Phase 61: See and stop all your Autopays (guide for every town)

- New how-to guide at `/guides/autopay`, in English and Telugu, shown in every town: Andhra Pradesh's certificate guides stay in Andhra Pradesh, but this one is stored with an empty state.
- Seven steps:
  1. Make a list from your bank statement (autopay, mandate, ACH, NACH, SI).
  2. Check the Autopay section in each UPI app.
  3. Use NPCI's UPI Help to see every UPI Autopay in one place (still rolling out).
  4. Find card standing instructions.
  5. Bank ECS/NACH debits: close the loan or policy first.
  6. Cancel inside the service too (Google Play subscriptions).
  7. Watch for the alert your bank must send at least 24 hours before each Autopay (RBI e-mandate framework, 2026).
- How-to guides get their own headings ("Where to look", "Keep ready") and their own check note, from `HOWTO_CHECK` in `guides_content.py`. The page title drops "How to get:".
- The site does not read anyone's mandates; it only explains where people can see their own.
- The Links page (`/links`) gets a button to the guide. Migration 0059 adds it to existing sites.

## Phase 62: Town stories, scam alert of the week, festival countdown

**1. Tell your town's story**
- Local news gets a new topic, "Town stories" (`heritage`, migration 0060). The form opens on it from `/local-news/post?c=heritage`.
- The form shows questions that help residents write it down: which festival or temple, when, what happens each day, how it started, and childhood memories.
- Town stories may run to 5000 letters; ordinary news stays at 2500.
- An editor checks each story first, as with all local news. Published ones show on the Stories page under "As told by residents", labelled as memories and local accounts, not sourced history.
- The Stories page's "Send a story" button now opens this form.

**2. Scam alert of the week**
- Lives in `app/scam_alerts.py`: 10 common tricks in English, Telugu and Kannada. Examples: "enter PIN to receive money", a strange Autopay request, KYC links, screen-sharing apps, fake customer care, "digital arrest", jobs that charge fees, power-cut SMS, prize fees, "sent by mistake".
- It turns over by itself each week, with nothing for an editor to write.
- Each alert ends with the helpline (1930, cybercrime.gov.in) and a link to more on the site.
- Shown on the home page (`GET /api/scam-alert`) and at the end of the weekly WhatsApp digest.

**3. Festival countdown**
- `GET /api/countdown` gives the next three festivals within 21 days. It draws on the town's published festival events and on the state's published festival and public holidays; a town's own event comes first on the same day.
- The home card shows "In 5 days", "Tomorrow", "Today" or, while an event is on, "Happening now" with a button asking people to share their photos.
- Before the festival, the card has an Instagram Story button that makes the countdown picture, plus a link asking people to tell how the town celebrates.
- It shows only when something is coming, and needs no editor work beyond the events and holidays already on the site.

## Long-term roadmap: what makes Mana Ooru last

The product now has the daily habit (prices, word game, quiz, morning card, reminders), useful tools (buses,
trains, numbers, last dates, Ask the town) and income (shop plans, sponsors, ads, the studio). What limits it
from here is not features but **towns, trust and time**:

1. **More towns, faster (biggest lever).** Every town multiplies everything else: the league, ad inventory,
   shop plans, the reach of the WhatsApp digest. Steps: the OSM town starter (done) → a "launch checklist
   score" per town (numbers checked, buses entered, 50 shops published) → recruit one volunteer editor per
   town through the site itself ("Become your town's editor", done in Phase 51), with the Kannada/Telugu editor screens.
2. **Residents keep the data fresh, editors only approve.** "Is this still right? ✅ / ✏️" on listings
   (done, Phase 39), bus times and local numbers (done, Phase 41); three residents confirming a fact renews its last-checked date automatically, and
   a correction becomes a one-tap review for editors. This keeps quality up without more editor hours.
3. **Measure what matters weekly** (town health, done in Phase 40). The admin's weekly view already counts visitors, returning visitors,
   searches and alerts. Next: one "town health" line per town (returning share, searches with no result,
   stale facts) so the owner sees where to act, and the no-result searches turned into an editor to-do list.
4. **Reach people where they are.** WhatsApp is the main channel: the weekly digest and the bot exist; the daily price card is
   shared from the site itself (Phase 42), every share is counted and the town's channel is on the home page (Phase 43).
5. **Steady income that scales with towns.** Shop plans and sponsors per town, sold by the local editor with
   a share of the revenue, so each new town pays its own editor (done, Phase 44).

## Phase 4 (next): the Adoni pilot

This is local work, not code; the readiness list in the admin tab tracks it. Done so far: PIN and STD codes, and 28 bank branches.

1. Find one or two Adoni editors, open `/adoni/admin`, and add them from the Users tab. They will then belong to Adoni.
2. Add emergency numbers and checked shops and services. Add PIN and STD codes, each with a source (India Post / RBI lists).
3. Photograph the Adoni bus station timetable and enter the routes.
4. Prices: the Adoni market is already in the automatic mandi import, once `DATA_GOV_API_KEY` is set.
5. Publish from the Mana Ooru towns tab, then share `/adoni/` in local WhatsApp groups.

## Known limits
- One UPI ID, AdSense account and WhatsApp number serve all towns.
- The editor screens are in English, Telugu and Kannada; in Kannada, the longer help text is still in English.
- Pattikonda-specific copy stays as written: the About page history, the poster subtitles, and the search box example.

## Still to build

Size is how much work one feature is in a single working session.
- **Small:** a few hours, one PR.
- **Medium:** about a day, one PR.
- **Large:** several PRs, or it needs outside data first.

### Can be built now (no outside data needed)
| # | Feature | Size | Notes |
|---|---------|------|-------|
| 1 | ~~Shop delivery areas~~ (done, Phase 12) | Small | A shop lists the city areas it delivers to; the area filter also shows shops that deliver there. |
| 2 | ~~"Seeing patients now" filter for doctors~~ (done, Phase 12) | Small | Shops already have "Open now"; this does the same for doctors from their OPD hours. A doctor with no hours is shown as unknown, never as available. |
| 3 | ~~Paid highlight for rentals~~ (done, Phase 12) | Small | Owners pay to pin a listing for 7 days, like the board highlight; payment recorded through Income. |
| 4 | ~~Events by area~~ (done, Phase 13) | Small | The events calendar gets the area bar, as notices did. |
| 5 | ~~Lost and found matching~~ (done, Phase 13) | Small | When a "found" post matches a "lost" post by type and area, editors get a suggestion to connect them. |
| 6 | ~~Advertiser report page~~ (done, Phase 13) | Small | A private link per advertiser with views and clicks per town and month, to help renewals. |
| 7 | ~~"Last confirmed" badges~~ (done, Phase 15) | Medium | Numbers, doctors and shops show when they were last phoned; overdue ones go into the Re-check list. |
| 8 | ~~Report-a-problem follow-up~~ (done, Phase 15) | Medium | The person who reported a wrong detail can see when it was fixed. |
| 9 | ~~Weekly WhatsApp digest~~ (done, Phase 16) | Medium | An editor-reviewed summary of the week's notices, prices and events, ready to forward. |
| 10 | ~~Apartment and society notices~~ (done, Phase 18) | Medium | A residents' association posts notices for its own building or area; an editor approves the association first. |
| 11 | ~~Shop subscription plans~~ (already built in Milestone 9: the Plus and Premium plans) | Medium | Monthly plan per town: featured spot, offers and an enquiry inbox; payments recorded by hand, as now. |
| 12 | ~~Clinic token display~~ (done, Phase 16) | Medium | A clinic updates today's token number from a phone; patients see it live. |
| 13 | Kannada for the remaining editor help text | Medium | Code is ready; the text needs translation and a native speaker's review. |

### For more visitors (pages people search for every day)
Each needs a source we can name, or an editor to keep it up to date. Nothing is guessed.

| # | Feature | Source |
|---|---------|--------|
| 21 | ~~Rahu kalam on the home page and the morning card~~ (done, Phase 14) | Already calculated (Phase 13). |
| 22 | ~~Festival and holiday list for the year~~ (done, Phase 14; editors add the lists) | Government holiday lists (AP, Karnataka, RBI bank holidays), entered by editors. |
| 23 | Telugu / Kannada calendar day (tithi, nakshatra) | Needs an accurate astronomical calculation, checked against a printed panchangam before it is shown. |
| 24 | Petrol and diesel price today | Oil company price lists. Only if a source that allows reuse is found. |
| 25 | ~~Exam results and hall tickets alerts~~ (already built: exam notices go to phones that chose "Exams") | Official board sites. |
| 26 | ~~Train timings at the nearest station~~ (done, Phase 18; editors enter the timetable) | Indian Railways timetable, entered by editors for the few trains that stop. |
| 27 | ~~Tirumala darshan guide, booking dates and TTD news~~ (done, Phase 19; editors enter the dates) | TTD press notes on news.tirumala.org; headlines from TTD and Google News. |

### Needs outside data or people first
| # | Feature | What it needs |
|---|---------|---------------|
| 14 | Namma Metro guide | A station and line list checked against BMRCL's own site. |
| 15 | ~~School admissions and exam dates~~ (done as Last dates, Phase 22; editors enter the dates) | Dates from the boards and schools each year, entered by editors. |
| 16 | WhatsApp bot in Kannada | Kannada replies reviewed by a native speaker. |
| 17 | Air quality switched on | An admin compares one reading with airquality.cpcb.gov.in, then turns it on. |
| 18 | Bengaluru helplines published | An editor calls each of the five draft numbers. |
| 19 | Adoni launch | A local editor, emergency numbers, about 10 shops and bus timings (see Phase 4). |
| 20 | Photos for Adoni, Kurnool and Anantapur | Wikimedia Commons photos, or local photographers' photos with permission. |

### Suggested order
1. ~~1 + 2 + 3~~ (done, Phase 12).
2. ~~4 + 5 + 6~~ (done, Phase 13).
3. ~~7 + 8~~ (done, Phase 15).
4. ~~9 + 12~~ (done, Phase 16).
5. ~~10 + 26~~ (done, Phase 18; 11 was already built in Milestone 9).
6. ~~27~~ (done, Phase 19), with TTD fees checked daily against TTD's pages (Phase 20).
7. ~~23~~ (done, Phase 21; an admin switches it on after comparing a week with a printed panchangam).
8. ~~15~~ (done, Phase 22: Last dates to apply, with reminders).
9. **Next PR:** 14 (Namma Metro guide) once its station list is checked, or 24 (petrol price) if a reusable source is found.
10. **Later:** the rest of the medium features, and the data-dependent ones as the data arrives.
