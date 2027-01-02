# Mana Ooru progress

## Pages for the villages around a town · 2 January 2027 · in review (#471)
- `/towns/<village>` said little more than the village's name. It now shows the road distance, the mandal, hospitals, schools, temples, bus stops, petrol bunks and shops with their distance from the village centre, directions, a share button, a way to add a shop to that village, and the other villages. Notices, events, news and listings of a village show when there are any. Adoni's page leads to its own site. The areas of cities keep their page.
- Pattikonda's home page has "Villages near Pattikonda": published villages within 30 km by road, closest first. "Nearby towns" shows all of them as cards.
- Hosur, Kodumur and Dhone are added as drafts, at the owner's request: an admin publishes them (Admin → Towns). Nandyal, Tadipatri and Yemmiganur, also asked for, are big enough for their own sites and are not in this change.
- The places are in `data/places/villages/pattikonda.json`, made by `scripts/village_places.py` from OpenStreetMap and Overture (release 2026-12-16.0). What was left out, and why, is in the file: some wait for the owner's word. Distances are used only where two route planners agree within 5%. Not visited; no phone numbers or hours. Place names are in English until the owner has approved Telugu ones.
- Code: `backend/app/villages.py` (an editor's own words and distance win over the file), `frontend/src/pages/village/VillagePage.tsx`, `components/villages.tsx`. Another town gets all this from a file of its own.
- Search engines get the distance, the list and links to the other villages in the page's text, in both languages. No address or page title changed. No migration.
- Admin → Towns: on a phone the status and the buttons were off the screen; each town is a block now (`admin-table stacks`, for any short table).
- Tests: `test_villages.py`, `villages.spec.ts`.

## The sample shop page in Telugu · 2 January 2027 · live (#470)
- `/shops/demo/?lang=te`, which shop owners open from the offer, had its description, goods and address in English, and so had its link preview. Both are in Telugu now, with the wording the owner approved (`app/sample_shop.py`). English and Kannada readers see the English page as before.
- If an editor changes the sample's text, the changed text shows instead. No migration.

## Somebody wrote: a phone alert and one Inbox for every town · 2 January 2027 · live (#469)
- Nothing told the owner that a message had come, and each town had its own Inbox. An admin of all towns now sees every town's messages in one list (Admin → Inbox), answers each in its own town, and sees what else waits: feedback with a note, "this is my shop", shops sent by owners, plans asked for, delete requests and offers to be an editor.
- "Tell this phone when someone writes": within about 15 minutes, 7 am to 9 pm; night messages are told in the morning. Several messages make one alert. It names the town only, never the sender or the text. If no phone could be reached, it tries again. A first alert comes at once, to show that it works.
- Code: `app/message_alerts.py` (one list of every way people write to us), `app/staff_phones.py` and `admin/PhoneSwitch.tsx` (shared with the contest's photo reminder), `admin/Inbox.tsx` (cards instead of a table that was cut off on phones). No migration, no new scheduled job.
- Tests: `test_message_alerts.py`, `all-towns-inbox.spec.ts`.

## The sample shop opens from every town · 2 January 2027 · live (#468)
- "See how a shop page looks" (Shops) and "See the demo shop" (List your shop) opened "page not found" in every town but Pattikonda, where the sample is kept. Both now open Pattikonda's sample (`components/SampleShopLink.tsx`), in Telugu or English.
- Test: `shops-page.spec.ts` opens it from three other towns. No migration.
- #465, #466 and #467 (M45 to M47, M51 to M57) are live since 1 January; migration 0126 ran and a repeated price or place request gets an empty 304 answer. The owner keeps the site running until the end of January without new features; M48 to M50 wait.

## Area names in Kannada and Telugu beside each place · 31 December 2026 · live (#464)
- Google's report of 28 December has 1,015 pages under "Duplicate, Google chose different canonical than user". Of the 1,000 it lists, 988 are Kannada versions of Bengaluru area pages. Five of them compared with their English pages: 61 to 73% of the words were the same, much of it area names and menu words.
- The area beside each place is now in the town's own language on its Kannada and Telugu pages, in the text for search engines and on the screen (`area_places.local_name`, `areaOf` in `cityNearby.ts`; every city uses both). The names are the ones an editor checked or the map gives. Where there is none, the English name stays; shop names stay as they are.
- The plain menu for search engines is wholly in Kannada (`NAV_KN`). On the same five pages 51 to 63% of the words are now the same. Whether Google then keeps the pages apart is its decision: compare the report in late January.
- No page removed; no address or page title changed.
- Three cycle shops (Chodeshwari, Sri Nandan and TP Cycle Mart) are no longer among Bengaluru's grocery shops (`left-out.json`, agreed by the owner, judged by their names).
- Tests: `test_area_list.py`, `area-list.spec.ts`. No migration.

## The site tells Bing about its pages · 31 December 2026 · live (#463)
- Bing had read 31 pages of Pattikonda, one of Bengaluru and none of most other towns. `backend/app/tell_bing.py` sends it the addresses of new and changed pages once an hour (IndexNow), at most 100 at a time: changed pages first, then a few of every town. All 28,730 addresses take about two weeks.
- The list is the sitemaps' own (`pages.listed`), so only public pages of published towns are named, and nothing about people is sent. Only the live site does it (production, https, not an onrender.com address). No setting or key to enter: the key is made from `SECRET_KEY`, and Bing checks it at `/indexnow-<key>.txt`.
- What was told is kept in `told_bing` (migration 0125; undo: `alembic downgrade 0124`). A list Bing refuses is sent again an hour later, and Admin → Stats → Found on Google says so.
- Google doesn't take part in IndexNow. Nothing changes for it.
- Tests: `test_tell_bing.py`, `found.spec.ts`.

## Quicker checks on GitHub · 31 December 2026 · merged (#461), about 5½ minutes
- A pull request waited 14 to 17 minutes. Most of it was the server tests filling the whole database again before each of about 1,380 tests (some two seconds each). They now fill it once and put a kept copy back (`tests/conftest.py`), about 0.2 seconds. Same rows, same ids, every test still runs.
- Server tests are shared among the four machines by time instead of number (`SLOW` in `tests/split.py`), and the browser tests run on eight machines instead of four.
- Tests: `test_fresh_start.py`, `test_split.py`.

## Bengaluru in Telugu letters on Telugu pages · 31 December 2026 · live (#460, #462)
- The "You seem to be near Bengaluru" line and the "Change town" panel wrote the city in Kannada letters on Telugu pages. `townName` (`frontend/src/townName.ts`) gives a town's name in the page's language; use it wherever a page names another town. No layout change, no migration.
- The district under a town's name follows the same rule (`townDistrict`): "బెంగళూరు నగర జిల్లా" on Telugu pages.
- Test: `town-line.spec.ts`.

## Anantapur's logo is its clock tower · 31 December 2026 · live (#459)
- The groundnut was hard to read at small sizes. The new `clocktower` drawing in `logos.py` follows the tower in the photo on the town's page. Page header, app icons and link previews use it; the groundnut stays available in Admin.
- Only the logo changes. The page layout stays as it is (owner's decision, 31 December). No migration.

## Wrong places in the lists (M3) · 31 December 2026 · in review
- `scripts/odd_places.py` lists, for every town, places filed as the wrong kind (a flooring company among the restaurants) and branches pinned far from the area in their name. It only suggests.
- The owner agreed to hide the clearly wrong ones: 90 companies and offices (Bengaluru 45, Hyderabad 26, Gurugram 12, Vijayawada 4, Visakhapatnam 2, Kurnool 1), each with its reason in `data/places/city/left-out.json`, which the monthly refresh respects. Judged by name, not visited. One of the 91 shown is a gym by its name and stays. 314 more are to be checked by a person.
- The monthly refresh's pull request now lists the new places that look wrong.
- Hyderabad's 229 live area pages are now in `near-pages.json`, so new map data can't take one away. Compared with the live sitemap: no live area page or list is lost.

## Prices ticker back on the towns' home pages · 30 December 2026 · in review
- The shared town home page (#435) had moved the market's prices to the last cards of the "today" row, where few would swipe to. They now move in their own strip under the cards, each a link to Market prices, and are no longer cards.
- Same data and choice of market as before (`/api/ticker`, prices of the last days); a town served by another market still names it. No recent price: no strip. One or two prices, or a reader who asked for less motion: they stand still, one below the other.
- `TownTicker.tsx` holds both strips; the big cities keep theirs. No migration. Test: `town-home.spec.ts`.

## Lower cards for today on phones · 30 December 2026 · live (#453)
- The row under the search on a town's home page was up to 162 px high in Telugu: one long card stretched them all. On phones the icon now stands beside the label, and the whole row is about 108 px high. Laptops keep their size.
- Rahu kalam says the part of the day once ("మధ్యాహ్నం 12:21 – 1:46", `formatTimeRange`). The last-date card has the days left on top and "Last date to apply · +2" below. No migration.
- Tests: `town-home.spec.ts`.

## Every town opens with its own photo · 30 December 2026 · live (#452)
- Anantapur and Adoni opened with a plain green top: their only photos belong to places that are still drafts, and `/api/slides` leaves those out. The home page now falls back to the town's own picture, the one its About page already shows (`useHeroSlides` in `home/parts.tsx`), and the server asks for that picture early (`page_data.first_photo`).
- Drafts stay drafts: `/api/slides` is unchanged, and in the cities' slider the picture links to About, not to the draft's page. A town added later gets the same. No migration.
- All eleven towns looked at on a phone screen, on local data. Gurugram keeps its city of lights. Tests: `test_page_data.py`, `town-home.spec.ts`.

## Market page wording and prices on every home page · 30 December 2026 · in review
- Follow-up to #449. English titles say "Groundnut price at Adoni market · 29 Dec 2026" when the newest report is older than today; "today" stays only for today's report.
- The cities' moving strip and the towns' cards use the market page's own choice of market (`market_page.shown`): a town whose market sends nothing shows the nearest one that does, named.
- One row of share buttons, the PDF beside the picture and text, dates as "29 Dec", and "Most common price" instead of "modal price".

## New Trains page · 30 December 2026 · live (#450)
- `/trains` in every town, from `backend/app/train_page.py`: the next train with a countdown, "Where do you want to go?", the trains to one place (left, next, not today; quickest, first, last), today, tomorrow or any day, and other stations nearby. English, Telugu and Kannada.
- A town without a station (Pattikonda) chooses among stations within 100 km by road, and sees when to leave home: road length at 40 km an hour plus 30 minutes. Another town's trains show only once that town is published.
- A train now keeps the main places after the station with their times, and the station it stops at (Gooty and Hyderabad have more than one). Migration 0123. Editors enter both in Admin, Trains; the pasted lines take two more parts.
- Also fixed: on a home page, a tap on "Near …" was lost when the lower half of the page had not arrived yet. It now waits for it (`NearYou.tsx`).
- No train is entered yet: the page then gives the stations, distances and the railway's own site, says that times are coming, and stays out of the menus and sitemap. Real times wait for the official January 2027 timetable.

## New market price pages · 30 December 2026 · live (#447)

One page design for every town, from one answer (`backend/app/market_page.py`, `/api/market-prices/page`).
- Top: the crop's price, its change since the last market day and a 30-day line that starts with the second market day.
- "Where is tomato better today?": markets within 100 km by road, highest first, only prices from the last three days.
- "What will my load fetch?": crates or bags times kilos at the most common price; nothing taken off, and it says so.
- Cities: "Vegetable prices today" with a basket of up to five vegetables and what is cheaper than last week.
- "Choose a market": every market with prices, nearest first. A market without the crop says what it does sell.
- A town whose own market sends nothing opens on another market in the same city, or the nearest one, and says so. Its crop
  pages stay out of Google unless that market is in the same city.
- Stored now: 44 markets (`data/markets.json`) and six more vegetables: potato, brinjal, green chilli, okra, carrot, cabbage.
  Road lengths are kept only where two route planners agree (`scripts/market_roads.py`); three were not agreed and are left out.
  Positions: Overture Maps divisions. Twelve more districts are asked for; the names of some are not confirmed yet, and one the
  government doesn't know simply returns nothing.
- The moving line on the home page says how much a price moved ("▲12%").

## Price page opens on a crop with a price · 30 December 2026 · live (#446)

- **Opening crop:** a market without a recent tomato price (Vijayawada) opened on "No prices" although paddy had one. `mandi.opening_crop` now chooses for the page and for what search engines read: tomato within 30 days, else the newest crop. Titles and addresses are unchanged.
- **Crop names:** goods that only contain a crop's name (Green Chilli, Turmeric, Cotton Seed, dals) are no longer stored as that crop.
- **Source note:** government prices no longer say "entered by our editors".
- **First real prices (30 December):** Pattikonda tomato and Vijayawada paddy. Still to do: the market or district names for Bengaluru and Hyderabad.
- Rollback: code only.

## The data.gov.in key stays out of logs · 30 December 2026 · live (#445)

- **Why:** the key travels in the web address, and a failed request put the whole address in the error: in the server log, and on the screen of an editor who taps "fetch prices". Found before the live site had used the key.
- **Now:** prices and air quality both ask through `backend/app/data_gov.py`, whose errors never carry the address (`tests/test_data_gov.py`).
- **Also:** one district failing no longer loses the others, and the log names the towns without prices and the markets that were sent.
- Rollback: code only.

## Six small repairs · 30 December 2026 · live (#444)

- **Name in Kannada:** "ನಮ್ಮ ಊರು" in the 15 files that still had the Telugu name in Kannada letters; a test keeps it so.
- **Today's high in the evening:** a refreshed forecast only holds the hours to come. The day now keeps the low and high of an earlier forecast (`weather.py`); without one the picture, the ticker, the home page and the WhatsApp answer give the temperature now.
- **Kannada pages:** Listen, Share, Sources, Change town, buses link, hours and weather notes were in English.
- **Wording:** "1 gym or yoga centre", "ATMs", "Bus Station, Vijayawada" (names from the maps are tidied when they are loaded).
- **Places that are not temples:** notes no longer send people to "the temple".
- **Distances:** Annavaram's point moved to the temple in OpenStreetMap (migration 0122); Erra Matti Dibbalu is measured to where the road ends. Ten more road distances.
- Rollback: `alembic downgrade 0121` moves the Annavaram point back; the rest is code.

## A better list page for each area and kind of place · 30 December 2026 · live (#443)

- `/near/<area>/<kind>` ("Hospitals near Indiranagar") in every city: the closest place with its route and a WhatsApp share, a small map of dots drawn on the page (no map tiles; a tap names a dot), the places nearest first, "Also near" and the same kind in nearby areas. "All N" opens the whole list with 1, 3 and 5 km.
- Hospitals are shown in groups worked out from each place's own name: hospitals, clinics and others, dentists, labs and scans, doctors, animal hospitals. Hospitals come first even when a dental clinic is closer, and 108 is on the page. Medical shops the map files under hospitals are left out, so some counts are a little lower.
- "Nearest … on our list" is used only when the place's name says what it is and nothing of that kind is closer; otherwise "close by". Distances are straight lines; no hours or phone numbers are added.
- `area_places.near_category` works it out for the page (`/api/near/{area}/{kind}`, also written into the page) and for search engines.
- For search engines: titles and addresses are unchanged. The new description ("363 hospitals and clinics within 3 km of …") is on hospitals and pharmacies only (`COUNTED_LISTS` in `seo.py`), to compare taps with the other lists in late January.
- Also: the Share button on a Kannada place page no longer breaks. No migration. Telugu and Kannada words need a native reader. Tests: `test_area_list.py`, `area-list.spec.ts`.

## A better page for each temple and place to visit · 30 December 2026 · live (#441)

- One page for temples, forts, museums and parks in every town: photo (or a drawing), timings and "Open the route" first, then "How far from your town", "Where to go next", the trips that stop there with their kilometres, and "Good to know". Gurugram keeps its own page (`LightsPlace.tsx`).
- "How far from your town" gives the measured road from each published town, the visitor's own first; each leads to its distance page or, without one, to the route. The description for search engines names the nearest three. Titles and addresses are unchanged.
- `backend/app/visit_near.py` works it out for the page and for search engines (`/api/visit/places/{slug}`). The answers travel inside the page, so it opens even when the server is too busy to answer again.
- `scripts/trip_roads.py` also measures each place to the ones closest to it: 217 roads instead of 93, the older ones unchanged. Where the planners differ or a map point is far from a road, the page says "straight line".
- Hours rule unchanged: hours only a travel website gives say "Not confirmed by the temple" and never "Open now".
- Urukunda still has no map point: no distances, and its route opens by name. No migration. Telugu and Kannada words need a native reader. Tests: `test_visit_near.py`, `place-page.spec.ts`.

## A better "Places to visit" page for every town · 30 December 2026 · live (#440)

- The best-known place comes first with its photo, then what is close by as cards, the ready-made trips with their road kilometres, and the places farther away. A search box (English, Telugu or Kannada names), quick choices by kind and "Near me", which sorts on the phone and never sends the position. Gurugram keeps its own design.
- `backend/app/visit_list.py` makes it from the town's own places (`/api/visit/page`, also written into the page). The first place is the one on the town's first slide, or a better-known one named in `BEST_KNOWN`; otherwise the nearest with a photo, without the words "Best known".
- Distances by road from each town to its places, measured by two route planners (`scripts/trip_roads.py`, `data/trip-roads.json`). Where they differ (Pattikonda and Adoni to Tadipatri, some city sights) or a map point is far from a road, the page says "straight line"; Urukunda has no map point and says "Distance not measured yet".
- A place's photo is used in every town that lists the same place (same address, within 1 km), with its credit. Places without a photo get a drawing. "Open now" only where the hours are official.
- For search engines: the description names the real places with their distance, and a plain title gets as many names as fit. Pattikonda's title is unchanged; no address changed.
- A trip that takes two days from a town is no longer called a "Day trip" there (Hyderabad to Mantralayam).
- Bus route pages without times: "Pattikonda to Gooty bus: 37 km, where to board" instead of "bus timings"; the old title comes back with the first time. No migration.
- Telugu and Kannada words need a native reader. Tests: `test_visit_list.py`, `visit-page.spec.ts`.

## Hyderabad: the last must-haves before publishing · 29 December 2026 · live (#439), published by the owner 30 December

- Hyderabad is still a draft; only the owner publishes it. Both must-haves that need a code change are done (checked phone numbers and ten checked shops are still for the owner): its own introduction (with population, main railway stations and a five-step history, each with its source) and a town photo (Charminar, already used in the trip planner, CC BY-SA 4.0; a detailed photo can ask for lighter copies with "quality" in `photos.json`, so the home page stays within its budget).
- Ten measured roads of its own: Secunderabad station, Shamshabad airport, Yadagirigutta, Mahbubnagar, Nalgonda, Warangal, Karimnagar, Nizamabad, Khammam and Srisailam. Nampally and Kacheguda have no "station to bus stand" page: one-way streets make the two directions differ. While the city is a draft, the open towns' sitemaps and links leave its roads out.
- For any city: with several main stations, an area page takes the nearest and names it; stations in a city with a metro are called "Train or metro station", as the map's list does not tell them apart; the Visit page counts single kilometres below 10; the Buses page's title names the nearest of our towns even when they are far.
- Left before publishing: a Telugu reader for area names (273 of 1,395 have one; good to have). No migration.

## Road distances between more towns · 29 December 2026 · live (#438)

- 82 roads instead of 26: every pair of Pattikonda, Adoni, Guntakal, Gooty, Kurnool and Anantapur, their roads to Hyderabad, Bengaluru and nearby towns, and the places people go to from Vijayawada, Visakhapatnam and Bengaluru. Start and end are the main bus stations in OpenStreetMap (a bus stop in Rajahmundry, the city bus stand in Ballari, the sunrise viewpoint at Nandi Hills); each page says which.
- `scripts/road_distances.py` measured all of them again on 29 December; the older distances came out the same. A road is left out when the two planners differ: Vijayawada–Tenali, Vijayawada–Srisailam, Kurnool–Vijayawada, Anantapur–Puttaparthi.
- Both planners liked a faster, longer highway from Adoni (155 km to Anantapur; through Pattikonda and Gooty it is 125). Those are measured on the direct road and say so, and a test compares every distance with going through another measured place.
- `/distance` has the look of the Buses and Shops pages: the town's distances nearest first, and a box that finds any measured pair, either way round and in any of our languages. Its description in Google names the nearest places with their distance.
- The Buses, About and Visit pages, the site search (`/api/search-index`) and the sitemap take the new roads from the same file. Bengaluru gets them for the first time, with Kannada names. The Buses page names another town's railway station only within 60 km.
- Hyderabad's own pairs (Warangal, Srisailam) come when the town is published. No migration. Kannada and Telugu words need a native reader. Tests: `test_distances.py`, `distance.spec.ts`.

## A better Shops page for every town · 29 December 2026 · live (#437)

- The page opens with a search card ("Near me", filters), then the kinds of shops with their number, then the nearest three of the main kinds by name with distance and a map link. Before, a phone showed menus, an advert slider and made-up example shops first.
- A town the map knows little about (12 shops or fewer) shows every shop, asks for the missing ones and names the published towns nearby that have more, with road distance. Pattikonda has four.
- `backend/app/shop_page.py` works it out for any town from its map list (`/api/nearby/shops`, also written into the page) and for search engines. A new town needs no code. A shop whose own name says what it is comes before one that the map only calls so, among the 15 nearest.
- "Near me" and "choose your area" measure again from there. Bengaluru gets the same page from the reader's area and, for the first time, the city's whole map list for each kind; Kodigehalli keeps its own lists. Kannada words for the starting point were missing and are added.
- The six example shops are no longer listed as if they were real, on the page or in its text for search engines. They are behind "See how a shop page looks"; their addresses still work.
- Google title: "Shops in Kurnool: groceries, restaurants and bakeries", only with kinds the town has. Bengaluru's title is unchanged. Same addresses. The advert slider and the "Browse" menu are gone; schools and colleges are on the Education page.
- The Buses and Shops pages share one look (`components/TownPageTop.tsx`, `town-page.css`) for the pages to come. The Android app leaves out medical shops. No migration.
- Telugu and Kannada words need a native reader. Tests: `test_shop_page.py`, `shops-page.spec.ts`.

## A better Buses page for every town · 29 December 2026 · live (#436)

- The page opens with the town's bus stand by name, the way there and how far it is from the reader; then "Where do you want to go?" with road distances, the railway station, the stands and stops on the map, and family trips. Before, six towns' pages opened with "Bus times are not added yet" (about 98 showings in Google, no clicks).
- Next buses show only where a town has real times, and then each place shows its own next bus. Otherwise one yellow card says there are none and opens the form for a bus time. No times or fares are invented.
- `backend/app/bus_page.py` works it out for any town from `data/distances.json`, for the page (`/api/buses/page`, also written into the page), its text for search engines and the home page. A new town with one bus station on its map gets that one; with several, no guess (Bengaluru, Hyderabad). A station in another town is never called "the nearest".
- Google title and description name the bus stand, railway station and distances, and never bus timings while there are none. Same addresses; every page and link stays.
- Bengaluru keeps the trip planner, metro fares and airport buses.
- Home page: the town's own headlines come above the country's big story; the Today cards are shorter; Adoni names its main RTC bus stand, not the old one. No migration.
- Telugu and Kannada words need a native reader. Tests: `test_bus_page.py`, `buses-page.spec.ts`.

## One home page for every town · 29 December 2026 · live (#435)

- Pattikonda, Adoni, Guntakal, Gooty, Kurnool and Anantapur share one new home page (`components/home/TownHome.tsx`). A town added later gets it without any code: photo, words, places and buttons come from the town's own data, and a part with nothing to show leaves itself out. Bengaluru, Hyderabad, Vijayawada, Visakhapatnam and Gurugram keep theirs (`CityPage.tsx`).
- From the top: photo, name and search; a row of cards for today (notices, weather, the next festival, Rahu kalam, last dates); eight large buttons; hospital, medical shop, bank and bus station by name; places to go with road distances; the town in a few facts; news in short; tiles for the family; every section.
- The festival card, the SIM link and the last dates come from dated data and leave by themselves.
- "Close to the town centre" comes from `/api/nearby/close`, with the same naming rules as the area and metro pages (`area_answers.named`): eye and dental clinics are passed over, and a roadside stop is never called a bus station. "Use my location" measures from the reader.
- Off the towns' page: the long live feed, the scam card and the quiz card. Their pages stay and are linked under "All sections", which holds every section once and is always in the page for search engines. The server's own text for search engines is unchanged. No migration.
- Shared by both kinds of home page: `home/day.tsx`, `season.tsx`, `parts.tsx`, `sections.ts`.
- Telugu and Kannada words need a native reader. Tests: `test_close_by.py`, `town-home.spec.ts`.

## A page for every Bengaluru metro station · 29 December 2026 · live (#434)

- `/metro/<station>` for all 88 stations, English and Kannada: the line, the stations before and after, the nearest hospital, medical shop, school, bank and grocery shop, then fifteen kinds of places within 1 km with a small map and walking routes, and the areas around it. "Fares from here" opens the metro fares on the Buses page. No train times: no source.
- `/metro` lists every station by line, also while the route planner is hidden (it still waits for the check in Admin → Metro). Area pages lead to their nearest station.
- `data/metro-stations.json` now holds lines and stations, made by `scripts/metro_stations.py`: the planner's lines, which agree stop by stop with the fares file (another source), and positions from OpenStreetMap.
- Fixed: positions came from Wikipedia and several were wrong (Jayanagar on South End Circle, Konanakunte Cross on Doddakallasandra, Pantharapalya on Mysuru Road, Electronic City and Infosys Foundation swapped) and two were missing (Attiguppe, Banashankari). Area pages near them named the wrong station; the planner's "nearest station" is corrected too.
- Search engines get 82 stations; six with fewer than three of the five answers around them (`few`) are open to readers but not offered. Each has its own link picture. Places come from the same open data as the area pages. No migration.
- Every city's lists load 3 KB less: they no longer fetch Kodigehalli's lake guide for a few labels.
- Kannada words need a native reader. Tests: `test_metro_stations.py`, `metro-stations.spec.ts`, the planner's own.

## WhatsApp SIM rule: what should I do? · 29 December 2026 · live (#433)

- `/whatsapp-sim` in English, Telugu and Kannada: the reader taps their own case (SIM in this phone, two SIMs, another phone, lost, computer, going abroad) and sees what to do; then the steps in order and a warning about fake "verify your SIM" calls with 1930.
- Facts from the Ministry of Communications notice of 12 December 2026 (PIB 2348812): new accounts need the SIM from 1 January 2027; old accounts are checked in steps, with no final date. Where the notice is silent (abroad) the page says so.
- One text file for the page and the server: `data/sim_rule.json`. Its own picture for shared links.
- The home page links to it until 15 January, then the link goes by itself; the page stays. The app itself needs no change: it has no login by phone number.
- The finished Vaikunta Ekadasi banner is gone from the home page code (the Tirumala guide ends by its date), which keeps the first visit within its size limit.
- Telugu and Kannada need a native reader.

## New pictures for shared links · 29 December 2026 · live (#432)

- A link sent on WhatsApp showed a plain cream card that said "Market prices" even for Bengaluru. Every town now has its photo, name, three or four words on what is inside and a button; in Telugu or Kannada for a link in that language.
- Area pages show their own name on a drawn map ("Indiranagar", "Hospitals and clinics · Benz Circle"); the four family trips have their own photo.
- Drawn by the server (`backend/app/share_card.py`), about 0.1 second and 90 to 150 KB each. A new town needs nothing: its first photo in photos.json, or the map with its emblem.
- No "today's price" on Pattikonda's card while no daily price comes in. Photos carry their credit.
- The address is new (`share.jpg`), so WhatsApp fetches the new picture; the old address still answers. A chat that already shows a link keeps its old picture.
- Fonts (DM Sans, Noto Sans Telugu, Kannada, Devanagari: SIL Open Font License) are kept beside the code. Telugu and Kannada words need a native reader.

## Links to the area pages from lists, temples and a map · 29 December 2026 · live (#431)

- Search Console: thousands of area pages wait to be read. Lists and places had no link to them; only the home page and other area pages did.
- Hospitals, Schools and Banks lead to the same list in the best-known areas ("Hospitals by area"), the first six with their number within 3 km. Shops, Metro, About and Places to visit lead to the areas themselves.
- A temple, place, shop or office shows the four nearest areas within 3 km, with the distance.
- An area page shows its neighbours where they are on a small map; a tap names the closest hospital, medical shop and school there. The plain links stay under it. No name covers another.
- The server writes the same links for search engines (`BY_AREA`, `_by_area`, `_around` in `backend/app/seo.py`). They use the finished list of areas, so no page waits for it. Towns without area pages show nothing.
- Also fixed: on "Pharmacies near X" a nearby area without a pharmacies page was still linked.
- "Change city" (#428): the list of towns opened as grey browser buttons; it has the site's own look now.
- Every city with area pages gets this, a new one too. New Telugu and Kannada headings need a native reader. No migration. Tests: `test_seo.py`, `nearby-areas.spec.ts`.

## Change city beside the homepage town name · 29 December 2026 · live, #428

- The homepage shows its town picker beside the town name, with room to wrap on small screens. It replaces the old Find my town hint with a labelled city switcher.
- Opening the picker shows the published towns immediately. Location is requested through the existing Find my town button. The selected town is remembered by the existing picker.
- Added browser coverage for a 320 px viewport, keyboard dismissal, a denied location request and reopening the chosen town from the plain address. No migration.


## The right town, one school once, and Gurugram's trip page · 29 December 2026 · live, #426

- The owner, in Bengaluru, still got Pattikonda from the plain address. "Go back to ..." and "Stay on ..." held for 30 days wherever the phone went; now they hold only near the town where they were tapped.
- A phone that needs more than 1.5 seconds to find itself used to stay on Pattikonda. If nothing on the page has been touched, it now goes to its town when the answer comes (up to 10 seconds); otherwise the "You seem to be near ..." line shows, as before.
- Without a shared location or a chosen town, the home page keeps offering "Not in Pattikonda? Find my town", not only on the first day. The phone's own question still appears only after a tap.
- St. Joseph's school in Pattikonda was listed three times; the owner saw it and it is one entry now. `same_place.py` reads "E.M" as "English Medium".
- Live, Gurugram's two-day trip showed the ordinary page: the weekly map import had already made a hidden draft called Leisure Valley Park. An unchecked draft from that import now becomes our page; anything an editor changed or hid is left alone.
- No migration. Tests: `home-town.spec.ts`, `test_same_place.py`, `test_gurugram_town.py`.

## Gurugram, step 5 · Final check before publishing · 29 December 2026 · live, #429

- All 183 pages linked from Gurugram's menus were opened at phone size: none failed. What belonged to other states is gone there: MeeSeva and Sachivalayam (Directory, Services, Guides), "Telugu cinema news", the Tirumala temple trip and the Sankranti, Shivaratri and Ugadi links.
- Those pages still open from a shared link, but in a city outside the Telugu and Kannada states they stay out of the menus, sitemap and search results (`SOUTH` in `backend/app/seo.py` and `frontend/src/sections.ts`; keep the two the same). Nothing changes for the published towns.
- `/gurugram/trips` starts with the city's own two-day plan; "My trip" there starts from Gurugram only. The southern city trips point search engines to the first town's copy.
- Every town: the Property page was wider than a phone (a hidden label escaped the filter row). The Directory no longer shows "Bank branches 0".
- Still open before publishing: at least three local numbers checked by phone, ten checked shops, a Hindi reader for the names. The owner publishes.
- No migration. Tests: `test_gurugram_town.py`, `gurugram.spec.ts`.

## Gurugram, step 4 · Places to visit, a two-day trip, numbers and About · 29 December 2026 · live, #425

- Four dark pages in the city-of-lights style; Gurugram stays a draft. `/gurugram/visit`: nine places are numbers on the map of lights; a tap or the list shows the place, its road distance, price and hours.
- `/gurugram/visit/trips/two-days-in-gurugram`: a day in the city (31 km) and a day outside (89 km), each with its road drawn on the map, times, distances and one button for the whole route (`?day=2` opens the second day).
- Another city needs `data/city-days/<town>.json` and `python3 scripts/city_days.py <town>`, which measures the roads with OSRM and Valhalla and stops where they disagree. If an editor changes the trip's stops, the ordinary trip page is shown.
- `/gurugram/emergency` opens with 112, then the short helplines. Ten office numbers from the district website are drafts until someone calls them; the page links to the official list. `/gurugram/about` has facts and history from the district website.
- Hours are shown for the two museums only, from their own websites. The transport museum's site gives both 10 and 11 am: the page says so and shows "open" from 11. The other places say to check first.
- Three photos (CC BY-SA 4.0, credited). Not on the pages: air quality (needs the data key), Hindi beyond names. The three Hindi place names need a native reader.
- Also fixed: the first two visitors asking for a town's weather at the same moment got an error; a museum's website was called a temple's; the Gurugram home page fetched a photo it never showed.
- The metro page says when a "0" only means that the open map shows none there.
- No migration. Tests: `test_gurugram_town.py`, `gurugram.spec.ts`.

## The plain address opens the town you are near · 29 December 2026 · live, #424

- The owner, near Gooty, got Hyderabad (a draft) from mana-ooru.com: the site reopened whichever town's page was last read on the phone. Reading a page is no longer choosing a town.
- One rule for every town (`townOpening.ts`), from the server's list of published towns, so a town published later needs no code: the nearest town within 40 km on phones that already allow location; or the town the reader chose; or Pattikonda. Drafts are never opened this way. The Android app's shortcuts follow it too.
- When the location decided, a line says so, with "Go back to ..." that is kept for 30 days. A chosen town stays unless another is clearly closer (10 km).
- The phone's question is never shown for this, the location is not sent or stored, and "Forget my location" is respected. The "You seem to be near ..." line now respects it as well. The page waits at most 1.5 seconds for the phone's answer.
- "Change town" also saves the town already on screen. Its list and these lines load only when needed, so the first visit is no heavier.
- Addresses that name a town are unchanged. A search engine has no location or choice, so it still sees Pattikonda at the plain address.
- Phones that never chose a town, but were reopening one they had read, now get the nearest town or Pattikonda. The new Telugu and Kannada lines need a native reader. No migration. Tests: `home-town.spec.ts`.

## Gurugram, step 3 · What is around each metro station · 28 December 2026 · live, #423

- `/gurugram/metro`: both metro lines glow on the city of lights. A tapped station lights up the places within 300 m, 500 m or 1 km, counts them by kind and names the nearest. A strip of stations does the same without the map, and each station has its own address (`?station=cyber-city`).
- "Find my nearest station" works on the phone itself; the location is not sent to the server. A phone that already shares its location needs no tap.
- 15 stations in `data/metro/gurugram.json`, from OpenStreetMap, each within 30 m of its Wikipedia coordinates. The wrong "HUDA City Centre" pin is not used. Another city needs only its own file (`app/metro_map.py`, `metroMaps.ts`). Bengaluru keeps its journey planner.
- Sector and area pages in Gurugram now name the nearest metro station. The home page and menus link to the metro page.
- Not on the page: fares and train times (it links to Delhi Metro) and Hindi names for ten Rapid Metro stations, which the map does not have. Distances are in a straight line.
- Tests: `test_metro_map.py`, `metro-map.spec.ts`. No migration.

## Gurugram, steps 1 and 2 · Draft city, and a home page of lights · 28 December 2026 · live, #421

- A draft that only the owner and editors open: 13,067 places cut at the district border (Delhi is next door), 243 areas, its own logo, and pages for 98 sectors and areas.
- Hindi is a third town language, for names only: such a town's pages, alerts and weekly summary are in English, with no language button, Telugu typing or Tirumala links. Migration 0121 (going back makes a Hindi town a draft again).
- The home page opens with the city of lights (`CityLights.tsx`, `/api/city-lights`, 33 KB): every place is a light on a map that moves under a ring of 500 m, 1 km or 2 km, counted by kind at once. A sector number, a tap or the phone's location moves it, and the lists below start from the same place.
- One finger still scrolls the page up and down until the map is tapped. Arrow keys, reduced motion and low data mode are covered. The first visit is held under 240 KB of code.
- Fixed: the weekly summary and morning card failed for a town whose market isn't in the price data.
- Left for steps 3 to 5: the metro page, places to visit, local numbers, news, a photo and an introduction. Prices stay off until the market's name is checked. Bus stands and more temples come with OpenStreetMap at the 22 January refresh. Hindi names need a native reader.
- Tests: `test_gurugram_town.py`, `test_gurugram_list.py`, `gurugram.spec.ts`, `page-weight.spec.ts`.

## "Near ..." button in every town's banner · 28 December 2026 · live, #420

- Under the town's name, every town with a place list now shows where the phone is or the area chosen on it ("Near Ayyappa Society Colony"), as Bengaluru did. Before, it was about one and a half screens down the page.
- A tap goes to "Around you" on the same page; Bengaluru's still opens its Nearby page. Without a location the button offers to look, and points to the list of areas when it can't.
- The location code comes only with the tap, or on a phone that already chose a place or allows location (`NearDoor.tsx`), so a town's first visit stays under its 200 KB limit.
- The new Telugu lines need a native reader. No migration. Tests: `my-location.spec.ts` (two new).

## Location without a second tap in every town · 28 December 2026 · live, #419

- A phone that already allows location for the site is used as the starting point in every town it is in, with no tap. Before, each town asked for its own tap (`useFreshHere` in `myApartment.ts`).
- The phone's question is still shown only after a tap. An area or apartment someone chose always stays, going back to the usual starting point stays, and area pages keep measuring from their own area.
- "Forget my location" also stops the automatic look-up, in every town, until the person taps for it again.
- Fixed: a phone near Kodigehalli that tapped "Use my location" in another town got no answer. It now hears how far away it is.
- Only the position rounded to about 100 m is sent, as before. No migration. Tests: `my-location.spec.ts` (four new).

## M37 part 3 · Names, kinds and towns put right in the city lists · 28 December 2026 · live, #418

- 140 entries hidden after the owner saw them: 20 names that say nothing ("Gym"), 29 branches of another town, 86 banks that closed or merged, 5 that are not what their list says. Bengaluru now leaves out empty names and closed banks at every refresh, as the other towns do (`town_tidy.basics`).
- 11 entries moved to the right list, such as bank branches listed as restaurants. Pattikonda's Andhra Bank near the bus stand is shown as Union Bank of India, as the owner confirmed (`right-names.json`, used at every refresh for as long as the map has the old name).
- An entry that an owner, editor or resident has added something to stays on the site. Kodigehalli's own lists are unchanged.
- No page lost: 11,149 area pages before and after on the test copy. No migration; the lists load at the next start.
- Later the owner also had the two closed banks taken out of Kodigehalli's own list (Allahabad Bank ATM, Andhra Bank Whitefield: both merged into other banks in 2020). It now has 3,199 places.
- The owner says Krishna Hospital (Adoni) is in Adoni, so it stays; Preethi Nursing Home (Guntakal) is not confirmed and stays too. Tests: `test_same_place.py`, `test_town_tidy.py`.

## M37 part 3 · Each place once in the city lists · 28 December 2026 · merged, #417

- 121 entries that were one place under two spellings ("Jyothi Mall", "Jyoti Mall") are now one: Hyderabad 62, Vijayawada 25, Visakhapatnam 13, Bengaluru 9, Anantapur 6, Kurnool 6. The owner saw and approved the pairs (`data/places/city/same-places.json`); look-alikes that are two places are kept apart.
- `scripts/same_place.py` applies the same strict rules each time a list is rebuilt: same kind, within 75 m (60 m when the spelling differs), and names that differ in spelling only. Any doubt leaves two.
- An entry that an owner, editor or resident has added something to stays on the site. Kodigehalli's own lists are unchanged.
- No page lost: 11,149 area pages before and after on the test copy. No migration; the lists load at the next start.
- Tests: `test_same_place.py`.

## Town checklist in Admin · 28 December 2026 · live, #416

- Admin → Mana Ooru towns: every town at a glance (how much is ready, which must-haves are left), then each town's list in six groups: basics, places, language, pages for Google, travel, local details.
- The earlier seven launch items stay. New ones cover the work done in the code: logo, place list, popular areas, area names, introduction, photo, area pages, railway station, road distances, trips and trip planner (`app/town_checklist.py`).
- Each missing line opens the right Admin tab, or says that it needs a code change. Trip planners and area pages are asked of cities only. A local editor is now good to have, not a must.
- Advice only: publishing is not blocked, and public pages are unchanged. No migration.
- The new Telugu and Kannada labels need a native reader. Tests: `test_ooru_admin.py`, `town-checklist.spec.ts`.

## M37 · Temple and sightseeing pages answer first · 28 December 2026 · live, #415

- These pages had 458 impressions and no clicks in the last Search Console export. Their title was the name, and the hours read "Mon, Tue, Wed, Thu, Fri, Sat, Sun 06:00–14:00".
- A card at the top: the hours, open now or when it opens, the way there with the measured road distance, and the phone where one is published. The hours are no longer repeated further down.
- Hours from the temple itself or a government site go in the title ("Mantralayam temple timings: 6 am–2 pm, 4–8:30 pm"). Hours only travel guides give (Urukunda, Kasapuram, Mahanandi, Yaganti, Jogulamba) stay out of it, are called unconfirmed, and are never shown as "open now", also not in the Visit list. When an editor marks timings as told by the temple, the page changes by itself. The rule is in `app/visit_page.py`, and `TempleTop.tsx` follows it.
- The page the server sends links the trips that stop there and the three closest sights.
- Telugu summaries for 51 places (`app/visit_te.py`), used only while the English is unchanged. They wait for a native reader. Five Bengaluru places have none, and Kannada pages still show English summaries.
- Hours in the server's text of every place now read "Monday to Saturday 9 am to 6 pm".
- Tests: `test_visit_page.py`, `temple-page.spec.ts`.

## The lists follow the phone in every town · 28 December 2026 · live, #414

- Only Bengaluru looked up the phone's position again on each visit. Now every town does, where the phone already allows it. "Use my location" is beside "Change" instead of behind it, and the position is shown with the name of the area around it, worked out on the phone. The server still gets only a rounded position.
- Opening an area page ("Near Kukatpally", often from a search engine) silently saved that area as the visitor's own starting point. It now measures from the area only while the page is open.
- One shared place for a town's details: the app no longer keeps its own table of town centres, popular areas and example areas, nor asks whether the town is Hyderabad to name metro stops. `/api/location` sends `centre` and `metro`; `/api/localities` and `/api/near` send `popular`. A town nobody has chosen popular areas for gets its best-known areas with a page.
- To add a town: its row (Admin → Mana Ooru towns), its place list in `data/places/city`, and, if it has a metro, `locations.METRO`. `test_a_new_town_needs_nothing_in_the_app` guards this.
- Still by hand per town: the emblem (there is a plain one), introductions, trip planners, which railway and bus station the area pages measure to, and Telugu area names.
- Tests: `my-location.spec.ts`, `test_ooru_city.py`.

## M37 part 1 · Weather, timings and emergency pages say what matters now · 28 December 2026 · live, #413

- Weather: the page a search engine reads now holds the forecast itself (high, low and rain for each day) and one sentence, "No rain expected in Pattikonda for the next 6 days. Days 29–31°C, nights 19–21°C." (`weather.week_line`), which is also the description, with its date. New card with a bar from low to high.
- In the evening the forecast holds only the hours left, so "today's high" was the evening's (26°C on a 31°C day). From 3 pm the page says "Tonight, down to 23°" and the server's table starts tomorrow. The Today picture and the WhatsApp answer still use the old figure.
- Timings: today's Rahu kalam in large, whether it is on now, and a bar from sunrise to sunset. The date and times are in the description.
- Emergency: 112 in large, then 108, 100 and 101. The town's own police stations and hospitals are listed, also in the server's text; a town without any shows no heading. Hospitals stay out of the Android app.
- Titles and addresses are unchanged. The new Telugu and Kannada sentences need a native reader.
- Tests: `test_weather.py`, `test_page_facts.py`, `day-pages.spec.ts`, `emergency.spec.ts`.

## M37 · Three small fixes after the area pages · 28 December 2026 · live, #412

- Telugu and Kannada list pages ("పోరంకి దగ్గరి ఆసుపత్రులు") name places with distances in their description, as the English ones do.
- Trending puts the town's own headlines above the "Big story".
- "Big story" counted every headline with "Sheikh", so a story about Sheikh Hasina also showed one about Rubel Sheikh. When its name has two words, only headlines with both count, and they need six publishers of their own. Known limit: two people sharing a name, with neither clearly ahead, can still mix.
- Tests: `test_news.py`, `test_seo.py`, `news-page.spec.ts`.

## M37 part 2 · Area pages answer at the top · 28 December 2026 · live, #411

- 728 of the 1,000 pages in the last Search Console export are area pages: 1,784 impressions, 12 clicks. Their description said "757 hospitals, 442 restaurants".
- A card at the top now names a hospital, medical shop, school, bank and grocery store close by, with the distance, and how far the railway station, main bus station or (Bengaluru) nearest metro is. The same text is in the page the server sends, and the names are the description. Titles are unchanged.
- The lists are broad (dental clinics, a cattle hospital, a study-abroad office), so a place is named only when its own name says what it is (`app/area_answers.py`); otherwise the line is left out. That is why it says "close to", never "nearest".
- Distances are straight lines from the middle of the area, and the card says so.
- List pages ("Restaurants near Gandhinagar") give each name's distance in their description. Nearby areas show how far they are.
- `data/metro-stations.json` repeats the metro planner's list (a test compares them).
- Tests: `test_area_answers.py`, `area-answers.spec.ts`.

## M37 part 1 · News pages with their headlines inside · 28 December 2026 · live, #410

- The page a search engine first received had about seven words, the same in every town. It now holds up to 20 headlines, each with its publisher, time and link (`app/news_page.py`). Never the story itself.
- Headlines that name the town or its district (last three days, any section but health, which stays out of the app) have their own block: on top in Trending, below the section's own headlines elsewhere. No such headline, no block. "NTR" the actor and "గుత్తి వంకాయ" the curry are not towns.
- Bengaluru had no cricket news: an empty state in the seed took the current town's state. Migration 0120 frees the two all-India feeds; the seed is fixed. Its cinema page is now called Kannada cinema.
- Bengaluru's cinema feed searched for "Sandalwood" and found trees and an American school's teams; it now searches for Kannada films, movies, cinema and actors.
- A headline that a feed repeats is shown once.
- `shareLink` now leaves another site's address as it is. It used to put ours in front, which crashed the home page on an address with a port (tests, never the live site).
- Andhra towns still share most headlines, so these pages stay alike; the aim is that they are no longer empty.
- Tests: `test_news_page.py`, `news-page.spec.ts`.

## M37 part 1 · Each town's own trip page · 28 December 2026 · live, #409

- Why: of 708 live pages that exist in several towns, 429 were at least 85% the same as another town's. The temple trips matter most: 923 of 4,560 Google views in the last report, 1 click. Area pages are not copies (closest pair 61%).
- A trip's title and first line now name the town and the road: "Anantapur to Kasapuram trip: about 85 km by road" (`app/trip_roads.py`). Titles stay within Google's 60 characters. No page, address or canonical changed.
- `data/trip-roads.json` has 62 more road distances, measured by `scripts/trip_roads.py` with two route planners; a leg they don't agree on keeps the straight line and says so (Pattikonda and Adoni to Tadipatri). Annavaram's map point is 1.4 km from a road, so that trip has none until the point is corrected.
- New page design (`pages/trip/Plan.tsx`): a route card whose stops open, the same trip from other towns (also in the server's text), and a fuel share that uses only the price the visitor types.
- Still English on Telugu pages: the temples' short descriptions. The new Telugu wording needs a native reader.
- Tests: `test_trip_roads.py`, `trip-page.spec.ts`.

## M36 part 3 · Railway station to bus stand · 28 December 2026 · live, #408

- Eight pages in seven towns, English and Telugu, at `/distance/<town>-railway-station-to-bus-stand`; asked the other way round, the address turns to the same page. Gooty has two stations, each with a page.
- `scripts/road_distances.py` measures both directions with two route planners, by road and on foot, to 100 metres. What they don't agree on is left out: no walk for Guntakal, Gooty and Kurnool; Vijayawada gives the walk (1.3 km) and a range by road (2 to 3 km).
- Linked from the Buses, Trains and distance pages, and in the town sitemaps. No auto fares.
- Not published: Gooty to Ahobilam. The planners give 134, 144 and 152 km on different roads; it needs somebody who drives there.
- Tests: `test_distances.py`, `distance.spec.ts`.

## Pages that can't load no longer say "not found" (Search Console's Soft 404) · 28 December 2026 · live, #407

- Google reported 50 "Soft 404" pages (15,853 are indexed). The export doesn't name them. Found by test: when an area page's data didn't come for a moment, the page said "We couldn't find that page"; visit, bus route, bank, guide and other detail pages stayed blank.
- An area page now carries its own answer (`page_data.of_page`), so it needs no second request. Detail pages ask twice more, then say they couldn't load, with "Try again" (`LoadFailed.tsx`). "Not found" shows only when the server says 404.
- Still to confirm with the list of the 50 addresses; some may be pages with little on them yet (news, notices, prices).
- Tests: `test_known_areas.py`, `load-failed.spec.ts`.

## M36 part 2 · A map update can never take an area page away · 28 December 2026 · live, #406

- Which areas have a page was worked out afresh from each month's map data. An area could lose its page by falling under 100 places, by a tie with a neighbour within 400 m (Valmiki Nagar and Azad Nagar), or by leaving the map data; its smaller pages ("Pharmacies near …") by falling under 10 places.
- `data/places/city/near-pages.json` now lists every area page that is live (907 areas in five cities, taken from the live sitemaps on 28 December) with its categories, names and centre. Those come first in `area_places._build_near_pages` and always stay; the rules only decide about new ones.
- A page whose last place goes stays, says so in English, Telugu or Kannada, and leads to nearby areas.
- `scripts/near_pages.py` reads the live sitemaps and only adds. The monthly refresh runs it before fetching new data; if the live site can't be read, the refresh stops.
- Tests: `test_saved_area_pages.py`, including every page on the real list with no places at all.

## M36 part 1 · A town's own name (all nine published towns) · 28 December 2026 · live, #404

- People who search only "Pattikonda" saw us around 10th place, mostly through the history page. The other towns' About pages were almost empty and their home pages shared one sentence.
- `app/town_facts.py` (Pattikonda, Guntakal) and `app/town_texts.py` (Adoni, Gooty, Kurnool, Anantapur, Vijayawada, Visakhapatnam, Bengaluru) hold each town's introduction, facts with their sources, titles, descriptions and short timeline. PIN and STD codes still come from the directory's facts; an editor can take any fact away in Admin.
- The About page is redesigned (`TownStory.tsx`): the town's picture (its logo where there is no photo), facts, today's weather and price, how many places our list has, places worth seeing, road distances, then the history. A list with fewer than 5 places and a price older than 3 days are left out. Bengaluru shows no counts: its lists cover one neighbourhood.
- The home page's "About" card shows the same facts (`TownGlance.tsx`). Titles now begin with the town's name. Bengaluru has the page in Kannada too.
- Populations are the 2011 Census city figures; two Wikipedia lists agree on them for the larger places, while some town articles show other figures. Left out because sources disagree: Gooty's revenue division, and the first year of Adoni's and Visakhapatnam's municipalities.
- Telugu and Kannada wording still needs a native reader. Anantapur (Clock Tower) and Visakhapatnam (lighthouse) got free-licence photos the owner chose; Adoni shows its fort. A picture may belong to a place whose own page is still a draft.
- Tests: `test_town_facts.py`, `town-facts.spec.ts`.

## Well-known areas get their own page · 28 December 2026

- 29 areas people know had no page: 9 in Vijayawada (Benz Circle, Suryaraopet …), 10 in Visakhapatnam (Akkayyapalem, Kurmannapalem …) and 10 in Bengaluru (Banashankari, Horamavu …). In Andhra the map data has no Telugu name for them; in Bengaluru a smaller neighbour within 400 m had the page. With their lists that is about 300 pages, each in two languages. **No existing page goes away or changes its address.**
- They are listed in `data/places/city/known-areas.json`, with names in Telugu and Kannada written by us and confirmed by the owner, and added after all other areas (`area_places._build_near_pages`). The ordinary limits still count: 100 places within 3 km, 10 for a list. Benz Circle's point is its bus station in OpenStreetMap.
- **Usual spellings** on nine existing pages (Seethammadhara, Yendada, Moghalrajpuram, Governorpet, Tadepalli, Yeshwanthpur, Begur, Nagawara, Kadubeesanahalli). The address stays; the usual spelling's address redirects to it.
- Richmond Town's Kannada name in the map data is that of another name (Mirza Ismail Nagar); we show ರಿಚ್ಮಂಡ್ ಟೌನ್.
- Known limit: two ordinary areas within 400 m of each other are ranked by how many places carry their name, so a data refresh could swap which one has the page (solved in M36 part 2).
- Tests: `test_known_areas.py`.

## Police station pages · 28 December 2026

- Search Console showed about 90 views in two weeks for police station searches and no click. The 25 stations and offices we list (Vijayawada 13, Anantapur 6, Kurnool 5, Visakhapatnam 1) now have a page made for that question: the number with a call button and the day it was checked, 112, address, route, WhatsApp share and the town's other stations, in English and Telugu. Addresses of the pages are unchanged.
- **Numbers stay drafts until an editor has called them.** Publishing one in Admin → Numbers puts it on its station's page, title and description by itself; taking it back removes it (`app/police.py`). Without one, the page says so, and its title promises only the address and route.
- The district websites give no map points, so "Open the route" asks the map app for the name and address.
- **Fixed:** the search-result path of offices and services pointed at `/places`, a page that does not exist; it is now the town's directory.
- Tests: `test_police.py`, `police.spec.ts`. No numbers were called or published in this work.

## Pattikonda's centre point · 28 December 2026

- The point used for distances, the map, weather and "nearest town" was about 2 km east of the town and 2.4 km from the bus stand. It is now the town's own point in OpenStreetMap (15.39542, 77.50140), 340 m from the bus stand. Migration `0119`; a point an editor has set is left alone.
- What visitors see change: Yaganti "about 65 km" becomes "about 70 km" (straight line). Every other rounded distance stays. Page addresses and the measured road distances are unchanged.

## M35: photo contest rehearsal · 27 December 2026

- The Sankranti contest week (10 to 18 January 2027) was acted out on a private copy with a clock we could move: opening, alerts, photos, checks, votes, a restart, misuse, closing and winners. 44 checks pass; 5 failed before the fixes.
- **A crowd:** with 100 phones sending a photo at once, 5 got through; now all 100 do, the slowest in about 40 seconds on one processor core. Contest photos wait in line (`storage.process_in_turn`) without a database connection or a place in the site's own line (`crowd.outside_the_line`), and the phone tries again by itself.
- **Weak signal:** the phone sends again when the signal returns, says so, and the server keeps the photo once (`contest_entries.send_id`, migration `0118`). Uploads are about half the size. Problems are explained in English, Telugu and Kannada, beside the photo that was tapped.
- **Shared mobile networks:** limits per connection are now 40 photos a day and 150 votes a week (were 6 and 25). Editors see when 10 or more of a photo's votes came from one connection. A phone still gets two photos, also when it sends several at once (it could get four).
- **Editors:** photos sent late on Sunday stay in Admin on Monday, and last week's shown photos can still be removed.
- **Deleting:** a rejected photo's preview copy is deleted too. Photos that did not win go after 8 weeks even when nobody sends a new one (`retention.run`).
- **Memory:** the live server ran out of its 512 MB on 25 December. `MALLOC_ARENA_MAX=2` in the Dockerfile used about 85 MB less in the same crowd test; watch the live figures after the release.
- Tests: `test_contest.py`, `test_crowd.py`, `contest-signal.spec.ts`. Not proven here: a real alert on a real phone, and real mobile networks.

## M17: road distances people search for · 27 December 2026

- Search Console showed distance searches ("Gooty to Kasapuram distance") as the largest group without a click: about 430 views, none of them answered in our titles. `/distance` lists a town's distances and 26 pages such as `/gooty/distance/gooty-to-kasapuram` give one each: distance in the title, in English and Telugu (Kannada for Ghati Subramanya and Bhoga Nandeeshwara).
- **Where the numbers come from:** `data/distances.json`, measured by `scripts/road_distances.py` with two OpenStreetMap route planners between bus stands and temples. A distance is written only when both find a road of the same length (within 5%); otherwise the script reports the pair and stops. Gooty to Ahobilam did not agree and is left out. Srisailam is measured through Dornala, because one planner used a track through the forest. No driving time from the planners (they differ by half); the page shows a plain sum at 40 km an hour.
- Each pair has one main page, in one town, and opens in every town; the other way round is sent to the same page. Places to visit, trips and bus pages list the distances and mention them in their descriptions. Their titles and addresses are unchanged.
- **Fixed:** Kasapuram's map point was about 7 km off, on the wrong side of Guntakal. Migration `0117` moves it, unless an editor has changed it.
- Tests: `test_distances.py`, `distance.spec.ts`. Pattikonda's town centre was about 2 km from the bus stand; moved the next day (above).

## M34: Ugadi page · 27 December 2026

- `/ugadi` in every town: Wednesday 7 April 2027, the year Plavanga (our panchangam and published calendars agree; confirmed by the owner), three customs (bevu-bella in Karnataka, pachadi elsewhere), the six tastes, a greeting picture with the family's name (our own drawing; the name never leaves the phone), up to four temples within about 200 km, and local programmes.
- Home, Holidays, Events and the events form link to it from 15 March to 7 April. Search engines get the whole page (`app/ugadi.py`); in the sitemap until 21 April.
- Temple and event lists are now shared by the festival pages (`pages/sankranti/Parts.tsx`). No festival timings until a temple announces them.
- No migration. For next year change `app/ugadi.py`, `pages/ugadi/day.ts` and the year's name. Tests: `test_ugadi.py` (also checks the date against the panchangam), `ugadi.spec.ts`.

## M33 part 1: exam timetables · 27 December 2026

- `/exams` shows the board exams of the town's own state (AP: 10th, Inter 1st and 2nd year; Karnataka: SSLC, 2nd PUC): the next exam with days left, "Choose my papers", a timetable picture to share, print, and links to the board for hall tickets and results. The choice and the student's name stay on the phone.
- **No dates yet.** They go in `data/exams.json`, copied only from the boards' own timetables, with the date and source of the PDF (a test insists on both). The boards' websites do not open from the build machine, so the owner sends the PDFs. Until then the page says so and links to the board, and stays out of the menus and the sitemap.
- **Reminder** (`app/exam_timetables.py`): 6 pm the evening before a paper, only to phones that chose that class on the Alerts page. Offered only while papers are still to come.
- Search engines get every paper as text, in three languages. No migration. Tests: `test_exam_timetables.py`, `exam-timetables.spec.ts`.

## M32: Maha Shivaratri page · 27 December 2026

- `/shivaratri` in every town: Saturday 6 March 2027 (confirmed by the owner), three customs, a greeting picture with the family's name (never leaves the phone), the four nearest of our Shiva temples with estimated distance and "Add to my trip", and local programmes.
- No festival timings: they are shown only when a temple announces them.
- The greeting is our own drawing: a trishul, a crescent moon and lamps. The owner tried a Ravi Varma painting in it and preferred the drawing.
- Search engines get the whole page with each town's own temple distances (`app/shivaratri.py`); in the sitemap until 20 March. Home, Holidays and Events link to it from 1 February to 7 March, after Sankranti's links are gone; the events form offers the day too.
- No migration. For next year change the date in `app/shivaratri.py` and `pages/shivaratri/day.ts`. Tests: `test_shivaratri.py`, `shivaratri.spec.ts`.

## M30 part 1: easier events form · 27 December 2026

- `/events/submit` is three short steps, mostly taps: kind, day (today, tomorrow, the Sankranti days while they are near, or another), time, place and phone. A preview shows how the event will look. Fully in Kannada too.
- Nothing changed on the server: an event stays a draft until an editor approves it. Tests: `event-form.spec.ts`.

## M17: trips and Sankranti for search engines · 27 December 2026

- The four trip pages sent search engines one line a day. They now send every place with its hours, closed days, ticket prices and notes, in three languages, plus schema.org TouristTrip and links to the other trips (`app/trip_text.py`).
- The text comes from `data/trips.json`, written from the page's own `stops.ts` by `node scripts/export_trips.mjs`; `trip-export.spec.ts` fails when the two differ.
- The Sankranti page sends the three dates and customs; "Make your own trip" lists its places and is in the sitemap. English titles use the words people type ("Hyderabad 4 day trip plan with family").

## M29: Sankranti week · 27 December 2026

- **Contest alert** (`app/contest_alerts.py`): Monday 11 January from 10 am, once per town, to phones with "Festivals and events" alerts, in their language. Wording approved by the owner. Not sent in a town whose admin switched the contest off.
- **Photo reminder for admins** (Admin → Photo contest, off until turned on): a message on that phone at noon and 7 pm, only when a photo waits in any published town. The tab also links to other towns with photos waiting, and Admin → Today lists them for its own town.
- **Winner's picture** on the Sankranti page from 18 January: photo, name and votes, drawn on the phone. The photo comes through `/api/contest/winners/<id>/photo`, only for a finished week's winner.
- No migration. Tests: `test_contest_alerts.py`, `photo-reminder.spec.ts`, `sankranti.spec.ts`.

## Tap counts for our links · 27 December 2026

- **Admin → Stats → "Taps on our links"** (`app/taps.py`, `GET /api/admin/taps`): taps on each link to the family trips and Sankranti, per town, beside how often its page was opened since counting began.
- **Totals only**: one more for that town, day and link (`POST /api/stats/tap`), never who tapped. Only the nine links named in the code are accepted. The privacy page says so. Kept in the `arrivals` table under the source "tap", so no migration.
- Tests: `test_taps.py`, `tap-counts.spec.ts`.

## Links to trips and Sankranti on other pages · 27 December 2026

- One small link (`components/SeasonLink.tsx`) on Holidays, Buses, Trains and Temples to the family trips, and on Holidays and Events to the Sankranti page. The Sankranti ones go away by themselves after 17 January.
- **"Add to my trip"** on every place to visit (`/trips/my?add=<slug>`): puts the place in the family's trip on the last day in use that has room, once, and says so. Nothing is sent to the server.

## Home page: Sankranti and family trips on the first screen · 27 December 2026

- The two links were more than one phone screen down, so visitors could miss them. They are now two cards right under the search box (`SeasonCards` in `pages/Home.tsx`), with "Follow us" below them. The old links lower down are gone.
- The Sankranti card goes away by itself after 17 January; the trips card stays. Put the next festival in Sankranti's place, so there are never more than two cards.
- A browser test checks that both cards fit on a phone's first screen.

## M28: Places to visit, hours and positions · 27 December 2026

- **Opening hours** for 18 more places (20 of 46 now), each with its source and the date it was checked (`app/visit_checked.py`). Kanaka Durga's are from the temple's own site; the others are from government sites (Incredible India, Visakhapatnam district) and the pages say so. Only a place's own site gets the "Official" tag.
- **Gooty Fort and Srisailam**: hours from travel guides are replaced with the government site's. This happens only where nobody edited them.
- **Map positions** for 9 of the 12 places that had none, from OpenStreetMap, Wikipedia and Overture Maps. A position somebody set is never moved.
- **Kannada names** for every place in "My own trip". A native reader still has to check them.
- "My own trip" now uses government hours too, so it warns about closed days and early arrivals.
- Not done: Dolphin's Nose, Kambalakonda and Urukunda have no position we can trust. Bugga Ramalingeswara's hours on the government page contain a mistake, so none are shown. The AP Endowments, Annavaram and Bengaluru Palace sites did not answer. No new photos were added.

## M27: Sankranti in our towns · 26 December 2026

Step 4b of the family trips (#383) is merged and was checked on the live site.

- **`/sankranti`** in every town: Bhogi 14, Sankranti 15 and Kanuma 16 January 2027 (dates given by the owner), a countdown, events that residents sent, and links to the ready trips. Bengaluru has Kannada wording and its own customs (ellu-bella, rangoli).
- **Greeting picture** with the family's name, drawn on the phone (`pages/sankranti/card.ts`). The name is never sent to the server. Fixed after release (#384): the picture now waits for the Telugu or Kannada letters to download before it is drawn.
- **Muggulu photo contest**: the weekly contest opens by itself in every town from 11 to 17 January with this theme (`app/sankranti.py`), then goes back to the town's own setting. An admin can switch it off for that week. Photos are still shown only after an editor approves them, and stay on the page afterwards (all for 8 weeks, then the winner's).
- **Goes away by itself**: the home page link after 17 January; the sitemap entry after 31 January. The page then keeps only the days and the photos.
- For next year: change the dates in `app/sankranti.py` and `pages/sankranti/days.ts` (a test compares them) and the year in the page's texts.
- To check: Telugu and Kannada wording by a native reader; sharing the picture from a real phone.
- Tests: `test_sankranti.py`, `sankranti.spec.ts`.

## M26, part 4, step 4b: good order, warnings, ready trips, print · 26 December 2026

Step 4a (`/trips/my`, #382) is merged and was checked on the live site.

- **"Put in a good order"** sorts one day's stops by our rough driving times, opening hours and where the next day starts, says what it saves, and can be undone. Up to six movable stops every order is tried; above that it improves step by step. A typed stop stays with the place before it, and a drive the family timed keeps both its ends (`my/order.ts`).
- **Warnings** at the top of the day and on its tab: a place shut that day (with "Move to Day 2" when another day suits), a visit past opening hours, a day that ends after 9:30 pm or has more than 8 hours of driving (with "Move the last stop to the next day").
- **Ready trips** (`my/ready.ts`): eleven one and two-day trips from places on our lists. Each town sees up to four, shortest driving first, and only those without a too-long day. Konda Reddy Fort has no map position, so its drive is estimated from Kurnool's centre and can be changed.
- **Print**: every day on plain paper with times, drives, hours and a box to tick.
- **Changed**: after a typed stop, the next drive starts from our estimate from the last place we know, not a flat 30 minutes. It can still be changed.
- To check: Telugu and Kannada wording by a native reader; printing from a real phone.
- Tests: `my-trip.spec.ts`.

## M26, part 4, step 4a: my own trip · 26 December 2026

Part 3 (the Trips page, #381) is merged and was checked on the live site.

- **`/trips/my`**: a family picks its starting town, date and one to five days, then adds places from the four city trips and from every published town's places to visit (`/api/trip-places`), nearest first or by name. Ten stops a day.
- **Own stops** ("Uncle's house") are typed. We don't know where they are, so the family sets those driving times, and they are left out of the kilometres.
- **Times**: clock times, a rough driving time (25% more than the straight line; slower in town, faster on highways), nights near the last stop or back home, and the family budget. Official hours are used where we have them; other places say "check before you go".
- **Private**: trips are kept on the phone. A shared link carries the plan after the `#`, which browsers do not send to the server. The page says that anyone with the link can see it. An opened link is read-only until "Save my copy", and never replaces the reader's own trips.
- Links keep place ids made from English names (`pages/trip/my/spots.ts`): renaming a stop makes old links show "Place not on our list now".
- **Fixed**: a link cut short in the middle of a `%` code after `#` crashed any page of the site.
- To check: Telugu and Kannada wording by a native reader.
- Tests: `my-trip.spec.ts`, `test_trip_places.py`, `test_seo.py`.

## M26, part 3: one page for all family trips · 26 December 2026

Part 2 (Bengaluru and Vijayawada, #380) is merged; all seven days were checked on the live site.

- **`/trips`** shows the four trips as photo cards: days, main places, a "Plan this trip" button and WhatsApp. In a town with its own trip, that one comes first. In English, Telugu and Kannada; no photos in low data mode.
- **Links**: a strip near the top of every town's home page (a city with a trip links straight to it), the menu, search, Places to visit, and the journey planner, where one button replaces four. Each trip's back link now goes to this page.
- **Google and WhatsApp**: its own title, list data, sitemap entry (first town only) and share picture.
- **Fixed**: visits to the Visakhapatnam, Bengaluru and Vijayawada trips were not counted in Stats; only Hyderabad's were.
- `frontend/src/pages/trip/list.ts` is the one list to add a new trip to.
- Tests: `trips.spec.ts`, `test_seo.py`.

## M26, part 2: Bengaluru and Vijayawada trip planners · 26 December 2026

Part 1 (Visakhapatnam, #379) is merged and was checked on the live site. This adds two trips on the same shared planner.

- **`/journey/bengaluru`**, four days: Lalbagh, Tipu's palace and the science museum; Bannerghatta and ISKCON; Nandi Hills; Srirangapatna and Mysuru.
- **`/journey/vijayawada`**, three days: Durga temple, Bhavani Island and the barrage; Undavalli and Amaravati; Kondapalli fort and toys. The planner, budget and WhatsApp picture now follow the number of days.
- **Hours** from the places' own sites (Durga temple, ISKCON, science museum, Mysuru zoo, Mysore Palace), Incredible India and Karnataka Tourism, checked on 26 December 2026. The Mysore Palace and Karnataka Tourism pages could not be opened from here: their hours and prices were read through web search results, so check these two first.
- **Tickets**: science museum ₹100, Bannerghatta zoo ₹120 / ₹60, Mysore Palace ₹100 / ₹50, Mysuru zoo ₹120 / ₹60. Karnataka Tourism gives ₹120 for the palace; its own page is used. No official price was found in Vijayawada, and the page says so.
- **Sunday-only hours** (Tipu's palace) and faster, straighter driving beyond 90 km (Bengaluru to Mysuru) are new in the planner.
- **Photos** for 33 places from Wikimedia Commons, with credits. Ragigudda, Ulsoor Lake, Commercial Street, Gavi Gangadhareshwara, Gandhi Hill and Bhavani Island show a symbol.
- To check: Telugu and Kannada wording by a native reader.
- Tests: `bengaluru-vijayawada-trips.spec.ts`, `test_seo.py`.

## M26, part 1: Visakhapatnam and Araku trip planner · 26 December 2026

`/journey/visakhapatnam`, the same kind of page as Hyderabad's: Beach Road and museums, temple, zoo and hilltop, the Bheemili coast, Borra Caves and Araku.

- **One planner, a list per city.** The page is now `pages/trip/TripPlanner.tsx`; a city is a folder with its days, photos and picture. On the server the titles are in `seo.TRIPS` and the WhatsApp pictures in `logos.TRIP_CARDS`. A new city needs those, a route in `App.tsx` and an entry in `Journey.tsx`. Links to the Hyderabad page and visits saved on a phone keep working.
- **Hours** for ten places from the Government of India tourism site (Incredible India) and the district website, read on 26 December 2026. A place can be shut on any weekday (the submarine, Visakha Museum and the zoo on Mondays) and can have weekend hours (the aircraft museum).
- **Tickets**: submarine ₹40 / ₹20, aircraft museum ₹70 / ₹40, Kambalakonda ₹10 / ₹5. Travel sites give ₹70 for the submarine; the official page is used. No official price was found for the zoo, Borra Caves or the ropeway, and the page says so.
- **Photos** for 17 places from Wikimedia Commons, with credits. RK Beach, the Kali temple, VUDA Park, Victory at Sea, the coffee museum and Chaparai show a symbol.
- Map positions from OpenStreetMap, Overture Maps and Wikipedia. Kambalakonda's is approximate (across the highway from the zoo).
- To check: Telugu and Kannada wording by a native reader; hours and prices again before the summer.
- Tests: `visakhapatnam-trip.spec.ts`, `hyderabad-trip.spec.ts`, `test_seo.py`.

## Hyderabad trip planner with clock times and costs · 26 December 2026

The owner asked for a more useful and more attractive `/journey/hyderabad`.

- **A real day plan.** Each stop shows when you arrive and leave, from the time you choose for the first stop. The time at each stop is our own suggestion (only Chowmahalla's two hours is the palace's advice); − and + change it by 15 minutes. Driving, distance and free time are shown too, with a rough time to leave the city centre and get back. Start time and changed stays travel in the shared link and the WhatsApp message (`hyderabadTime.ts`).
- **Opening hours** for five places from hyderabad.telangana.gov.in, with a warning when a visit runs past them. A place shut on Friday takes no time that day. The site gives no hours for the other stops, so none are shown.
- **Tickets** from the places' own sites: Ramoji Film City from ₹1,350 / ₹950, Chowmahalla Palace ₹150 / ₹50. The budget can fill them in, and fills in transport from the driver's rate per km, counting each day's trip out from the city centre and back. ASI's site did not open here (certificate error), and travel sites disagree about Golconda and Charminar, so those prices are left out.
- **Photos** for 18 stops from Wikimedia Commons, with credits on the page. No photo in low data mode, and none where only a wrong or branded one was found.
- Read again before the summer: hours and prices were read on 26 December 2026. Telugu and Kannada wording needs a native reader.
- Tests: `hyderabad-trip.spec.ts`.

## The Android app without the health parts · 25 December 2026

Google turned the closed test of version 5 down on 24 December: health services need an organisation account and ours is a personal one. The owner chose to leave those parts out of the app. **The website is unchanged.**

- **Left out of the app:** doctors, hospitals, pharmacies, clinic tokens, blood donors, the Nipah page, health news, and every tile, menu entry, search result, map entry and saved page that leads to them. An old link to one says "This page isn't part of the app", with 112 and 108. The privacy page says it too. The editors' screens list doctors and donors throughout, so editors use the website.
- **Kept:** everything else, with emergency numbers and 108.
- **How the site knows:** the launcher marks the address it opens. The answer is kept for that one tab only, so Chrome on the same phone shows the whole website, and the mark is taken out of the address so a shared link opens the whole website too.
- **App version 1.5.0 (code 6):** no Doctors shortcut; store words without clinics and doctors.
- **Tests:** `in-app.spec.ts` opens every page as the app, for Pattikonda (English, Telugu) and Bengaluru (English, Kannada), and fails on a health word or link. It found two real faults, now fixed: hospitals in the city-wide search, and the app no longer asking for the town on its first opening.
- **Reviewers' demo site:** updated the same day. It shows what the app shows, without its clinic and editor roles.
- **Still to do:** version 6 (internal test) and the new store page are saved in Play Console since 25 December. After the rejection Google wants the owner to send changes for review by hand. Put version 6 on the closed test in place of 5 ("saved version to closed test"); phone checks; then Google's forms; then send to Google again. No database change.

## Release verification · 24 December 2026

[Phase 2](https://github.com/rajuerladinny/Mypattikonda/pull/370) and [Phases 3–5](https://github.com/rajuerladinny/Mypattikonda/pull/371) merged into main. Render confirmed e6a6584 live. All 23 pre-merge jobs passed across the two PRs. The [live association](https://mana-ooru.com/.well-known/assetlinks.json) matches Play Console’s Digital Asset Links statement for com.mana_ooru.app, including the entire SHA-256 fingerprint and URL handling relation.

### Reviewer environment and access checks

The separate free Render service started with a disposable local database and sample accounts. The startup checks covered resident, editor, merchant, clinic, association and member access, a rejected password and logout. See the [isolated service guide](https://github.com/rajuerladinny/Mypattikonda/blob/play-review-isolated/review/README.md). Keep the service branch separate from production.

Open https://mana-ooru.com/app-review from an installed test build. The entry must show the demo hostname before leaving the verified domain. Check that the role selector opens after signing in on the separate host. The demo intentionally limits external integrations. Do not claim the installed build has been tested until a device run confirms it.

### Android testing milestone · Closed with field testing deferred · 24 December 2026

Play Console setup is complete. Closed testing and physical phone checks are deferred and remain prerequisites for release. This project status change leaves all Play tracks unchanged.

Google confirmed that the private sign-in details, target audience (18 and over) and existing Data safety answers were saved. Optional partner-device testing is off. Publishing overview lists the changes as awaiting submission. No release has been sent for review.

**Deferred release checklist.** The last dashboard check showed 0 of 5 closed-testing tasks complete. Resume here when testers are available.

1. Select countries and regions, select the tester group, create the closed release, preview and confirm it, then send it to Google for review.
2. Run the physical phone checks below. Confirm deep links open in the installed app. The site association alone cannot demonstrate this.
3. Publish a closed test after setup. The dashboard showed zero opted-in closed testers and requires at least 12 continuously for 14 days before applying for production.
### Merchant pilot · M8 and M11 · Fieldwork pending

Start with one consenting grocery shop near Sowmya Sankalp, Kodigehalli. No shop has been confirmed here. Record only anonymous results in this log. Keep owner links, phone numbers and customer information out of GitHub.

| Check | What to do | Evidence to record |
| --- | --- | --- |
| Consent | Ask the owner which item, pack size, price and hours may be shown. Verify the owner before enabling stock. | Date and consent confirmed, or stop |
| Stock | Have the owner enter a real item and check its listing from a resident phone. Compare the displayed price and unit against the actual pack. | Match or mismatch, plus correction if needed |
| Request | Arrange a test request with the owner. Confirm it stays pending until accepted. Close the test request with the owner. | Observed status sequence and time to response |
| Alerts | With two consenting testers, unsubscribe one before a genuine price or availability change. Never invent a live discount. | Delivery counts, expected zero for the opted-out tester |
| Finish | Recheck the public listing, remove any temporary information and confirm whether the owner wants to continue. | Continue, pause or withdraw |

**Pricing question.** Ask each owner independently which monthly price they would actually choose for their shop. Offer free, ₹199, ₹499 or ₹999 as research options only. Record responses through each owner's private page. Review editor totals at ten distinct non-demo shops. A changed vote replaces the previous answer. Do not change billing.

**Results to date.** Real inventory and pricing counts are unverified. Automated tests do not count as pilot evidence.

## Phase 2 · Daily experience · 24 December 2026

**In progress.** The [roadmap](PRODUCT_ROADMAP.md) groups personalised home, Mana AI and neighbourhood updates under Phase 2. The pilot features exist. This pass checks how they work together on phones while Android testing continues.

Added [three Playwright cases](../frontend/e2e/phase2-phone.spec.ts) for English, Telugu and Kannada at 320 × 640 in dark mode. They check search mode and language in the URL, input focus and horizontal fit, reload, Back and Forward, and the order of home shortcuts on return. Browser CI passed. Run from frontend against the seeded test server with `npx playwright test phase2-phone.spec.ts`.

| Next in order | Evidence needed to close |
| --- | --- |
| 1 · M4 home | Run the new tests and my-ooru.spec.ts. On a small phone switch languages, reset shortcuts and open a map and correction form. Check that the keyboard leaves the submit control reachable. |
| 2 · M5 Mana AI | In each language speak a shop query and a dated market query. Compare town, date and answer with the source. Record recognition errors and time to answer. Check a missing date gives no invented price. |
| 3 · M6 alerts | On consenting test phones select different areas. Send one controlled notice, retry it and let it expire. Confirm one delivery in the matching area only. Stop alerts and confirm a new notice stays silent. |
| 4 · Android test track | Follow [Play setup](PLAY_SETUP.md). Confirm the installed Play build uses com.mana_ooru.app (#369). Play fingerprint matched the live site. Open a shared link from another app and verify the correct town and language. |

For each run record build, device, language, result and issue link here. Keep real-device checks open until observed. No public rollout is part of this pass.

## Earlier milestone snapshot · 22 December 2026

**Live through M14. M8 waits for its first real shop. M14 · Android and offline use is live, and closes after tests on real phones. M15 · Discovery and growth is live. M16 · Security and privacy review is live; a few owner checks remain. The last part of M2 · Search is in review.** The pilot uses published records and local rules. It makes no paid model calls. [Open Mana AI](https://mana-ooru.com/search?mode=mana) · [Full roadmap and acceptance criteria](PRODUCT_ROADMAP.md)

### Delivered and still open

| Milestone | Delivered | Remaining work |
| --- | --- | --- |
| M1 · Reliability | Render PostgreSQL migration, scheduled uptime and backup checks, a disposable restore drill and runtime monitoring. | Confirm alert delivery and recovery in a test channel. Monitor source freshness separately from worker health. Add admin health and cost trends and test cached and unavailable states. |
| M2 · Search | Town-scoped city search, distance filters, multilingual phrases, spelling variants, aliases, opening-hours filters and duplicate suppression. | Last part in review: names by sound across scripts, everyday words, recent searches, help when nothing is found. |
| M3 · Listing quality | Repeat-import protection, editor review queues and reversible checks for individual listing fields. | Confirm migration 0089 in production before taking any action. Review legacy CSV keys and real coverage by town. Validate the 90-day hours review period with editors. |
| M4 · Personalised home | Four ordered shortcuts, saved places, optional recent views, shared navigation, recommendations and mobile dark-mode improvements. | Check custom forms, map overlays, language switching and deep links on physical phones. |
| M5 · Mana AI | English, Telugu and Kannada pilot for shops, hospitals, crop prices and Tirumala booking guidance. Includes follow-ups, exact India dates, historical labels and prompts for unclear requests. | Check answers against live records. Measure microphone accuracy and response time on physical devices in all three languages. Verify spending controls before enabling any optional model. |

### Released · M6 Neighbourhood updates

- [x] Combine local notices, outages, road changes, clinic tokens, events and neighbourhood posts in one area feed (`/updates`).
- [x] Show the source and expiry for each update. Exclude expired and out-of-area items. Residents can report a notice.
- [x] Let residents opt in by area and unsubscribe. Tests cover duplicate suppression and no alerts after unsubscribing.
- [ ] After release, confirm a real alert on a physical phone, then the stop button. Native speakers check the Telugu and Kannada text.

### Later milestones

| Phase | Planned work |
| --- | --- |
| Location and commerce | **M7** Interactive map and route planning (released) · **M8** Local stock, comparable prices and reservations (released; needs a first shop) · **M9** Travel and pilgrimage itineraries (released) |
| Community and revenue | **M10** Civic issue reporting and participation (released) · **M11** Merchant tools and pricing trials (released; needs 10 price answers) · **M12** Aggregate insights and city onboarding (released; needs native speakers) |
| Quality and distribution | **M13** Performance budgets and low-data mode · **M14** Android and offline improvements · **M15** Multilingual discovery and sharing (released) · **M16** Security and privacy review |

## Phases 3–5 · Pilot checks · 24 December 2026

These checks use test data. They do not count as participation or Play approval.

| Phase | Added in this change | Next evidence |
| --- | --- | --- |
| 3 · Commerce (M8) | Two phones watch a product. One unsubscribes twice. The other should receive one alert when the item returns at the target price. | With a consenting shop, confirm a price and pack size, update stock and verify that a request stays pending until the merchant accepts it. |
| 4 · Merchant tools (M11) | Test the transition from nine to ten distinct shops. A revised vote replaces the previous answer and a demo shop adds no vote. | Check aggregate results after ten real responses. Review the free, ₹199, ₹499 and ₹999 options before changing prices. No billing changes. |
| 5 · Android (M14) | Reject malformed signing lists, including an object with a fingerprint as its key. Local package and version 5 checks passed against previous code 4. Four malformed and two valid examples passed locally. | Play association matched. Test fresh install, upgrade, offline use and denied permissions on real phones. |

Run from backend with `pytest tests/test_stock_alerts.py tests/test_owner_plan.py tests/test_android_release.py`. Pre-merge CI passed. Record test results separately from real pilot observations. Keep phone numbers, owner keys and notification endpoints out of this log.

## 22 December 2026 · Hyderabad planner merged in #321

- Visit tracking in review. Check nearby once to suggest selected stops for the current day within 300 m (accuracy ≤100 m). Only user-confirmed stop names persist by start date on this browser, with undo and trip clearing. Undated trips share one checklist. Validate on real devices and at entrances before relying on proximity.
- M9 extension at `/journey?trip=hyderabad`. The four-day plan covers the city and lake, Sanghi and Ramoji, the Yadadri circuit, and Old City shopping. Optional stops and date choices travel in the shared link. Cab inputs stay out of it.
- [Chowmahalla visitor information](https://www.chowmahalla.in/visit/) lists Friday closure. [Ramoji Film City](https://www.ramojifilmcity.com/) links to current admission information. Checked 22 December 2026. No live admission, fares or travel times are promised.
- Tests cover edits, invalid plans falling back to defaults, share links, calendar warnings, cab arithmetic and multilingual phone layouts. Physical phone and native-language review remain open.
- Four locally served Commons photos with attribution and licence links, an on-demand Leaflet map (OpenStreetMap tiles), Google Maps directions per leg and a private four-day budget. Map points are approximate. Dotted lines show sequence only. Driving estimates use straight-line distance × 1.35 at 20 or 35 km/h, rounded to five minutes with a five-minute minimum. Validate pins and timing in the field before relying on them. No GPS or financial data is sent to the map provider.

## Sending the app to Google Play from GitHub · 23 December 2026

M25, part 2. The owner's few one-time jobs are in [PLAY_SETUP.md](PLAY_SETUP.md); the rest runs from Actions → Android release.

- `android/play_setup.sh`, run by the owner in Google Cloud Shell, makes the upload key and a Google helper account that only this repository's `main` branch can use. No Google key is stored.
- `android/play_upload.py` sends a signed version to the internal or closed test, sends the store page in three languages, and prints Google's signing certificate. It has no way to make the app public.
- Not yet run against the real Google Play: that needs the owner's part first.
- The app's Play ID is `com.mana_ooru.app`, after our own address mana-ooru.com. Play Console refused `com.manaooru.app` as already in use.

## Posting rules, and hiding a person's posts · 23 December 2026

Google asks this of every app where people post. It works on the website and in the app.

- **Rules first.** The first time a phone sends something others will see, it shows four short rules (English, Telugu, Kannada). "Not now" sends nothing and keeps what was typed. The check sits in `request()` (`frontend/src/api.ts`, list of paths in `components/posting.ts`), so every form gets it. **A new kind of post must be added to that list.** Raise `VERSION` there when the rules change.
- **Hide this person's posts**, beside "Report", on the board, jobs, property, stories, wishes, questions, answers, memories, contest photos, reviews and the members' space. Undo is on the spot and on /delete-my-data. The list stays on the phone.
- **Who wrote what is not given away.** The server sends a one-way tag (`author_tag` in `backend/app/security.py`). Private numbers get a different tag for each kind of post, and a post without a name is never tied to one with a name. Then the button says "Hide this post", except for questions and answers, which group by phone.
- Questions and answers now keep a keyed hash of the phone's random id (`sender_hash`, migration 0116), wiped after a year.
- **Report** now also covers memories, contest photos, reviews and members' posts (members only).
- **Fixed:** in Admin → Reported by visitors, "Publish" and "Delete" acted on a *job* with the same number when the report was about a story, wish, question, answer, property or notice. They now act on the reported post, and "Take down" can be undone.

## The Android app, ready for the Play Store · 23 December 2026

- M25, part 1. The app now speaks for every town. Its icon is the Mana Ooru pin, not Pattikonda's tomato, and the long-press shortcuts are Shops, Doctors, Buses and This week, in the town the phone remembers. Version 1.4.0 (5).
- **The first opening asks "Which is your town?"** in three languages (`FirstTown.tsx`). One tap and the app opens there from then on. Website visitors are not asked.
- Store page in English, Telugu and Kannada in `android/store/`, with an icon, a banner and phone pictures of real pages. It names only published towns, and only what they really have: no market prices or bus times yet.
- Answers for Play Console in `docs/ANDROID_APP.md`, from what the code keeps (`retention_people.py`). They replace an old walkthrough that said no location is sent, which is not true ("I'm here").
- A manual "Android release" workflow builds the signed file from GitHub's secrets. It uploads nothing.
- **Still to build before Google's review:** people must agree to the posting rules before they post, and be able to hide one person's posts. Reporting and the editors' check are there already.
- "Not in Bengaluru? Find my town" is now in Kannada too.
- Tests: `first-town.spec.ts`, `bengaluru.spec.ts`, `LinksTest.java`. No migration. The Telugu and Kannada store text still needs a native reader.

## Do people come back? · 23 December 2026

- M24, part 4, the last part. Admin → Stats has a new box, "Do people come back?" (`app/come_back.py`): the share of visits by people who had been here before, week by week, with how often "This week" was opened, sent on or copied, how many phones get the Sunday message, and how often alerts were tapped.
- **It answers by comparing full weeks.** Up to four weeks before are set against the weeks from 28 December 2026. The first answer can come on 11 January 2027. It needs two full weeks and 100 visits on each side, and names a change only when it is bigger than chance would easily give. A town with no counts from before says so.
- **Totals only.** A tap on an alert adds one for that town, day and page (`POST /api/stats/alert`, sent by `public/sw.js`), never which phone. The privacy page says so. Visits are counted once a day per phone, so one person on three days counts three times.
- Tests: `test_come_back.py`, `come-back.spec.ts`. No migration.

## Real events, from the organisers' own pages · 23 December 2026

- M24, part 3. `app/official_events.py` holds events read on the organiser's own page. Each is added once as a draft (Admin → Events) with a link to that page; an editor compares the dates and publishes. One deleted stays deleted, and one already over is never added.
- **First three, all Bengaluru:** BLR Hubba (15 to 24 January 2027), Mahadevpura Rasthe Hubba (23 January) and Aero India (8 to 12 February).
- **None yet for the Andhra towns.** On 23 December the Mantralayam, Nandyal and Ministry of Tourism pages had no 2027 dates for our area. Srisailam's opened blank here, and Kurnool's, Anantapur's and Visakhapatnam's district sites refuse our connection. Travel sites only guess from earlier years, so nothing was added. Numaish (Hyderabad) and Visakha Utsav were found only in news reports.
- An event of several days now shows its last day, stays under "today" while it is on, and reads "until Sun 24 Jan" in "This week" once it has begun. Visitors get a link to the organiser's page. Editors have a "Where to look" list and can add a link to an event of their own.
- Tests: `test_official_events.py`, `events-days.spec.ts`. No migration.

## One message on Sunday evening · 23 December 2026

- M24, part 2. A phone can choose "Your week in town" on the Alerts page, or with one tap on "This week". On Sunday from 6 pm it gets one message about the week ahead (`auto_alerts.send_week`): last dates, rain or very hot days, special days, holidays, events and new notices, whatever fits in 180 characters.
- **Nobody gets it without choosing it,** and a week with nothing in it that needs attention sends nothing. Ordinary weather, an old open-ended notice, prices and the scam alert don't count.
- The tap opens next week's page, so that page is written on Sunday evening in a town where the message goes out, and on Monday at 5 am elsewhere. If an editor hid that week or has an unpublished draft of it, no message goes out.
- Tests: `test_week_page.py`, `this-week.spec.ts`. No migration.

## "This week" writes itself · 23 December 2026

- M24, part 1. Every town's `/this-week` was empty, because it waited for an editor each Monday. Now the site writes it (`app/week_page.py`) from 5 am on Monday in each published town, and builds it again every hour until Sunday, so a notice taken down leaves it and the forecast stays fresh.
- **In it, only when there is something to say:** last dates up to the Sunday after, the week's weather (MET Norway, never from an old copy), Ekadashi, Purnima and Amavasya once an admin has switched the panchangam on, published holidays, events, notices, prices and jobs, and the scam alert of the week. A week with only the scam alert gets no page.
- **Editors stay in charge** (Admin → Weekly digest): Unpublish hides the week, and saving your own text ends the site's writing for that week. Migration 0115 adds `weekly_digests.by_site`; no existing row changes.
- The home page has a "This week in …" row while there is a page. It runs with the other timed jobs (`MORNING_PUSH`), with no new service.
- Tests: `test_week_page.py`, `this-week.spec.ts`. The Telugu and Kannada lines need a native reader.

## Hyderabad made ready to publish · 23 December 2026

- M23, part 3. Released (#361). The city stays a draft: the owner publishes it in Admin → Mana Ooru towns.
- **The list** was rebuilt with OpenStreetMap beside Overture: 40,253 → 47,178 places, now with 90 railway and metro stations, bus stations, petrol bunks, police stations, post offices, cinemas and apartments. Metro stations still being built are left out. Also left out: 782 entries of firms that come to your home, 328 of hospitals' doctors listed one by one, 607 pinned to the middle of an area and not to where they are (one exact spot shared by six or more unrelated places), closed banks, repeats, and about 65 looked at by hand (`left-out.json`: branches in other cities, places marked closed). The centre-point and doctor rules are for a list this big only (`town_tidy.CITIES`).
- **Real areas.** Ward numbers, survey numbers, single housing projects and firms are no longer offered as areas (`city_import.real_areas`); KPHB's "Phase 3" now says so. A street counts as a place's area only when it is an area's name. 229 areas have their own page (was 211). A sheet for a Telugu reader is made from `docs/telugu-review/hyderabad.csv`.
- **An entry in two categories stopped a fresh start.** A pharmacy "opposite the post office" came in twice and the database refused it. The import keeps the first, and a test checks every city file.
- **Details** (`app/town_hyderabad.py`): PIN and STD codes, the Collectorate, GHMC and electricity head offices, the General Post Office and two universities from hyderabad.telangana.gov.in. Five phone numbers wait as drafts for a call. Its list of police stations is older than the December 2025 change of police limits, so it isn't used. The page to report a local problem says GHMC does not cover the areas of the new Cyberabad and Malkajgiri corporations.
- **1,579 bank branches of 46 banks** from RBI's list (`data/banks/hyderabad.json`). The Banks page shows 60 and then "Show more"; search looks at every word on the card ("sbi kukatpally").
- **Places to visit:** Qutb Shahi Tombs and Paigah Tombs added, and all ten now have a map position (OpenStreetMap or Overture). A sight added earlier without a map position now gets the one listed in the code, so near ones come first.
- Tests: `test_town_hyderabad.py`, `test_town_tidy.py`, `hyderabad-banks.spec.ts`.

## Visakhapatnam made ready to publish · 23 December 2026

- M23, part 2. Released (#358). #356 added five of the same sights at the same time; the two lists are joined, and a test stops a town being listed twice. The city stays a draft: the owner publishes it in Admin → Mana Ooru towns.
- **The list** was rebuilt with OpenStreetMap beside Overture: 5,342 → 7,781 places, now with petrol bunks, post offices, police stations, cinemas, apartments and stops. Thirteen entries were looked at by hand and left out (`left-out.json`): shops in Kakinada and Vizianagaram, resorts in Araku, and names that are not names. A "street" that is really a whole address, some with a phone number, is replaced by the nearest area.
- **Area names.** Seven well-known areas take their Telugu name from the district's Telugu website (`names-te.json`), and "Sector 10" shows its number right. 74 areas have their own page (was 62). A sheet for a Telugu reader is made from `docs/telugu-review/visakhapatnam.csv`.
- **Details** (`app/town_visakhapatnam.py`): PIN and STD codes, the Collectorate, police commissioner's office, King George Hospital, two post offices, the electricity office and the tourist bureau from visakhapatnam.ap.gov.in, and 372 bank branches from RBI's list. Six phone numbers wait as drafts for a call. The district website lists no police stations, so those come from the map only.
- **Places to visit:** 19, from the district website and Wikipedia. Beaches, museums and parks have their own kind, "Museums, parks and sightseeing", so they show on the Visit page. No photos yet: Wikimedia Commons was refusing downloads that day.
- Two names joined by ";" on the map now show the first one, in every town. A long district name no longer breaks in two on "at a glance".
- Tests: `test_town_visakhapatnam.py`, `test_city_refresh.py`, `test_town_tidy.py`.

## Categories in one row in every town · 23 December 2026

- On phones, the "Around you" categories on the home page of the towns and cities outside Bengaluru wrapped over many lines. They are now one row to swipe, as in Bengaluru and on the Shops page. Computers keep the wrapped rows.
- Test: `hyderabad.spec.ts`.

## Vijayawada made ready to publish · 23 December 2026

- M23, part 1. Released (#355). The city stays a draft: the owner publishes it in Admin → Mana Ooru towns.
- **The list** was rebuilt with OpenStreetMap beside Overture: 4,097 → 6,878 places, now with petrol bunks, post offices, police stations, cinemas, stops and places of worship. Left out: firms that only visit homes (Urban Company), names that say nothing ("Shop"), banks merged into others, and 50 entries looked at by hand (`data/places/city/left-out.json`, with reasons). The same rules reach the six small towns at their next monthly refresh.
- **Area names.** Fourteen well-known areas (Labbipet, Gunadala, Bhavanipuram, Governorpet…) take their Telugu name from the NTR district's Telugu website (`names-te.json`). Two pins of one area no longer lose the Telugu name. Area pages: 28 → 54. For 36 more areas, `docs/telugu-review/vijayawada.csv` has our suggestion only; it isn't on the site.
- **Details** (`app/town_vijayawada.py`): PIN and STD codes, Collectorate, corporation, police commissioner's office, 12 police stations and a government hospital from ntr.ap.gov.in, and 214 bank branches from RBI's list. The 15 phone numbers are drafts until someone calls.
- **Places to visit:** 13, from Wikipedia and the district website, with six Wikimedia Commons photos.
- Long codes get a full-width card in the directory, and "Restaurants" no longer breaks in two on area pages. In every town, a kind of place the map list already has is no longer shown as "still being collected".
- Tests: `test_town_vijayawada.py`, `test_town_tidy.py`, `test_city_refresh.py`.

## Many visitors at the same moment · 23 December 2026

- Released (#351).
- **What happened.** Twelve live pages opened together just after a release, and 15 requests failed after 30 seconds. The database was half busy and the server a third: nothing was too small. The site had locked itself up. Every request held a database connection until it was finished and needed a free worker to finish; all 40 workers were waiting for one of the 15 connections.
- **Ten requests use the database at a time** (`app/crowd.py`, `OneLine`), fewer than there are connections. The rest wait in line without holding anything; after 20 seconds the answer is "busy, try again shortly". The health check and files don't wait. A photo sent over a slow line joins the line once it has arrived.
- **One answer for everybody** (`SharedAnswers`). Public pages and lists are worked out and compressed once and given to all who ask within 15 seconds. Anything about one phone, owner, member or editor is never shared. Saving something clears them, so an editor sees a change at once.
- **A new server prepares each town's home page before visitors are sent to it**, for 25 seconds at most. The old one serves meanwhile.
- Tests: `test_crowd.py`; one test locks up without the line. See the pull request for the measurements.

## Shop owners: hours by buttons, enquiries, progress list · 23 December 2026

- M22, part 2. Released (#350).
- The owner's page takes opening hours by tapping days and choosing times, with a lunch break and different days, as the temple form does (`components/HoursBlocks.tsx`, shared by both). "Open now" then works for these shops. Hours typed in words earlier stay until the owner changes them. Two openings at the same time are refused; a closing time after midnight is pointed out.
- What the owner sent and is still waiting is filled in when they come back, so sending one more thing no longer drops the first.
- Once the page is live, the owner is asked once whether they want enquiries. After a yes, the next step is the phone alert, and one test alert comes at once so they see that it works.
- Admin → Pilot → "How the shops are doing": invited, owners, on the site, got an enquiry, answered the price question; and for each shop the one thing to do next. The price question is a total only, as the owner was told.
- Admin → Stats → Found on Google says since when it counts: it began on 22 December, so pages read before that are missing from it.
- Migration 0114: `places.enquiries_asked_on` and `places.first_enquiry_on` (kept when the enquiry is deleted). New address: `/api/admin/owner-progress`.
- Tests: `test_map_claims.py`, `test_stock_alerts.py`, `e2e/your-shop.spec.ts`.

## First real shops: from the call to a live page · 23 December 2026

- M22, part 1. Released (#349).
- Admin → Pilot → "I called: approve": the editor writes the phone number and hours the owner gives on the call, and the shop's page goes on the site at once. With nothing written, it stays hidden until the owner sends details, as before. The number the owner claimed with is shown to customers only when the editor writes it in.
- The owner's private link has a WhatsApp button with a ready message in the town's language and English, to the number that was called. A lost link can be replaced from the Approved list.
- Before the page is live, the owner's page shows three steps (phone, hours, photo) and says whether something is being checked. Offers, plans, enquiries and the other details open once it is live. "Published profile" shows only for a live page.
- Hours an editor typed now show on the owner's page. When the owner's own hours are approved, they also replace the times behind "open now".
- No new table or address. Tests: `test_map_claims.py`, `e2e/your-shop.spec.ts`.

## Timings from temples and clinics · 23 December 2026

- M21, part 3. Released (#348).
- `/send-timings/<place>` is a short form for a temple, church, mosque or clinic: days, opening and closing times (twice a day if needed), a note, and a number to call. A clinic also gives the doctor's name and speciality, and ticks that the doctor agrees. `/send-timings` finds the place by name; the Temples and Doctors pages link to it.
- Admin → Timings has a WhatsApp message with the form's link for each place without timings, and the answers that wait. The editor calls, corrects the times if needed, and approves. A place of worship gets its page and hours ("Told to us by the people who run it"); a doctor joins the Doctors page. Admin → Today shows how many wait.
- The number is encrypted, seen only by editors, and deleted as soon as they decide (after a year if nobody does). It is part of "Delete my data". Table `timing_reports`, migration 0113.
- Places of worship can no longer be "claimed" as a business. A place with a page hides its map entry only when it is the same spot, since a town has several places with the same name.
- Laboratories, and Kodigehalli's own lists, are not covered.
- Tests: `test_send_timings.py`, `e2e/send-timings.spec.ts`.

## Bus times: help from residents · 23 December 2026

- M21, part 2. Released (#347).
- Admin → Bus routes lists the bus times residents sent that still wait for three phones to agree: the place, the time, how many phones, and the last day. An editor who has checked one adds it at once (it keeps the mark "Reported by residents") or removes it. Admin → Today shows how many wait.
- Notice for the bus stand: two on an A4 sheet, in Telugu and English, with a QR code. It opens the Buses page with the "Know a bus time?" form first (`/buses?tell=1`).
- Only counts are shown, never who sent a time. No new table.
- Tests: `test_autofill.py`, `e2e/bus-help.spec.ts`.

## Bus times of a whole board · 23 December 2026

- M21, part 1. Released (#346).
- Admin → Bus routes → Type a whole board: an editor looks at a photo of the bus stand's timetable, types the places and their times, checks how they were read, and publishes. The photo is only shown on the editor's phone; it is never uploaded.
- The check points out times that go backwards (often a missing "pm"), a bus written twice, words that were not understood, and places that are new or look misspelt. Only a checked text can be published.
- Publishing creates the routes, replaces the times of the places typed, and leaves the others as they are.
- Each route keeps where its times came from (board, enquiry counter or operator; `bus_routes.times_source`, migration 0112) and the day they were read. Both show on the route's page. Times typed later in Timetable no longer carry that source.
- Fixed: "Add route" started every town's route from Pattikonda, and editing a route's details cleared its last-checked date.
- Fixed (Bengaluru map): when the list of confirmed apartments arrived just as the page redrew its list, the list measured from Sowmya Sankalp although another apartment was chosen above it.
- Tests: `test_buses.py`, `e2e/bus-board.spec.ts`, `e2e/bengaluru.spec.ts`.

## Keeping track of invited shops · 23 December 2026

- M20, part 3, second half. Released (#345).
- Admin → Invite owners: an editor marks a shop as invited, not interested or closed. Marked shops move out of the list into their own view, and each mark can be undone. A closed shop leaves the site (the same `gone_on` as before) and comes back when the mark is taken away, unless residents had reported it gone.
- A count for the town: shops invited, visits from messages and from cards, owners who asked for their page. Visits are kept as a total per day (`promo_stats`, kind "invite"), not per shop or person. A visit counts once per browser session, and not in a tab signed in to the editor.
- New table `owner_invites` (migration 0111): the place's id, the mark and its date. Nothing about the owner.
- Tests: `test_map_claims.py`, `e2e/invite-owners.spec.ts`.

## Inviting shop owners · 23 December 2026

- M20, part 3, first half. Released (#343).
- Admin → Invite owners (Pattikonda, Adoni, Guntakal, Gooty, Kurnool, Anantapur and the other towns with a map list; not Bengaluru): choose an area and a kind of shop, then send a WhatsApp message in Telugu and English, or print cards, eight to an A4 sheet. Both open that shop's own "Is this yours?" page.
- The site sends nothing and stores nothing about who was invited. WhatsApp opens without a number, and the editor chooses the person. Banks, temples and public offices, places already asked for and places that have their own page are left out.
- Links carry `?from=whatsapp` or `?from=card`, for the count that comes next.
- The Telugu on the card, the message and the screen is to be checked by a native speaker.
- Tests: `test_map_claims.py`, `e2e/invite-owners.spec.ts`.

## Bengaluru's Services and Cinemas pages · 23 December 2026

- Released (#344). Opened straight from a link, both pages showed "Something went wrong" in Bengaluru: Services since #338, Cinemas since #342 (both the same day). They used the area lists without loading them first (`withArea` in `routes.tsx`).
- `e2e/bengaluru-pages.spec.ts` opens Bengaluru's main pages from a link; until now only Pattikonda's were opened that way.

## Petrol bunks, post offices, police stations and cinemas · 23 December 2026

- M20, part 2. Released (#342).
- Pattikonda, Adoni, Guntakal, Gooty, Kurnool and Anantapur: 184 more places from the open map. Petrol bunks (and CNG stations), post offices and police stations are on the Services page, cinemas on the Cinemas page, all found by the town's search. The Emergency page links to the police stations. Bengaluru's pages are unchanged.
- `scripts/town_civic.py` picks them from the same OpenStreetMap and Overture data as the rest of the lists, also at each rebuild. A place counts only when its name says what it is (no paint shop as a petrol bunk, no police quarters as a station), and repeats are kept once.
- The Cinemas page says that show times are not added yet and that some cinemas may have closed. Post offices and police stations can't be claimed by an owner. Places that are not on the open map (Pattikonda's post office, for one) are still missing.
- The headings "Next door", "Short walk" and "Auto ride" are in Telugu on Telugu pages (to be checked by a native speaker).
- Tests: `test_town_civic.py`, `test_city.py`, `e2e/town-petrol-police-cinemas.spec.ts`.

## Temples and bus stands from the open map · 23 December 2026

- M20, part 1. Released (#341).
- The Temples and Buses pages of Pattikonda, Adoni, Guntakal, Gooty, Kurnool and Anantapur list the town's places of worship, and its bus stands, bus stops and railway stations, with distance and a map link. Bengaluru's pages are unchanged.
- Where no bus time is published, the Buses page says so and opens with the stands and stations instead of an empty timetable. The menus link to it again. Darshan and prayer times show only where we have them.
- The lists were tidied first (`scripts/town_tidy.py`, also run at each rebuild of these six lists): the kind follows the name, dargahs have their own label, entries that are not a place of worship or a stop are out, repeats are out, and railway stations come from OpenStreetMap only because Overture's were often repeated or misplaced.
- Search engines get the same lists, by kind (`area_places.town_kinds`).
- Tests: `test_town_tidy.py`, `test_city.py`, `e2e/town-temples-buses.spec.ts`.

## Pages open faster on slow phones · 23 December 2026

- M19, part 4. Released (#340).
- A town's home page used to ask the server about 32 separate questions after its code had loaded. The server now writes the small answers into the page (`backend/app/page_data.py`, read by `frontend/src/pageData.ts`), so 9 are left, all for parts further down.
- Buttons for empty pages no longer show for a moment and then disappear, and the page no longer jumps while it loads.
- Left out of the page on purpose: anything with people's names or phone numbers (property, posts), and answers over 6 KB.
- The answers are kept for a minute for each town, and worked out again as soon as anything is saved. A saved copy of a page shows its answers at once and asks again when they are old.
- The first photo of each town's home page starts loading with the page. The map's code (37 KB) no longer comes with home pages that have no map. A small town's list of places waits until the reader scrolls, however slow the line is.
- Measured on one computer, as a slow phone (1.6 Mbit/s, 4 times slower processor): see the pull request for before and after.
- Tests: `test_page_data.py`, `e2e/opening.spec.ts`. A browser test that gives its own answer for one of these addresses calls `askForEverything` first.

Earlier entries describe the status at the time of each change. Use the summary above for current priorities.

## "Is this your shop?" on each map place · 23 December 2026

- M19, part 3. Released in #339. Migration 0110 (`place_claims.ref_id`; `place_id` may be empty while a claim on a map place waits).
- Every map place in the towns has a small link: "Is this your shop?" (or "Is this yours?"). It opens `/your-shop/<id>`: what the owner can add, then name and mobile number. Banks, temples, parks and government schools and hospitals have no link, and the server refuses a claim on them. Bengaluru's lists stay as they are.
- The editor sees the claim in Admin → Pilot (and on the Today list), calls the person, and approves. That makes a hidden page for the place and a private owner link, shown once.
- On the private page the owner adds phone, hours and up to five photos, after saying they may share them. The page and each photo go on the site only when an editor approves them in Admin → Shop owners. The owner can take a photo back.
- A place with a page of its own is not repeated in the map list.
- New listing categories, so every kind on the map can have a page: "Hardware, paint and home goods" and "Tailors, laundry and repairs".
- [ ] Native speakers: check the new Telugu and Kannada text on the claim page, the photo box and the two category names.

## Doctors, schools and services from each town's map · 23 December 2026

- M19, part 2. Released in #338. These three pages were empty or nearly so in six towns. They now list the town's open map places under the ones added here, nearest first, with a map link; the start point can be changed.
- Doctors: hospitals and clinics with buttons by type (clinic, dentist, lab, physiotherapy), then pharmacies. Until a town has a doctor's entry, the page is titled "Hospitals, clinics and pharmacies" and says that names and timings are not added yet, and to call 108 in an emergency.
- Education: schools, colleges, preschools and tuition, each in its own list; a kind the town's map lacks is left out.
- Services: banks, salons, mechanics, repairs, gyms and pets in one list with a button for each. Kinds with nothing yet (post offices, MeeSeva, ration shops) share one line instead of a heading each. "Open now" leaves the map list out: it has no hours.
- Places on the pages: Kurnool 871, Anantapur 747, Adoni 171, Guntakal 122, Gooty 41, Pattikonda 31. The menus, sitemap and the copy search engines read follow. Bengaluru keeps its Kodigehalli lists.
- [ ] Native speakers: check the Telugu names of the kinds of services.

## Shops page: each town's own shops · 23 December 2026

- M19, part 1. Released in #337. The Shops page was empty in six of the seven towns, though each town has a list from OpenStreetMap and Overture. It now shows that list: shops, places to eat and places to stay, by kind, nearest first, with a map link. Schools, clinics, banks and salons are left out.
- In the lists: Kurnool 377, Anantapur 250, Adoni 55, Guntakal 54, Gooty 21, Pattikonda 2. Shops that owners and editors added come first and are not repeated. Bengaluru keeps its Kodigehalli lists.
- Distances start at the town's centre; an area or the phone's position can be chosen, as on the home page. A small town is listed to its edge (10 km); a big city still 5 km at a time.
- "Open now" and "Editor-verified only" leave the map list out: it has no hours and nobody has checked it.
- The Shops link is back in the menus and the sitemap, and the copy search engines read has the same shops in English and Telugu.
- Fixed: "Shop missing? Add it" led to a page without a form outside Bengaluru. It now opens "Add a shop or service".
- [ ] Native speakers: check the Telugu names of the kinds of shops.

## Empty pages leave the menus · 23 December 2026

- M18, part 5. Released in #336. The footer listed every page in every town, so in Kurnool most of its links led to an empty page.
- The menus, home shortcuts, quick tiles and footer now leave out a page while the town has nothing on it. The link comes back by itself with the first published entry. Every page still opens from a link or a search.
- Pages people can post on (questions, lost and found, property, jobs, events, bus times, local issues, wishes) move to "Be the first to post" in the footer while empty. "Missing person" and "Blood donors" always stay in place.
- "My Ooru" shortcuts also offer Temples, Schemes and Emergency, so a town with little in it can still fill its four.
- The menus and the sitemap use one check (page_facts.filled), so they cannot disagree.
- Two pages with content were missing from menus: Bengaluru's Doctors (Kodigehalli's list) and Buses (trip planner). Both are back. "All areas", the full map list of a town, is now in the footer.
- [ ] Native speakers: check "మొదట మీరే రాయండి", "ಮೊದಲು ನೀವೇ ಬರೆಯಿರಿ" and "ದೇವಾಲಯಗಳು" with the town's name.

## Last dates from official pages · 23 December 2026

- M18, part 3. The Last dates page was empty in every town. Nine current last dates, each read on its official page, are added once as drafts (last_dates.py): late income tax return, five scholarships on the National Scholarship Portal, CUET (PG), JEE (Main) second session and APRCET.
- Nothing shows until an editor opens the official page and presses "Checked: publish". A deleted one does not come back, and a date already past is never added.
- Last dates for all of India now hold Kannada as well as Telugu (migration 0109), so Bengaluru never shows a Telugu title.
- Left out: the National Means-cum-Merit Scholarship (schools' verification closed on 30 November). Not readable from here: Karnataka's exam site, the AP police recruitment and APPSC sites.

## Emergency numbers in every town · 23 December 2026

- M18, part 1. Only Pattikonda had 112, 108, 100 and 101 on its Emergency page. Now every town has them, with the women's, children's and cyber crime helplines, and a new town gets them the moment it is added (town_data.seed_emergency). A number an editor has hidden stays hidden.
- The four emergency buttons are part of the page itself, so they show before the list loads and when it can't.
- The Emergency page is now in Kannada for Bengaluru. A native speaker should check it.
- The town checklist in Admin counts only the town's own numbers (hospital, police, municipality), because the national ones are now always there.
- The copy of the page that search engines read has the numbers in Bengaluru too, in English and Kannada.
- The electricity line 1912 stays Pattikonda's: each town's power company needs a check first.

## Anantapur, Guntakal and Gooty: codes, offices and banks · 23 December 2026

- The same as Kurnool, from the Anantapur district's own website and RBI's list (app/town_anantapur.py). Phone codes 08554 (Anantapur) and 08552 (Guntakal, Gooty), PIN codes, and bank branches: 86 in Anantapur, 24 in Guntakal, 8 in Gooty.
- Nine offices, police stations and the government hospital in Anantapur, and Guntakal's municipal office. The website gives no address for any office in Gooty.
- Drafts waiting in Admin → Numbers for a call: 12 in Anantapur, 1 in Guntakal, 1 in Gooty. 22 bank codes are drafts, mostly co-operative and grameena banks that RBI lists under another bank's name.
- Still missing: police stations and hospitals of Guntakal and Gooty (the police website did not open), and MeeSeva centres, ward secretariats and post offices in all three.
- "Still being collected" no longer lists banks in a town whose branches are shown.

## Kurnool's codes, offices and banks · 23 December 2026

- Kurnool had only its district and state. It now has its phone code (08518), four PIN codes, eight offices, police stations and the government hospital with addresses, from the district's own website, and 105 bank branches from RBI's list (app/town_kurnool.py).
- Thirteen office and police numbers wait as drafts in Admin → Numbers: call each one, then publish it. Officers' names and mobile numbers are left out. Fifteen bank codes that need checking at the branch are drafts too. Bank phone numbers are not copied.
- Still missing: MeeSeva and Aadhaar centres, ward secretariats, ration shops and a confirmed post office.
- Public offices can no longer be claimed as someone's business, and their pages lead back to the directory.

## Fuller pages, and fewer empty ones · 22 December 2026

- M17 part 2, step 4. Released in #330. The server's first version of a page now carries information the site already had: the week's Rahu kalam, sunrise and sunset; trains; last dates; PIN and STD codes with the offices of a town; the steps, papers and tips of a guide; each stop of a trip with its distance; other branches near a bank. Nothing new was written or made up (app/page_facts.py).
- Pages with nothing in them yet (trains, last dates, rentals, home services, an empty board, a bus route without times) wait outside the sitemap and join it by themselves. So do pages that are only a form or a tool. They all still open.
- On a six-town test copy the sitemaps went from 1,476 to 1,264 addresses, and listed pages under 60 words from 228 to about 30 in English.
- "Going to Mantralayam?" is about stopping in Pattikonda, but five other towns offered it too. Now only Pattikonda does.

## Titles that fit in search results · 22 December 2026

- M17 part 2, step 3. Released in #329. About 60 characters of a title are shown in a search result. On a six-town test copy more than half of the titles were longer. Telugu letters count as one and a half: measured in a browser, they are that much wider.
- A long title now gives up its least useful words: the site's name first (results show it above the title anyway), then the name in the other language, then the last items of a list (app/titles.py). Town names and IFSC codes stay.
- Pages that are the same in every town no longer carry a town's name in the title. Each town's 90s and home services pages now name the town.
- A link shared on WhatsApp keeps the full title in both languages.
- The app replaced the server's title with its own once it had loaded, so search engines saw two titles for a page. The first page opened now keeps the server's.

## One main copy of pages shared by towns · 22 December 2026

- M17 part 2, step 2. Released in #328. Schemes, how-to guides, places to visit and eight general pages (Tirumala, Nipah advice, privacy and so on) have the same text in every Andhra town, so search engines saw up to six copies of each.
- Every copy still opens in its town. Search engines are told which one is the main copy, and only that one is in the sitemaps (app/main_copy.py). A place's main copy is in the town nearest to it; the rest are Pattikonda's.
- A copy counts only while its text is the same: when an editor changes a town's page, it becomes its own page again within ten minutes. Buses, shops, prices, trips, notices and section lists differ by town and stay separate.
- The main copy is named in a response header, not in the page: phones share the address written in the page, and that stays in the reader's own town.
- The page totals in "Found on Google" go down, because copies are no longer counted.

## Pages connected by links · 22 December 2026

- M17 part 2, step 1. Released in #327. Read as plain pages, 792 of 937 English pages on a six-town test copy could be found only through the sitemap; no other page led to them.
- Each town's home page now links, in the text search engines read first, to every section that has something in it. The visit page links to the suggested trips, and the directory to places without a section of their own.
- Bengaluru, Kurnool and Anantapur show up to twelve well-known areas and "All areas, A to Z" low on the home page. The home page never waits for the area list to be made.
- A Telugu home page now leads to the other towns' Telugu pages.
- A test follows the links from the home page and fails if any page in the sitemap can't be reached. The new Telugu and Kannada words need a native speaker's check.

## "Weak signal" on a good connection · 22 December 2026

- The Bengaluru map page showed "Weak signal" with full signal: the list of categories took 28 seconds, so the phone fell back to its saved copy. The database repeated the count for every category and read every imported draft thousands of times.
- The published places are now counted once, with an index of published places only (migration 0100). On a test copy with 20,000 drafts: 11.4 seconds before, 0.014 after. A test fails if the count reads the drafts again.

## Tirumala · 20 December 2026

- Added a home link and Vaikunta Ekadasi guide on `/tirumala` in English, Telugu and Kannada for 20–29 December 2026 IST. Regular entry advice returns on 30 December.
- [TTD festival notice](https://news.tirumala.org/elaborate-arrangements-in-offing-for-vaikuntha-dwara-darshanams-eo/) covers token dates, reporting slots and planned attendance. [Daily queue reports](https://news.tirumala.org/category/darshan/) and [temple rules](https://www.tirumala.org/Dos_Donot.aspx) open directly on TTD. No wait time is cached or inferred.
- Verified the frontend build, phone layouts in all three languages, English desktop and the IST boundaries in `e2e/dwara.spec.ts`.

## Bengaluru launch · 20 December 2026

| Priority | Change | How to check |
| --- | --- | --- |
| P0 | Local listings and editor-verified results have separate counts and labels. An unavailable verification service is distinct from zero matches. | Open Schools and switch between 1, 3 and 5 km. |
| P0 | The map tour is opt-in. The homepage retains its one-time introduction. | Open the pilot from Home, then use More options → Take a tour. |
| P0 | The Bengaluru homepage identifies the Kodigehalli (KR Puram) pilot and links to the guide. | Check the English and Kannada pages. The directory covers up to 5 km around Sowmya Sankalp. |
| P1 | Public listing cards offer WhatsApp sharing. | Check the destination includes the place name or detail page and excludes the sender’s starting point. |
| P1 | Admin → Stats shows the Bengaluru launch report over 7, 30 or 90 days. | Compare directory searches, no matches, guide gaps, Contact Us messages, WhatsApp taps and returning visits. |

### Reading the launch figures

- Counts start when the relevant tracking is deployed. Each browser counts once per town per India calendar day. The first visit after switching to town-specific storage starts a new history. Totals across days are visitor-days.
- Search outcomes use the category, radius and a match flag. Opening shared links and changing filters do not count as intentional searches. Failed lookups are excluded. Guide gaps are separate and include unknown hours and missing food details.
- Message totals cover submitted corrections and new listing requests through Contact Us. They exclude drafts and separate community votes. WhatsApp taps measure intent. No delivery confirmation is available.
- The pilot uses existing daily statistics and submissions. No schema migration or historical backfill is needed. Field verification of individual businesses remains ongoing.

## Kodigehalli pilot · 19 December 2026

[Production](https://mana-ooru.com/) · [Repository guide](../README.md) · [Pull requests](https://github.com/rajuerladinny/Mypattikonda/pulls)

| Milestone | Delivered | Release |
| --- | --- | --- |
| Housing and daily trips | Compare rent, upkeep and travel, check street pins and combine two errands | Merged in #236–238 |
| M20 · Demand radar | Opt-in requests by category and radius with a minimum public count of three | Merged in #239 |
| M21 · Collective buying | Approved residents pool quantities and compare an association quote. No checkout or payment | Merged in #240 |
| M22 · Local savings | Monthly receipt comparisons including fees, stored in the member’s browser | Merged in #241 |
| M23 · Opportunity map | Compare requests against mapped services at 1, 3 and 5 km around Sowmya Sankalp | Merged in #242 |
| M24 · Neighbourhood Pulse | Responsive weekly dashboard, completed-week comparisons and reviewed directory changes | Included in this revision |

### M24 release notes

- Open **My neighbourhood → Neighbourhood Pulse**. English and Kannada are available. The radius changes the published requests and approved place updates together.
- Weekly requests are voluntary. Totals for one radius must never be added to another. The chart leaves missing or suppressed weeks blank. It compares the two most recent completed weeks only when both have a publishable total for the same category.
- A confirmed place or corrected pin may be unrelated to a request. A previous request can be raised again after review. The app never assumes it was resolved or automatically submits a vote.
- Apply migration `0087` after `0086`. The existing cleanup job runs on startup and every six hours. It saves qualifying totals before deleting expired keys in the same transaction. Only eight completed weeks are retained.
- **Validation** covers the Sunday to Monday boundary in India, repeated cleanup, expiry, hidden places, radius changes, minimum counts, gaps in history and review before submission. See `backend/tests/test_pulse.py` and `frontend/e2e/pulse.spec.ts`.
- **After rollout** check the first Monday snapshot. A trend requires two consecutive qualifying weeks. Review coverage after four weeks of pilot use before expanding. Do not backfill from private searches.

## Earlier project notes

The dated entries and task lists below record the state at the time of writing. See the current release table above for recent Bengaluru work.

**Stack:** React + TypeScript (website), FastAPI + PostgreSQL (server), Docker / Render (hosting).
**Languages:** English and Telugu in Pattikonda, English and Kannada in Bengaluru.

## Snapshot from 14 December 2026

Pull requests up to #183 merged; #184 (Doctors page) is open. Live at https://mana-ooru.com since 12 December (Neon database, Cloudflare R2 and DNS, Render). Pattikonda and Bengaluru (Kodigehalli only) are public; the other towns are drafts.

**Pattikonda town guide (#1–#23)**
- Shops, schools, cinemas, temples, places to visit, buses and trains, doctors and OPD timings, banks with IFSC codes, emergency numbers.
- Weather and rain alerts, mandi prices from nearby markets with alerts, news, notices, events, jobs, map.
- Telugu and English everywhere, read aloud, voice search, works offline, WhatsApp sharing, QR posters.
- Editor tools with roles, activity log and two-step sign-in; ads, paid shop plans and reports.
- Milestones 2–9: morning card, wishes, weddings, farm hire, town directory, how-to guides, Ask the town (questions, missing alerts, polls).

**Mana Ooru: many towns (#24–#40)**
- One app for many towns with their own addresses, logos, app icons and editors; areas inside cities (Find my area).
- Bengaluru in Kannada: area alerts, air quality, rentals, helplines.
- Delivery areas, doctors seeing patients now, lost and found, advertiser reports, clinic tokens, weekly WhatsApp digest.
- Holidays, Rahu kalam, panchangam (hidden until checked), last dates to apply with reminders, automatic heat and rain warnings, weekly price trends.
- Train timings, society notices, Tirumala darshan and TTD fees checked daily.

**Rust/WebAssembly and games (#41–#51)**
- Namma Metro planner, nearest station, spelling-tolerant search across Telugu, Kannada and English, typing Telugu or Kannada with English letters, journey planner, photo shrinker.
- Padham word game, weekly photo contest and quiz, badges, town goal and league.

**Towns that fill themselves in (#52–#61)**
- OpenStreetMap town starter; residents confirm places, bus times, local numbers and phone fixes; residents add missing shops; become your town's editor.
- Landmark photos from Wikimedia Commons, trip planner with buses and weather, editor revenue share.

**Launch work (#62–#121)**
- Faster pages on slow phones, works without signal, new footer and home page, ticker, social links.
- Gold rates, Property (buy, sell, rent, plots), Instagram, scam alert, festival countdown, Mantralayam page, Tech & AI, 90s Memories, feedback, modern farming section, Nipah alert, Trending.
- Home services: book plumbers, electricians and more by time slot, in Kannada for Bengaluru.
- Security fixes, React 19 / Vite 8 / FastAPI upgrade, browser tests on every pull request, production image check, Apache 2.0 licence, go-live on mana-ooru.com.

**Bengaluru and the Kodigehalli pilot (#122–#136)**
- Bengaluru: neighbourhood guide, transit trips, opt-in BMTC arrivals, traffic advisories, Metro fares, interchange guide, favourite routes, neighbourhood workers and businesses.
- Kodigehalli pilot (3 and 5 km from Sowmya Sankalp): pilot map, coverage report against milestones M1–M8, 18 directory groups, OpenStreetMap import of real places as drafts, owner claims, members-only apartment space, ask the directory in English, Kannada, Telugu and Hindi.
- Fieldwork tools: research leads from the review sheet (KRP-001…), street survey, apartment pages with amenities and nearby places.
- Home-services area matching that accepts everyday spellings; Pilot tab in Telugu and Kannada.

**Kodigehalli for residents (#138–#147)**
- Field survey preparation and review import previews; a mobile review workspace with guided field checks for editors.
- The public Kodigehalli guide for residents, business owners and apartment associations.
- Distances measured from Sowmya Sankalp Apartment; field visit plans and filtered sheet exports.
- Short lists, name search and shareable filters.
- Bengaluru resident dashboard (M11–M20) and Android app 1.2; dashboard links open correctly.
- Nearby groceries, public map shops and residents' apartment requests (M21), including Q-Mart near Sowmya Sankalp.

**Name and branding (#148)**
- Titles now lead with the brand and town: "Mana Ooru Pattikonda (పత్తికొండ): shops, temples, tomato prices and buses". Other towns follow the same pattern.
- Google is told the site's name is "Mana Ooru", with alternate names including "Mana Ooru Pattikonda", "మన ఊరు పత్తికొండ" and mana-ooru.com.
- The name on shared links, the phone app name and the share picture all read "Mana Ooru … · mana-ooru.com".
- The footer and Contact page say, in English, Telugu and Kannada, that mana-ooru.com is independent. It is not connected to any other "Mana Ooru" app or site, such as manaooru.co.in, and it is not a government site.

**Kodigehalli pilot content and apartment marketplace (#150–#159, #162, #164)**
- More Kodigehalli listings around Sowmya Sankalp: groceries, bakeries, produce, 37 nearby service and food listings, education and neighbourhood gaps, preschools and residential landmarks; radius coverage fixed across all 22 categories.
- Private apartment marketplace for residents (M22–M27): prices and member photos, private enquiries, agreed pickup time and place, a calendar file for the pickup, and handover tracking.
- Rust nearby-shop discovery, illustrated shop cards, search in several languages and an offline Kodigehalli guide (M26–M31).

**Search and Bengaluru readiness (#157, #160, #161, #163, #165)**
- The name Google shows for the whole site is now **mana-ooru.com** (not plain "Mana Ooru", which is another app's name). "Mana Ooru Pattikonda" and the Telugu name are alternate names. It works for every town, Bengaluru included (#157).
- Google Search Console: the sitemap shows Success with 224 pages found; indexing requested for the home, market prices and buses pages (#160).
- `/prices`, `/price` and `/tomato-price` now open the market prices page (#161).
- Bengaluru's main 23 pages have Kannada titles and descriptions, with Kannada addresses (`?lang=kn`) in the sitemap and English ↔ Kannada links. They enter Google only once Bengaluru is published (#161).
- Bengaluru's English text for Google speaks of Bengaluru and Karnataka: no tomato price, Andhra Pradesh schemes or certificates, or "Bengaluru town". For every town, the plain links Google reads use the town's own name, and places and events carry the town's own state (#163).
- Text on screen: Bengaluru's About page, price heading, price-alert hint, footer strip and price poster no longer mention tomato or Kurnool, in English, Telugu and Kannada. Adoni and the other towns lost the same Pattikonda wording. Pattikonda keeps its own (#165).

**More Telugu on the Telugu pages (#167)**
- 17 main pages (prices, buses, temples, places to visit, weather, emergency, doctors, shops, notices, events, schemes, today, farmers, offices, schools, holidays, alerts) now have an "ఈ పేజీ గురించి" (about this page) and an "ఎలా ఉపయోగించాలి" (how to use it) section in Telugu on `?lang=te`, and the same in English on the English pages. The text only describes what the site does; nothing about the town is made up.
- The Telugu pages also list real data in Telugu: each crop's latest price (last 60 days), bus routes with Telugu destination names and first times, and emergency numbers with Telugu labels.
- Telugu words in the page text Google reads, live: market prices about 20 → 96, buses about 25 → 89, emergency about 30 → 100, weather about 20 → 66. Bengaluru is unchanged.

**Telling Google which "Mana Ooru" this is (#170)**
- Google's AI Overview for "mana-ooru.com" mixed the site up with a different app also called "Mana Ooru" (its company, app site and Google Play listing). The "independent site" note was only in the footer, which the browser draws after loading.
- The home, About and Contact pages now carry the same sentence in the text Google reads first (English, Telugu, Kannada): mana-ooru.com is independent, not connected to any other app or site named "Mana Ooru" (such as manaooru.co.in), and not a government site.
- The home page's site data (WebSite JSON-LD) now has the same sentence as its description, plus a line saying it is an independent town guide at mana-ooru.com, not the app or site of any other "Mana Ooru".
- Not added: "no app on Google Play" (an Android app is planned in `docs/ANDROID_APP.md`) or the other app's company name (not confirmed).

**Kodigehalli map: category picker and tour (#173)**
- The plain white category dropdown on the Sowmya Sankalp map page is now a green pill with the category's icon. It opens a sheet of 22 icon tiles (from the bottom on phones, in the middle on computers); the chosen tile is highlighted, the pill turns solid green, and "Show all categories" clears it. Links with `category=` work as before.
- A guided tour of the page in English and Kannada, shown once per phone, with a "🧭 Take a tour" button to replay it. It covers 8 steps: the apartment, 1/3/5 km, search, list/map, category, open now, browse by type, and the results (with a note that many locations and hours aren't verified yet).
- The home-page tour is now reusable for other pages. Finishing a replayed tour now keeps the page's other filters.
- The browser tests now use the new picker instead of the old dropdown (they had blocked the first merge attempt).

**Kodigehalli: missing places added (#175, #176)**
- #175: 7 places a resident reported near Sri Balaji Rose Woods: Sri Balaji Rose Woods and Aryav Green Fields (apartments), Ramdev Pharmacy, Sri Venugopala Swamy and Sri Anjaneya Swamy temples, Hello Kids Preschool and Nrutya Dance School. They are marked as resident-reported and not checked on the ground yet.
- #176: 52 places from the OpenStreetMap snapshot within about 1.2 km of Sowmya Sankalp that were missing from the lists: 49 apartments, Nail Zone (salon), Mahindra India Garage (service) and Gopalpur Primary School. Their map links open OpenStreetMap, and lists that include them show "© OpenStreetMap contributors" (ODbL). No Google Maps data was copied.
- Web check (14 December 2026), web search only: Sri Balaji Rose Woods, Aryav Green Fields, Skylark Arcadia and Jai Gardenia are listed in Kodigehalli. Kristal Citrine's listings disagree (Whitefield or Kodigehalli Road). A Hello Kids is listed in Kodige Halli, but it may not be the branch beside Rose Woods. Not found online: Nrutya Dance School (the closest is "Nrityangana Institute of Performing Arts", Kodigehalli), Sriven Pearl, Nail Zone, Gopalpur Primary School, Ramdev Pharmacy and the Venugopala Swamy temple.
- The browser tests' place counts are updated (all places 318, apartments 80 within 3 km, schools 12).

**Bengaluru: Show only Kodigehalli (#177)**
- Admins have a new **Show only Kodigehalli** button in Bengaluru's **Towns** tab. It unpublishes the other 18 neighbourhoods so they leave the area picker, their pages and the sitemap. Nothing is deleted.
- **Bring back hidden areas (N)** publishes exactly the areas the button hid. An area unpublished by hand stays hidden. Pattikonda and the other towns are not affected.
- City-wide Bengaluru pages (helplines, buses, Metro, notices, directory) stay public once Bengaluru is published. The "Kodigehalli only" section in `docs/BENGALURU_LAUNCH.md` explains this.

**Towns near Pattikonda published (14 December 2026, in Admin)**
- Devanakonda, Aspari, Krishnagiri and Veldurthi (mandals) and Adoni are now public under Pattikonda (`/towns/<name>`), alongside Tuggali, Maddikera and Jonnagiri. This Adoni page is separate from the Adoni town site, which is still a draft.
- Short About lines were drafted in English and Telugu from each place's Wikipedia article, to paste in Admin → Towns → Edit (see section 9).

**Bengaluru goes public with Kodigehalli only (14 December 2026)**
- **Bengaluru published:** the user pressed **Show only Kodigehalli** and then published Bengaluru. `/bengaluru/` is live.
- **Search (#179):** the main search finds places from the Kodigehalli lists (shops, schools, apartments, Q-Mart tips).
- **New places:**
  - Diya Academy of Learning (#180).
  - A **Home & hardware** category, with a resident-reported lights shop opposite Kangaroo Kids on Belathur Road (#181).
  - 13 more schools, colleges and preschools from OpenStreetMap (#183). The first import (#176) had stopped at about 1.25 km. This added Mount Litera Zee School and National Public School Whitefield, among others.
  - PNC Cognitio School (#183, resident-reported, Kumbena Agrahara).
- **Weddings page in Kannada** for Bengaluru (#182).

What's still pending is in section 9.

---

## 1. Timeline

| PR | Date | What it added |
| --- | --- | --- |
| #1 | 24 Nov | First build: website and server; shops, schools, cinemas, buses; editor; site named Pattikonda with a logo; sourced history and old photos on About |
| #2 | 24 Nov | Telugu switch, works offline as a phone app, WhatsApp/Facebook link previews, "Open now", tomato prices, old-photo drive; News (cricket, Telugu cinema, trending) and Learn |
| #3 | 24 Nov | Launch readiness (roles, activity log with undo, stats, rate limits, backups, Docker, Render) and everyday features (emergency numbers, notices, events, jobs, map); sponsored ads and optional Google AdSense with consent; privacy policy |
| #4 | 25 Nov | Places to visit nearby (Gooty Fort, Kasapuram, Adoni, Urukunda, Mantralayam, Yaganti, Alampur, Mahanandi, Ahobilam, Srisailam) with sourced timings and suggested temple trips; Temples tab; free test setup on Render; photos kept in the repository |
| #5 | 25 Nov | Weather (7-day forecast and rain alerts), doctors and OPD timings, event submissions, editor tools, CI checks, roadmap |
| #6 | 25 Nov | Mandi prices (Agmarknet CSV, data.gov.in, 12 crops), phone alerts (web push), read aloud in Telugu and English, then-and-now photos, two-step sign-in for editors |
| #7 | 25 Nov | Stories of our area (Jonnagiri edicts, diamonds, gold), 17 licensed photos, modern Home with photo slider and tagline, SEO (server-rendered content, Telugu pages), shop slider, weather and news on Home |
| #8 | 25 Nov | Prices from nearby markets (Adoni, Kurnool), price alerts, WhatsApp price sharing, voice search, event listings for Google |
| #9 | 25 Nov | Round 8 (10 features, section 3) and security hardening (section 6) |
| #10 | 25 Nov | Local setup guide for Windows, Mac and Linux; fixed a settings bug that crashed first start |
| #11 | 25 Nov | Simpler Home with a live feed; weather in the header; About Pattikonda second in the menu |
| #12 | 25 Nov | Bus timetable from Pattikonda bus station |
| #13 | 25 Nov | MVP launch pack (section 5), sharing to Facebook and Instagram, weekly numbers |

---

## 2. What visitors get

**Home**
- Search first, with voice search in Telugu or English.
- Photo slider and tagline.
- A scrolling price ticker.
- **Pattikonda live:**
  - What it shows: notices, rain alerts, prices, exams, events, board posts, jobs, and cricket and cinema headlines.
  - Refreshes every minute; urgent items are pinned.
  - Filters: All, Town, Cricket, Cinema.
- Quick help, an alerts sign-up and a short About.
- 8 shortcuts.
- **Weather in the header** on every page; it turns into a rain warning when rain is due.

**Daily life**
- **Market prices:**
  - Pattikonda, Adoni and Kurnool markets, 12 crops, a 30-day chart.
  - Price alerts on the phone.
  - A **price card image for WhatsApp**.
- **Bus timetable** (`/buses`):
  - Next buses with live countdowns, a full timetable per destination, and "Free for women" marks (Stree Shakti).
  - A "report a timing" form, and a link to APSRTC Live Track.
- **Notices:** power cuts, water timings, road closures; they disappear when they end.
- **Emergency numbers**, **doctors** with "in OPD now", **offices and services** with "open now".
- **Weather:** 7-day forecast and rain alerts.
- **Phone alerts:** notices, prices, events, exams and price thresholds.

**Community**
- **Community board:** lost and found, for sale, wanted, to rent, notices. Every post is checked by an editor; posts can be reported.
- **Blood donors:** request blood or join the list. Donor details are encrypted and never shown publicly.
- **Jobs:** anyone can post, editors approve.
- **Events and festivals**, with event listings for Google.

**Information**
- **Government schemes:** 12 schemes (PM-Kisan, Annadata Sukhibhava, NTR Bharosa, Talliki Vandanam, Stree Shakti and more), each with official links and a "checked on" date.
- **Exams and results**, with alerts.
- **About Pattikonda:** sourced history, timeline, old photos, then-and-now photos.
- **Stories of our area**, **Temples**, **Places to visit** and trips, **Nearby towns**.
- **News** (cricket, Telugu cinema, trending) and **Learn** (beginner guides).

**Shops**
- Shop pages with photos, hours, call, WhatsApp, directions.
- **Pay by UPI** button and QR code.
- **Owner self-service** through a private link; every change needs an editor's approval.
- List-your-shop form; sponsored banners.

**Everywhere**
- English and Telugu, and works offline.
- "Add to home screen" prompt.
- **Share to WhatsApp, Facebook, Instagram** or copy the link.
- Read aloud.
- Empty sections hide themselves until they have content.

---

## 3. Round 8: the 10 roadmap features

1. Daily price card image for WhatsApp
2. Editor screens in Telugu
3. Government schemes guide
4. Lost and found, residents' notices
5. Blood donor list (encrypted, never public)
6. Buy and sell, wanted, to rent
7. UPI payments and shop owner self-service
8. WhatsApp channel button and bot (the bot needs a Meta business number)
9. Exams and results page and alerts
10. Nearby towns

---

## 4. For editors (`/admin`)

- **Today** (first tab):
  - A daily to-do list: prices, messages, posts to approve, reported posts, blood requests, owner changes.
  - Last 7 days' numbers and the site's health.
- **Stats:** weekly numbers for 8 weeks (visitors, **returning visitors**, page views, searches, phones with alerts, messages, reports), searches with no results, top pages.
- Tabs for every section:
  - Listings and photos
  - Prices (with CSV import)
  - Notices, events, jobs, board, blood
  - Schemes, towns, bus routes and **timetables** (one bus per line, with a Check button before saving)
  - News, learn, history, trips, ads
  - WhatsApp, users, account
- Activity log with **undo**, roles (admin and editor), editor guide in English and Telugu.

---

## 5. Launch readiness (MVP pack)

- Empty sections hide themselves automatically.
- **Terms and complaints page** with a grievance officer, set in Editor → Users.
- **Report this post:** 3 reports hide a post until an editor checks it.
- Health check for uptime monitors; optional Sentry error alerts; visitors' browser errors are logged.
- **Privacy-friendly analytics:**
  - Daily totals only; no cookies, IDs or IP addresses.
  - Returning visitors are counted from a first-visit date kept on the phone itself.

### Milestone 2: daily habit

- **"Where is my bus" (step 1):**
  - On the bus board and route pages, people at the stop tap **Left on time / 10, 20, 30 min late / Didn't come / Crowded**.
  - Each person counts once per bus per day; a new tap replaces their earlier one. Reports are accepted from 45 minutes before departure until 6 hours after.
  - Each bus shows what passengers said and an estimated arrival time. To get the arrival time, an editor sets "usual travel time" on the route.
  - A cancelled bus, or a bus that 2 or more people report as late, appears in the live feed.
- **Local news from residents** (`/local-news`):
  - Residents send a story, optionally with a photo, which waits for an editor (Editor → Local news).
  - Editors can fix the headline and spelling before publishing.
  - The sender's phone number is never shown. Readers can report a story, and the sender can remove it with their private code.
- **Local tournaments** (`/sports`):
  - Editors add cricket, kabaddi and volleyball tournaments, then send the organiser a private link (`/sports/scores#…`) on WhatsApp.
  - The organiser adds matches and updates scores from the ground.
  - Live matches and fresh results appear in the live feed.
- **7 am "Good morning Pattikonda" alert:**
  - People choose "morning" on the Alerts page, and their phone gets today's tomato price, the weather and the number of notices. Tapping it opens the morning card.
  - Turn it on with `MORNING_PUSH=true`. It is sent once a day, even with several servers.
  - Editors can preview it or send it now (Editor → Alerts).

### Milestone 9: steady income

- **Monthly shop plans** (shown on `/advertise`):
  - **Plus** (₹299 a month): featured first in Shop Listings with a star, plus 2 offers a month.
  - **Premium** (₹599 a month): everything in Plus, 4 offers a month, and one morning card sponsor day each month (editors schedule it).
  - Editors start or extend a plan in Editor → Income → Monthly shop plans; this also records the payment.
  - Offers within the plan are marked "In plan" and need no payment. The owner's private page shows how many are left this month.
- **Paid highlights:**
  - Board posts cost ₹49 for 7 days and jobs ₹99 for 15 days. A highlighted post shows first with a ★.
  - After posting, the poster sees the price and the site's UPI ID and types the UPI reference.
  - The editor checks the bank app, then presses "Payment received: highlight" (Editor → Income). The Today checklist counts waiting requests.
- **Reports:**
  - The site counts views and taps (Call, WhatsApp, the sponsor link) for offers, the morning card sponsor, featured shops, shop pages and highlighted posts.
  - Only daily totals are kept; nothing about visitors is stored.
  - Editor → Income → "What paid placements got" shows 7, 30 or 90 days, to share with businesses when they renew. Shop owners see "Your shop in the last 30 days" on their private page.
- Admins can change all prices in Editor → Income → Prices.

### Milestone 8: Ask the town

- **Questions and answers** (`/ask`):
  - Residents ask questions by topic (health, education, government offices, farming, shops, buses, other), optionally for a nearby town. Questions and residents' answers appear after an editor checks them.
  - Editors can answer straight from Editor → Ask the town; their answer is published at once and marked **✔ Editor**.
  - "This helped" counts once per person, and helpful answers rise. "Not answered yet" lists questions still needing an answer.
  - Questions and answers can be reported, and askers can remove their question with their private code.
- **Missing person or animal** (`/missing`):
  - The family posts a photo, description, where they were last seen, a phone number, and the police station if one was told. This needs their consent.
  - An editor **calls the family before publishing**; for a person, they also ask whether the police have been told.
  - Publishing sends **one phone alert** to everyone who chose the new "Missing person or animal" alert, and pins the alert at the top of the live feed.
  - The family (or an editor) marks it found. "Found" shows for 2 days, then it disappears; alerts end after 30 days.
  - These pages are kept out of search engines, since they hold personal details.
- **Town polls** (`/polls`): editors ask a neutral question with 2–6 choices. One vote per person. Results show after you vote or when the poll closes, and the open poll appears in the live feed.
- The editor's Today list counts questions, answers and missing alerts waiting. The WhatsApp bot's "missing" command lists current alerts.

### Milestone 6: town directory ("Pattikonda at a glance", `/directory`)

- **Key facts** in large tiles: PIN 518380, STD code 08520, Kurnool district, Andhra Pradesh, and the number of bank branches (linked to `/banks`).
  - Each fact shows where it comes from. The first four were taken from RBI's bank branch addresses and phone numbers.
  - Editors add more in Editor → Directory (mandal, constituency…), and **every fact must have a source**.
- **Every essential service in one place:** government offices, police, post offices, village/ward secretariats, MeeSeva and Aadhaar centres, hospitals, pharmacies, ration shops, gas agencies, petrol bunks, ATMs, agriculture offices and vets.
  - Six new categories were added (post offices, Sachivalayam, MeeSeva/Aadhaar, ration shops, gas agencies, petrol bunks).
  - Sections with nothing listed yet are grouped under "Still being collected" with a "tell us" link.
- **docs/DIRECTORY_CHECKLIST.md**: what editors should collect for each office, and where to check it.

### Milestone 7: how-to guides (`/guides`)

- **Six guides:** income certificate, caste certificate, Aadhaar update, birth certificate, death certificate, and land records (1-B, Adangal).
  - Each one covers where to apply, a tick-off list of documents to take, numbered steps, tips and the official `.gov.in` website, in English and Telugu.
  - Each one warns that fees, timelines and documents change and should be confirmed at the Sachivalayam, and warns against agents who charge extra.
  - Each one links to the right Directory section.
- **Editor → Guides:** edit and publish guides (official https links only). The "Checked" date updates when an editor saves.
- **WhatsApp bot:** "pin code" replies with PIN and STD; "income certificate", "aadhaar" and similar reply with the guides link.

### Banks and IFSC codes

- **`/banks`**: "There are 4 bank branches in Pattikonda town, of 4 banks": State Bank of India, Union Bank of India, HDFC Bank and the AP State Co-operative Bank, plus nearby branches at Aspari and Devanabanda.
  - Each branch shows its IFSC and MICR with a **Copy** button, the address, phone, transfer types, ATM (once checked) and a share button.
  - Every branch has its own page (`/banks/SBIN0000981`), so searches like "SBI Pattikonda IFSC" find the site.
- **Where the codes come from:** RBI's list of bank branch IFSC codes, taken from Razorpay's open copy on 2 Dec 2026 and copied exactly (`backend/app/bank_data.py`). The data loads with migration 0024.
- The two Andhra Pragathi Grameena Bank codes are listed by RBI under Union Bank with no address, so they start **hidden** until an editor checks them at the branch.
- **Editor → Banks:** check and publish codes, add missing branches (the IFSC format is validated), record ATMs.
- **WhatsApp bot:** "ifsc", "sbi ifsc", "hdfc", "బ్యాంక్" and similar reply with the codes.

### Milestone 5: grow beyond Pattikonda

- **Nearby towns with their own editors:**
  - Notices, events, local news and board posts can belong to a town (Tuggali, Maddikera, Devanakonda…); empty means Pattikonda.
  - Each town page shows that town's notices, upcoming events, news and board posts, plus its listings.
  - Items from other towns carry a 📍 town label in the live feed and lists. Only Pattikonda's own urgent notices are pinned at the top of the feed.
  - Public forms (board, local news) have a "Town or village" choice.
  - **Town editors:** in Editor → Users, an admin adds a person with the role *Town editor* and picks their town. A town editor only sees the Notices, Events, Local news, Board and Account tabs, and only their town's items. New items are tied to their town. The server enforces this on every request, not just the screens.
- **Android app:** `/.well-known/assetlinks.json` (set `ANDROID_PACKAGE` and `ANDROID_CERT_SHA256`), a better app manifest (warm colours, Telugu shortcuts to prices, buses, the morning card and the farmer corner), and a step-by-step Play Store guide: **docs/ANDROID_APP.md**.
- **WhatsApp bot:** new replies for *bus* / *bus gooty* (next buses today), *spray* (farm advice), *offers*, *wishes* and *wedding*, in Telugu too. It still needs the Meta business number (docs/WHATSAPP.md).
- **APSRTC:** a ready-to-send letter in English and Telugu asking for the official timetable and live bus locations, with the RTI fallback: **docs/APSRTC_REQUEST.md**.

### Milestone 4: big local needs

- **Weddings** (`/weddings`):
  - Function halls, plus the new categories caterers, tent houses and decorators, photographers, purohits, band/nadaswaram/DJ, and bridal makeup and mehendi.
  - Each function hall's page shows **free dates** for the next 12 months. The hall owner keeps them up to date from their private shop link: one tap for booked, two for held, three to free the day again.
  - **Send enquiry** works on every wedding service page. The phone number is stored encrypted, and only the business (on its private page) and editors can read it.
  - Enquiries to businesses without a private link appear in Editor → Enquiries and on the Today checklist, with a button to send them on WhatsApp.
- **Farm hire and work** (`/farm-hire`):
  - Tractors, harvesters, sprayers, rotavators, spray drones and other machines for hire, with a rate per hour, acre, day or trip.
  - "Workers needed" and "available for work" posts.
  - These are moderated community board posts: editors approve them, they expire, they can be reported, and posters can remove their own.
- **Farmer corner** (`/farmers`):
  - Today's advice is worked out from the weather forecast: spray or don't, too windy, rain coming (cover the harvest), good sowing rain, dry week, heat and cool nights.
  - It also shows a 5-day outlook, the MSP table, procurement centre dates, and links to prices, farm hire, schemes, seed shops and alerts.
  - Editors keep the MSP and procurement dates in Editor → Farmers. It starts with the government's Kharif 2025-26 MSPs; replace them when the next season's prices are announced.

### Milestone 3: first income

The goal is ₹1,200 a month, enough to pay for hosting. The site never handles money: people pay the site's UPI ID, an editor checks the bank app, then publishes. Editor → **Income** keeps the record.

- **Shop offers** (`/offers`):
  - A listed shop posts an offer ("Sankranti offer: 10% off") from its private shop link, with the UPI reference after paying.
  - After an editor publishes it (Editor → Offers), it shows in the live feed marked "Sponsored", on the Offers page and on the shop's own page, with Call and WhatsApp buttons.
  - An offer runs for up to 31 days; a shop can have at most 3 waiting.
- **Morning card sponsor:** "Sponsored by …" at the bottom of the shareable morning card, plus a linked line on the card page. One sponsor at a time; overlapping bookings are refused.
- **Featured listings:** a featured shop is shown first in Shop Listings with a ★ Featured badge until its end date. Featuring a shop again adds the months on.
- **Grow your business** (`/advertise`): the public price list and how to book. Admins set the prices in Editor → Income → Prices. Default prices:
  - offer ₹99 a week
  - sponsor ₹149 a day or ₹699 a week
  - featured ₹499 a year
  - wish highlight ₹99
- **Income** (Editor → Income):
  - This month's total, with a bar towards the ₹1,200 hosting cost, and the last 6 months.
  - Every payment is listed. Publishing an offer, sponsor or featured listing with an amount records it automatically; anything else can be recorded by hand.
  - Only admins can delete a payment record.

### Design refresh with Tailwind CSS

- **Look:** "warm and local": tomato red, turmeric yellow and leaf green from Pattikonda's market, on a cream background. Every page uses the new colours.
- **Redesigned with Tailwind so far:** the header and menu, Home (hero, price strip, live feed, quick help, morning card, alerts, section tiles) and the footer, which now has grouped links.
- **How it's set up** (`frontend/src/tailwind.css`):
  - Tailwind 4 is built into the site's CSS, so nothing loads from outside and the security rules are unchanged.
  - Tailwind's reset is off. The older hand-written styles (`styles.css`) still provide the basics, and a Tailwind class always wins over them.
  - The colour names are `tomato-*`, `turmeric-*`, `leaf-*`, `cream`, `sand`, `clay`, `ink` and `ink-2`, plus the shadows `shadow-card` and `shadow-lift`.
  - The old `.grid` class was renamed `.cards-grid`, so Tailwind's `grid` can be used freely.
- **Every other page** got the new look in one place: buttons, cards, panels, forms, filter chips, notices, tables, breadcrumbs and page titles are restyled in `tailwind.css` (the `@layer components` section). Changing a rule there changes it on every page, including the editor screens.
- Page titles have a small tomato, turmeric and green bar under them, the tops of inner pages have a soft warm glow, and the emergency numbers are big red tiles.

---

## 6. Security

- Passwords: PBKDF2 hashing, at least 10 characters, common passwords refused.
- Account lock-out after 5 wrong passwords.
- Two-step sign-in with recovery codes.
- "Sign out everywhere"; old sessions end when a password, role or two-step setting changes.
- Strict Content-Security-Policy and safety headers; HSTS in production.
- Upload size limit and checks for fake or oversized images; links that would run code are blocked.
- Rate limits and bot traps on every public form.
- Blood donor data encrypted at rest; owner links and post codes stored only as hashes; WhatsApp messages signature-checked.
- `/.well-known/security.txt`. Details in `docs/SECURITY.md`.

---

## 7. Documents in the repository

| File | What it covers |
| --- | --- |
| `README.md` | Overview, pages, rules the server enforces |
| `docs/LOCAL_SETUP.md` | Running it on your own computer (Docker, or step by step) |
| `DEPLOY.md` | Hosting on Render or Docker, storage, backups |
| `docs/LAUNCH.md` | Launch checklist |
| `docs/SECURITY.md` | Security measures and what to do when deploying |
| `docs/SEO.md` | Getting found on Google |
| `docs/SCHEMES.md` | Sources for each government scheme |
| `docs/WHATSAPP.md` | WhatsApp channel and bot setup |
| `docs/PHOTO_SOURCES.md` | Photo credits and licences |
| `docs/ROADMAP.md` | Roadmap and decisions |

---

## 8. Decisions we made

- **APSRTC Live Track has no public API**, so the bus timetable is kept by editors and links to the official Live Track for each bus.
- **"Where is my bus"** waits until real timetables are in. Plan:
  - Stage 1: "left", "late", "cancelled" and "crowded" reports, plus estimated arrival.
  - Stage 2: "I'm on this bus" live location.
  - Stage 3: ask APSRTC for official GPS data.
  - Stages 1 and 2 add no running cost.
- **Instagram** can't receive website links directly, so it uses the phone's share sheet or copy link.
- **No tracking cookies:** visitors are counted in a privacy-friendly way.
- The repository was made public briefly to prove the GitHub checks pass (they did), then made private again.

---

## 9. What's left (your side)

Updated **14 December 2026**, after #183. The site has been live at https://mana-ooru.com since 12 December. Pattikonda and Bengaluru (Kodigehalli only) are public; the others are drafts.

The software for the Kodigehalli pilot is complete: coverage report, OpenStreetMap import, research leads, street survey, owner claims, apartment pages, residents' spaces and questions in four languages. What is left below is setup, content and fieldwork.

**Do now**
- [ ] Delete the 6 **SAMPLE** home-service workers (Admin → Home services). They are drafts and not public, but they must not stay.
- [ ] Kodigehalli pilot: Admin → pick **Bengaluru** → **Pilot** → **Check**, then **Add as drafts** to bring in real OpenStreetMap places within 5 km of Sowmya Sankalp. If Check shows an error, report it: the backup map servers could not be tested from the build machine.
- [x] Imported 51 KRP leads into the private review queue. Five survey streets are available. No visits have been marked complete.
- [ ] Watch the weekly automatic place import. It failed from 11 December (map server unreachable); backup servers were added in #132.
- [ ] Add `DATA_GOV_API_KEY` in the Render dashboard (mandi prices and air quality).
- [ ] AI Overview mix-up (#170): request indexing for the home page and `/about` in Search Console, and send feedback on the AI Overview (thumbs-down → it mixes up mana-ooru.com with a different app). Google can take days to weeks to update it. Use the Google account that owns the Search Console property; another account shows "you don't have access to this property".
- [ ] **Cloudflare Security Center** (checked 14 December 2026): open the "1 critical insight" on the Domains page and decide what to do; it was not among the four below. For the other four:
  - Bot Fight Mode not enabled: leave it off for now. It challenges automated visitors with no per-page exceptions, which could break WhatsApp link previews and phone alerts.
  - Unproxied CNAME record: keep it "DNS only" (grey cloud). Render already serves the site through Cloudflare and manages its certificate; a second Cloudflare layer can cause redirect loops or certificate errors. Archive it.
  - Security.txt not configured: already live at https://mana-ooru.com/.well-known/security.txt. Archive it.
  - Review unwanted AI crawlers: leave them allowed, so AI search tools can read the site's correct description. Archive it.
  - Don't press "Disable scans".
- [ ] **Promotion, 14 December 2026:** three WhatsApp posters (emergency numbers, 7-day weather, 90s memories) with Telugu and English messages, linking to `/emergency?lang=te`, `/weather?lang=te` and `/90s?lang=te`. Not kept in the repository. Don't promote market prices or bus times until they have data. Check Admin → Stats in the evening to see which post brought visitors.
- [ ] **Market prices: the live site has none yet** (checked 14 December 2026). Until there is a Pattikonda price from the last 60 days, the crop list on `/market-prices` stays empty and the crop pages (`/market-prices/onion` and others) show "page not found". To fill it:
  - Download a price report from agmarknet.gov.in (Andhra Pradesh → Kurnool → Pattikonda, or Adoni / Kurnool if Pattikonda has none; Tomato and other crops; the last 2–4 weeks).
  - Save it as CSV (open the `.xls` in Excel or Google Sheets, then save as CSV; title lines at the top are fine) and upload it in Admin → market prices. Under 5 MB; days already saved are kept unless you tick replace.
  - Or type the day's price by hand in the same tab, only from the market yard or a trader that day. No sample prices on the live site.
  - Keep uploading regularly.
  - The `DATA_GOV_API_KEY` fetch above is untested; data.gov.in listed this API as "available on request".
- [x] Sitemap: no change needed for prices. It adds each crop page (English and `?lang=te`) by itself once the crop has a price from the last 30 days. After uploading, check https://mana-ooru.com/sitemap.xml, then request indexing for `/market-prices?lang=te` and one or two crop pages. No resubmitting needed.
- [ ] Delete the unused Cloudflare R2 token `manaooru-render`.
- [x] Google Search Console: mana-ooru.com added and `sitemap.xml` submitted (12 December 2026; Google read it on 13 December). Indexing requested on 14 December for the home, market prices and buses pages, after the title and site-name changes (#148, #157). Still to do: request indexing for the main `?lang=te` pages (market prices, buses, emergency, weather, temples) after #167; remove the stray `/` sitemap entry; and check Indexing → Pages after a week (the Indexed count should rise toward 224).
- [ ] Trademark check for "Mana Ooru" on tmrsearch.ipindia.gov.in, since another app (manaooru.co.in) uses a similar name.
- [ ] Get links from other places: your social pages, YouTube descriptions and local news sites. Do not add the site to Wikipedia yourself.

**Content**
- [ ] Paste the About lines into Admin → Towns → **Edit** for each town near Pattikonda (English / Telugu). They were drafted from Wikipedia on 14 December 2026; check the Telugu, and add one thing you know first-hand to each (market day, main crop, a well-known temple). Wikipedia places Devanakonda and Aspari in the Adoni revenue division; drop that part if they now come under Pattikonda.
  - Devanakonda: "A mandal in Kurnool district with 15 villages. It is in the Alur Assembly and Kurnool Lok Sabha constituencies." / "కర్నూలు జిల్లాలోని మండలం, ఇందులో 15 గ్రామాలు ఉన్నాయి. ఆలూరు అసెంబ్లీ, కర్నూలు లోక్‌సభ నియోజకవర్గాల పరిధిలో ఉంది."
  - Aspari: "A village and mandal in Kurnool district, in the Adoni revenue division." / "కర్నూలు జిల్లా, ఆదోని రెవెన్యూ డివిజన్‌లోని గ్రామం, మండలం."
  - Krishnagiri: "A village in Krishnagiri mandal, Kurnool district." / "కర్నూలు జిల్లా, కృష్ణగిరి మండలంలోని గ్రామం."
  - Veldurthi: "Veldurthi mandal, in Kurnool district." / "కర్నూలు జిల్లాలోని వెల్దుర్తి మండలం."
  - Tuggali: "A village of about 5,000 people and the headquarters of Tuggali mandal, Kurnool district." / "సుమారు 5,000 జనాభా ఉన్న గ్రామం, కర్నూలు జిల్లాలోని తుగ్గలి మండల కేంద్రం."
  - Maddikera: "A village in Maddikera East mandal, Kurnool district. It has a railway station beside the Pattikonda–Guntakal road." / "కర్నూలు జిల్లా, మద్దికెర తూర్పు మండలంలోని గ్రామం. పత్తికొండ–గుంతకల్లు రోడ్డు పక్కన రైల్వే స్టేషన్ ఉంది."
- [ ] Doctors and OPD timings, bus times.
- [ ] Native speakers check the Telugu and Kannada text, including the claim form, residents' space and apartment pages.
- [ ] Native speakers check the new Telugu and Kannada text on the editor's Pilot tab.
- [ ] Follow-up pull request for the 90s Memories photos. On hold (14 December 2026). 14 cards still have no photo: one channel (TV), VCR, film roll, dial phone, first computer class, street cricket, goli soda, ice-stick cart, cycle on hire, tailor, scooter, moped, Ambassador car, motorbike. Use freely licensed Wikimedia Commons photos with credits in `frontend/public/assets/nineties/CREDITS.md`, and avoid photos where a brand logo is the focus.

**Bengaluru and the Kodigehalli pilot** (details in `docs/KODIGEHALLI_PILOT.md`, sections 9–10)
- [x] **Launch Bengaluru with only Kodigehalli** (#177). Done 14 December 2026: Admin → switch to **Bengaluru** → **Towns** → **Show only Kodigehalli** (the count should go from 19 to 1), then **Publish** Bengaluru. **Bring back hidden areas** undoes the first step. Back to draft undoes the second.
- [ ] Bengaluru is **published** (14 December 2026). Request indexing for `https://mana-ooru.com/bengaluru/` in Search Console; no new sitemap is needed.
- [ ] Native speaker checks the new Kannada page titles and descriptions for Google (`KN_PAGES` in `backend/app/seo.py`) and the new Kannada About intro, and the Kodigehalli map tour (`PILOT_TOUR` in `frontend/src/pages/MapPage.tsx`).
- [ ] Check on the ground the 7 resident-reported places by Sri Balaji Rose Woods (#175) and the 52 OpenStreetMap places (#176). Confirm the dance school's name (Nrutya, Nruthya or Nrityangana) and the spelling of Venugopala.
- [ ] Google Maps place IDs (`ChIJ…`) are stored in about 119 shop entries and some others in `localRetail.ts`, `localPlaces.ts` and `localEducation.ts` (added in #159, #162, #164). Google's terms don't allow storing these. Decide whether to replace them with OpenStreetMap links before or soon after Bengaluru is public.
- [ ] Residents confirm the imported drafts on Help check, or an editor publishes them. The coverage report counts only published, checked places (today: 0).
- [ ] Fieldwork: visit each lead and record its entrance pin (from your own visit, not copied from Google Maps), address, PIN, reviewer and date; then **Add as draft** and publish.
- [ ] Confirm streets and PIN codes, assign reviewers per street, test a real owner claim end to end.
- [ ] Tick amenities on each apartment listing once checked with the association.
- [ ] Targets: 50 apartments, 300 businesses, 50 schools and clinics, 50 workers, 50 owners, 10 associations (Admin → Pilot shows progress).
- [ ] First home-service workers in Kodigehalli; first apartment association to open a members' space.
- [ ] Android app: signing key and Play Console account (`docs/ANDROID_APP.md`).
- [ ] Decide on pricing before showing plans publicly. Live bus data uses a third-party service (reclaim.city); check its terms first.

**Not confirmed here** (from the launch list; tick when done)
- [ ] Daily backups and one test restore; uptime monitor
- [ ] Two-step sign-in for every admin; grievance officer name and email
- [ ] A lawyer's glance at the Terms page
- [ ] 2–3 editors per town and a daily routine

### Next work for Kodigehalli (planned 14 December 2026)

**Audit of the live Bengaluru pages** (14 December 2026, all 62 public pages, area set to Kodigehalli).

*Can be filled now from the Kodigehalli reference lists:*

| Page | Now | Plan |
|---|---|---|
| Doctors | empty | #184: 38 clinics, hospitals and labs and 7 pharmacies from OpenStreetMap; every specialty tab filled |
| Emergency | "No pharmacy is listed" | List the nearby pharmacies, clinics and hospitals |
| Banks | "0 bank branches" | List the 7 local banks and ATMs |
| Temples | 3 editor-entered temples | Add the 14 local places of worship |
| Buses | "No routes found" | List nearby bus stops and metro stations, as stops only, with no routes |

*Need real timetables or official data (never invented):*
- Trains: KR Puram station timings from the railway timetable.
- Market prices: Agmarknet upload.
- Namma Metro planner: admin switches it on after checking against BMRCL's map.
- BMTC bus route numbers.
- Gold rate: from a local jeweller.

*Fill only when people post or editors add things:*
- Events, Jobs, Offers, Weddings, Property and Rentals, Wishes
- Community board, Ask the town, Local news, Instagram
- Sports, Stories, home-service workers, Cinemas
- 90s memories, Quiz, Photo contest

Menus already hide empty sections.

*Small fixes:*
- Hide the farmer pages (Farmers, Agri, Farm hire) for Bengaluru.
- The Good Morning card (`/today`) offers a Telugu button in Bengaluru; it should offer Kannada.

**Plan: distances from the apartment the resident picks**

*Problem.* Every distance in the Kodigehalli lists ("Within 250 m", the 1 / 3 / 5 km filters) is measured from one point, Sowmya Sankalp. Each place stores only a distance band from there, not its own location. A resident of Chaitra Greenwoods or Oceanus Classic therefore sees the same list, in the same order, as a resident of Sowmya Sankalp. The "Walking directions from" box (`walkingOrigins` in `localRetail.ts`, 6 apartments) only changes the start of the Google Maps walking link.

*Goal.* The resident picks their apartment once. Every category (groceries, pharmacies, schools, doctors and the others) is then sorted and filtered by distance from that apartment, on the map, the Neighbourhood page, Education, Doctors and search.

*Rules.*
- No locations copied from Google Maps; this applies to the ~250 entries with Google place IDs.
- Locations come only from OpenStreetMap (© OpenStreetMap contributors, ODbL, with credit) or from our own field visits.
- Where a place has no location, say so; never guess one.

*Stages:*

1. **Locations from OpenStreetMap.**
   - Add the latitude and longitude for every `osm-…` place, about 110 entries, to `backend/app/data/kodigehalli-osm.csv` (new `lat` and `lon` columns) and to the frontend lists.
   - Use the same OSM IDs (each way's centre) through an Overpass query.
   - On 14 December the Overpass server kept dropping connections from the build machine. Retry, or allow another OpenStreetMap mirror in the environment's network settings.
2. **Apartment locations.**
   - Add a location for each apartment in the list (89 today).
   - Many already have one in OpenStreetMap. The rest need a field visit (entrance pin from the visit itself) or the association's own address pin.
   - Start with the apartments that have the most residents using the site.
3. **Pick your apartment.**
   - A "My apartment" picker on the Neighbourhood page, the map (`?pilot=kodigehalli`) and the home page.
   - It lists only apartments with a location and remembers the choice on the phone, like the area picker does.
   - Sowmya Sankalp stays the default.
4. **Distances from the chosen apartment.**
   - Straight-line distance from the apartment to each place that has a location, rounded to the same 100 m / 250 m bands. This uses the existing Rust/WebAssembly ranking (`rankShops`) with a new origin.
   - The 1 / 3 / 5 km filters and the "within N km" counts use the new distances.
   - Places without a location stay in the list, labelled "distance from Sowmya Sankalp" and shown after the places with real distances.
5. **Fill the gaps.**
   - Field visits add entrance pins for the Google-sourced and resident-reported places.
   - As each place gets a location, it switches to real distances by itself.
   - This also lets us retire the stored Google place IDs (see the decision above).
6. **Tests.**
   - Browser tests: pick two different apartments, check that the nearest grocery and pharmacy change, that the radius counts change, and that places without a location show the fallback label.
   - A backend test checks the CSV's new columns.

*Done when:* a resident of any apartment with a location sees groceries, pharmacies and schools sorted from their own building, and every place without a location is clearly marked.

---

## 10. Running it locally

```bash
git clone https://github.com/rajuerladinny/Mypattikonda.git && cd Mypattikonda
SECRET_KEY=local-test-key-change-me docker compose up --build
docker compose exec app python -m app.seed --admin you@example.com "Your Name"   # second terminal
# open http://localhost:8000 (editor: /admin)
```

There's no default login; you create the admin account with the command above (password: 10+ characters).
Full steps: `docs/LOCAL_SETUP.md`.

### 13 December 2026 · Kodigehalli field preparation

- The live 5 km OpenStreetMap query returned 2,859 raw features. The [original shortlist](../backend/app/data/README.md) has 345 unverified names. Only public map data is in the repository. The five planned survey streets and missing leads load on startup in Bengaluru without overwriting reviews.
- Editors can preview the separate CSV, inspect skipped rows, confirm import, search by ID or reviewer and filter by category. A local test accepted all 51 KRP rows. Neither the raw count nor the combined queue measures verified coverage.
- Check [fieldwork steps](KODIGEHALLI_PILOT.md#10-first-fieldwork-checklist) before publishing or inviting residents. Real entrance checks, association consent and owner testing remain outstanding.

### 13 December 2026 · Public Kodigehalli guide

- Bengaluru home shows the Kodigehalli guide for Whitefield, KR Puram, Kodigehalli and visitors without a saved area. The illustrated lake is decorative. Choosing a category opens the verified map and leaves the saved area alone.
- Residents can narrow the map by category and current hours, change the radius, report a correction or suggest a missing place. The 15 shortcuts are navigation options. They do not measure coverage of the 18 pilot groups.
- Bengaluru owners can search public listings before starting a new submission. Claim approval still requires editor review. Apartment members and committee representatives have separate paths and instructions.

### 13 December 2026 · Sowmya Sankalp reference point

The map, area search, directory assistant, verification distances, coverage and future map imports share the new centre. Startup upgrades the previous seeded area coordinates and refreshes unchanged map distance hints. The six existing survey areas remain in the plan. The apartment remains subject to the normal review process.

### Places at city scale (planned 14 December 2026)

Kodigehalli's places live as hand-written lists in the frontend code. That cannot grow to all of Bengaluru, so the
lists move to the database and fill themselves in. Positions are never copied from Google.

1. **One place table with provenance.** Each place keeps its position, where it came from and how accurate it is.
   Trust order: owner's pin > editor "I'm here" > two residents agreeing > OpenStreetMap / Overture Maps >
   address estimate > locality centre.
2. **Automatic area import.** For a new area, a job pulls OpenStreetMap and Overture Maps Places
   (CDLA-Permissive-2.0), merges duplicates (same name, close by) and scores confidence. Confident places publish;
   doubtful ones go to the Help check queue.
3. **Distances from any starting point, worked out live**: an apartment, or the phone's own location.
4. **Honest accuracy on screen** ("≈ 200 m" for estimates).
5. **Self-filling loops for small shops**: owners drop their own pin when they claim a listing, residents confirm,
   editors get a "nearest places missing a position" walking list.

Done so far: 134 OpenStreetMap positions (#187), "I'm here" (#188), 24 Overture positions and 11 address
estimates, "Use my location" (#190). Step 1 (this PR): the Kodigehalli lists are one data file,
`data/places/kodigehalli.json`, with each position's source (`pos`) and expected error (`acc`, metres). The site bundles
it; the server loads it into the `area_places` table at start-up and serves `/api/area-places`, where a position saved by
an editor or two residents beats the file. `/api/admin/area-places/coverage` counts exact / estimated / missing positions
per category and lists the places to visit, nearest first. Milestone A (next PR): that report is the editors' **Pilot →
Positions** tab, with "I'm here" and **From photo** on each place (the GPS a phone camera wrote into a JPEG of the
name board is read on the editor's phone; only the position is sent, saved as source `photo`, ≈20 m, editors only).
Residents now see "≈ 600 m" instead of "Within 600 m" when a distance uses an estimated position. **Owner pin links** (the PR after): an editor taps **Owner link** on a place and sends the one-time link on
WhatsApp (Kannada + English message). The owner opens it at the shop and taps "I'm at my shop now"; the position is saved as
source `owner`, the most trusted. Links work once, for 14 days; only their hash is kept and the key stays after `#`. Milestone B, step 1: `scripts/area_import.py` builds a new area's list automatically from OpenStreetMap and Overture
(see data/places/README.md). On Kodigehalli it finds 46% of the hand-checked list (hospitals 84%, schools 79%,
apartments 42%, groceries 4%) plus about 1,700 more places. Second area: **Ayyappa Nagar** (anchor: the OpenStreetMap locality point, 13.00279, 77.70943; 3 km for now because the

**Milestone 1 of the missing-places plan: apartments the map data files wrongly.** Overture lists many apartment blocks
as a "historic site" or a "real estate" business, so the import skipped them. `area_import.py --rescue` finds them by name:
246 near Kodigehalli (5 km) and 110 near Ayyappa Nagar (3 km), each marked "check". Residents answer "is this an apartment,
here?" on the Help check page (linked from the My apartment picker); three phones from two connections confirm one and it
joins the lists and My apartment by itself. Editors decide at once. Next: Milestone 2, "Can't find your apartment? Add it".
saved OSM/Overture data covers that circle; 5 km once Overpass is reachable). 813 places: 569 in OpenStreetMap (105 of
them also in Overture), 244 from Overture alone; 1,323 doubtful ones in data/places/review/. Not on the site yet: next
step is choosing the area on the site.
Kodigehalli coverage test: Overture covers about half the apartments and
big places but only about 5% of small shops, so owner pins are the main route for groceries, bakeries and pharmacies.

## Data retention (automatic deletion)

- `backend/app/retention.py` lists every kind of short-lived personal data with how long it is kept. A clean-up runs at start-up and every 6 hours and deletes whatever is due, in every town.
- "I'm here" readings are stored rounded to about 11 m, deleted as soon as two phones agree and the shop is placed, and never kept longer than 30 days. Owner pin links are deleted 30 days after use or expiry. Answers on "Is this an apartment?" are deleted as soon as the apartment is decided, or after a year if it never is.
- The Privacy page's "Kept for a while" list comes from `GET /api/privacy/retention`, so the page always says what the code does. Add a new rule there when a new kind of temporary data is stored.

## Milestone 2: "Can't find your apartment? Add it"

- "My apartment" always offers "Can't find your apartment? Add it", carrying what the resident searched for to the form on Help check (`AddApartment`).
- Standing at or near the gate, they tap "I'm here, add it". `POST /api/area-apartments` checks the phone is within 5 km of Sowmya Sankalp and accurate to 150 m, and that the name is a name (no links or phone numbers). It then adds an `added-…` place waiting for a check, with their answer as the first "yes". The position is rounded to about 11 m, and who added it is not kept.
- Name variants ("Lakeview Nest Apartments" / "lakeview nest") count as the same place. Adding one that is already listed points to it, and adding one that is waiting counts as a "yes". One phone can have at most 3 additions waiting, and each connection can add at most 10 a day. An editor's addition is confirmed at once.
- After adding, a WhatsApp button asks neighbours to confirm. When three phones on two connections agree, `/api/area-places` sends the place in `added` and it joins the lists and My apartment. Start-up sync never retires `added-` places.

## Milestone 4: show coverage honestly

- Every Kodigehalli category list now opens with a strip showing how complete it is: how many are listed, how many are placed within 50 m, how many roughly, how many not yet, how many wait for neighbours, and how many residents confirmed this month. A bar shows exact / rough / none. It ends with "This list isn't complete yet. Help complete it →", which goes to the add form for that kind.
- The counts come from the public `GET /api/area-coverage` (counts only, no names or people), which uses the same rules as the editors' coverage page.

## Milestone 3: shops from residents and owners

- "Shop missing? Add it" is now in the Kodigehalli shop list footer and in the coverage guide's "Report a missing shop" links (for the 10 everyday kinds). It opens the form on Help check with the search and kind already filled in.
- A resident, or the shop's owner, standing at the shop picks its kind and name and taps "I'm here, add it". `POST /api/area-shops` uses the same checks, privacy and limits as apartments. A shop with the same name more than 300 m away counts as another branch, and "Stores" or "Mart" in the name doesn't make a different shop.
- Waiting shops sit with the apartments in "Apartments and shops waiting for a check", showing their kind and a "Yes, it's here" button. Once confirmed, they join the shop list and its distances like any other shop.
- Owners can still be sent a one-time pin link by an editor to place their shop exactly.

## Location first

- The Bengaluru neighbourhood page now opens with "Find shops and services near you". It offers two choices: "Use my location" or "Pick my apartment instead". There are badges for "Your location stays on this phone", "5 km around Kodigehalli" and "No sign-in". Motion is turned off when the phone asks for reduced motion.
- Inside the area (within 6 km of Sowmya Sankalp), the lists measure from the phone. Every category and shop stays the same. Places that aren't on the map yet still measure from Sowmya Sankalp. A slim "Around you · Live" strip has a Change button.
- Outside the area, it says how far away the phone is (for example, "You · 14 km · Kodigehalli"). The resident can type their area or pick a popular one, then ask for it. The thank-you screen has a WhatsApp share and the most-asked areas. Only the area name is sent (`POST /api/area-requests`), counted once per phone. The position never leaves the phone. Requests are deleted after 180 days, and the Privacy page lists this rule.

## Home & hardware shops

- The Kodigehalli "Home & hardware" list had only one shop, which a resident had added. **Why:** the list began as a hand-checked list, and the map import was only used to rescue apartments. The import also had no rule for hardware shops: OpenStreetMap's `shop=hardware` counted as "other retailers", and Overture's hardware category was ignored. So a category nobody had listed by hand stayed empty.
- `scripts/area_import.py --fill home-hardware` added 118 places from OpenStreetMap and Overture. 93 are listed straight away (hardware, glass and plywood, paints, tiles, electricals, lights, furniture). 25 that Overture is less sure of wait for residents on Help check. Company offices, appliance showrooms, nurseries and builders are left out. The map data has no hardware shop within 1 km of Sowmya Sankalp; residents can add the ones they know.
- Residents and owners can now add a hardware shop ("Shop missing? Add it" now offers Hardware). The list has filters for Hardware, Electricals, Lights & decoration, and Furniture & interiors.

## List banners and mini-map
- Each Kodigehalli list (map page list view and the resident page) opens with a banner in the category's colours:
  a drawn scene (our own artwork, never a photo that could pass for a real shop), a headline in English and Kannada,
  facts worked out from the list (how many places, the nearest, how many within 1 km) and the three closest places.
  Tapping one opens the full list and lights up that card.
- Lists with at least 8 exact map positions (not estimates, not places still measured from Sowmya Sankalp) get a
  "Show on mini-map" button: a drawn map with rings and a dot per place, coloured by type. Dots can be tapped or
  reached with the keyboard and jump to the card. No map tiles are loaded.
- Stacked lists (doctors, education, the home page block) and searches leave the banner out.

## Kodigehalli page top: one block
- The dark "Sowmya Sankalp Apartment" card, the List/Map/Copy link/Take a tour row, the category dropdown with
  Open now, and the Shops/Education chips are replaced by one green block: "Distances measured from <place> ·
  Change", 1/3/5 km, List/Map, ⋯ (copy link, tour, apartment page, city map), search, and a swipeable row of
  category pills with live counts ("All categories" opens the full sheet, which also holds the Shops/Education types).
- Change opens the apartment sheet: use my location, pick an apartment, or back to Sowmya Sankalp. Every count,
  pick, banner and card re-measures from there. Apartments not on the map yet say so and keep Sowmya Sankalp distances.
- Before anything is chosen, "Popular near you" shows the closest food, grocery, pharmacy and school instead of
  "No verified pins". Open now and Clear filters appear only once a category, type or search is on.
- On the map page the list no longer has its own apartment picker (the page's Change line is the one place).

## Kodigehalli lists filled from the map data

- Most lists began as hand-checked lists, so only hardware had been filled from the map data. Food had 15 places, cafés 8, groceries 23. `scripts/area_import.py --fill` now ran for 15 categories (groceries, medicines, bakeries, fruit & veg, food, cafés, clinics & hospitals, schools, tuition & preschools, salons, gyms, stationery, vehicle repair, banks, pet care): **2,381 places** from OpenStreetMap and Overture, of which 330 that Overture is less sure of wait for residents on Help check.
- New filters leave out web addresses, street names filed as shops ("Ramamurthy Nagar"), and shops filed under the wrong category (chocolate shops as restaurants, opticians as hospitals, cycle shops as groceries, snooker, car-company offices). A doctor Overture files as a lab shows as a clinic. OpenStreetMap's religion tag no longer turns a convent school into a church.
- Within 3 km the lists grew a lot (food 13 → 205, clinics 46 → 135, salons 10 → 55). Within 1 km they hardly changed: the map data has few shops right around Sowmya Sankalp, so those still come from residents ("Shop missing? Add it").
- The site bundle leaves out the server-only fields (sources, import batches, notes), so the bigger list costs ≈118 KB zipped on the Kodigehalli pages only.
- OSM data came from the official OpenStreetMap map API in small tiles (Overpass was unreachable). No Google Maps data.

## Help check: Apartments / Shops & services
- After the map-data fill, 341 shops waited for a check next to 246 apartments, so the apartments were buried. Help check now has two tabs, **Apartments** and **Shops & services**, each with its count. The shop tab has kind chips (Food, Salons, Groceries…) with counts.
- Everything is measured from the resident's own starting point (their apartment or saved location) and sorted nearest first: "About 50 m from My location". Without a starting point it measures from Sowmya Sankalp as before.
- Coming from "Can't find your apartment?" opens the Apartments tab; `?checks=shops` opens the shop tab (for sharing).
- Answer messages now say "is now on the list" for a shop instead of "in the apartment list".

## Near home: "Know a shop near you?"
- The map data has few shops right around Sowmya Sankalp. When a shop list has fewer than 10 places within 1 km of the resident's starting point, a green card under the list says so plainly ("Cafés: only 4 within 1 km of Sowmya Sankalp on our list") and offers **Add a shop near you** (the add form for that kind) and **Ask neighbours** (a WhatsApp message linking to the shop checks).
- Neighbours get credit: "N added by neighbours so far". `/api/area-coverage` now counts resident-added places per category (`added_by_residents`, waiting or confirmed).
- Lists with enough near home (groceries: 19 within 1 km) show no card.
- `scripts/e2e.sh` no longer hangs when it starts the server itself (`setsid -f`).

## Tailors, laundry & repairs
- A new Kodigehalli category with its own pill, banner, icon and list filters: Tailor, Laundry & ironing, Mobile shop & repair, Keys & shoe repair, Electrician, Plumber.
- `scripts/area_import.py --fill repairs-services` added 88 places from OpenStreetMap (shop=tailor/laundry/dry_cleaning/mobile_phone, craft=key_cutter/shoemaker/electrician/plumber…) and Overture (laundry service; tailors and phone shops by name in broad categories). 28 wait for residents to check. App-development companies, car washes, institutes and names containing phone numbers are left out.
- Only one is within 1 km of Sowmya Sankalp, so the list shows "Know a shop near you?". Residents can add one ("Tailor, laundry or repair" in the add form); the server picks the kind from the name (phone → mobile, iron → laundry, tailor → tailor…), otherwise "Repairs & services".

## One page top for My apartment and Doctors
- The My apartment page and the Bengaluru Doctors page now open with the same green block as the Kodigehalli map: "Distances measured from … Change", 1/3/5 km, then category pills (My apartment) or specialties (Doctors). Shared component `StartHead` in `PilotStart.tsx`.
- One starting point everywhere: My apartment used its own dropdown of checked apartments (`#home-pin`), separate from the map's choice. It now uses `useStart()`, so picking an apartment or "Use my location" on any page carries to the others.
- The lists on these pages no longer show their own "Choose your apartment" button (the block's Change opens the same sheet). The old shortcut row and km row on My apartment are gone; the full category list stays in the block's dropdown.
- Doctors in Bengaluru: the old area bar, OPD-now tick box and the empty "No doctors listed yet" box are hidden; the km choice is kept in the link (`&km=3`).

## Faster pages: Kodigehalli places load in two halves
- Before: every page, Pattikonda included, downloaded the whole Kodigehalli list up front (600 KB, 122 KB compressed), because the home page's "Help check" card imported the Help check page and with it the lists. The card now lives in `pages/HelpCheckCard.tsx`; the main bundle went from 270 KB to 196 KB (83 → 61 KB compressed) and other towns load no Kodigehalli data.
- Kodigehalli pages get the places within 3 km of Sowmya Sankalp plus every apartment (278 KB, 54 KB compressed). The other ~2,000 places (385 KB, 71 KB compressed) load only when needed: 5 km, a starting point away from Sowmya Sankalp, search, coverage, the offline copy and the Doctors page (5 km by default).
- How: `slimAreaLists` in `vite.config.ts` serves `kodigehalli.json?near` to `areaData.ts` and builds `?far` as its own file; `loadFarPlaces()` / `useFarPlaces(need)` in `areaData.ts` fill the same lists in place and re-render (through `useConfirmedRows`). Node and the tests still read the whole file.
- Test: "places beyond 3 km load only when a list can reach them…".

## Fix: a Coorg OYO listed as a Kodigehalli café
- Overture had "OYO 10918 Home Coorg Coffee Nest" (a closed hotel in Coorg) pinned 300 m from Sowmya Sankalp with no category; `--fill cafes-juice` made it a café from the word "Coffee", and Overture's 85% score let it show without residents checking it. The Map button then searched Google by name and opened Coorg.
- Removed it and two office canteens (Accenture, Ericsson cafeterias). 16 more places that Overture filed with no category are now `check: true`: hidden until residents confirm them.
- `area_import.py`: rows whose kind is only guessed from the name (no Overture category) are marked check, even when Overture is sure; OYO, homestay and any "cafeteria" names are skipped.

## Kodigehalli category banners · 20 December 2026

- All 24 categories use AI-generated sample scenes with bilingual captions and alternative text.
- The directory serves 480px and 960px WebP files. See [image sources](PHOTO_SOURCES.md) for details.
- The data notes (OpenStreetMap / Overture credits, "not verified" line, distance counts) moved from the top of the
  list to the bottom, in smaller text.

## Search Console: Not found (404) and Blocked by robots.txt
- Checked the live site: all 318 sitemap addresses (364 pages after following links) return 200, and none are blocked by robots.txt.
- Found one real 404: the shop-owner pin link `/pin` (and `/bengaluru/pin`) worked in the app but the server answered 404, because `pin` was missing from the server's route list. It's now a known page and marked noindex (private one-time link).
- New test: every page in `App.tsx` must be known to the server (`seo.ROUTES` + `locations.RESERVED`), so a new page can't quietly return 404 again.
- "Blocked by robots.txt" covers form and private pages that are blocked on purpose (search results, post forms, society space, owner pages). No change needed.

## Map opens the exact spot; "Not here / closed?" on every card

- Map button: places with a known position (OpenStreetMap, Overture, pilot pin, people standing there — about 93% of
  the Kodigehalli list) open Google Maps at those coordinates instead of a name search; Walk uses them as the
  destination. Places without a position (or only an estimate) still search by name. Only our own coordinates are sent.
- "Not here / closed?" under each card: Closed for good / Not at this spot. Three phones on two connections hide the
  place (kept, not deleted); an editor's report hides it at once. A phone can take its report back.
  Hidden places are left out of every list (`withPositions`) and show under "Changed without an editor" with Restore.
- Backend: `area_places.gone_on/gone_by`, table `area_place_gone` (migration 0083), `POST/DELETE /api/area-gone/{ref}`,
  `POST /api/admin/area-gone/{ref}/restore`; reports deleted once hidden or after a year (privacy page lists it).

## Hospitals and auto-repair banners now photographed in India
- The hospital banner (a ward in Spain) and the auto-repair banner (tyre repair in Cameroon) visibly showed another country.
  Replaced with a blood-pressure check in Howrah, West Bengal (Biswarup Ganguly, CC BY 3.0) and a roadside tyre shop in
  Tamil Nadu (Superbmust, CC BY-SA 3.0). The three close-ups shot abroad (tea, pencils, a dog) stay, since nothing in them looks foreign.

## Cleaner place cards; README brought up to date
- Cards are flat and white: no pink wash, coloured glow or side bar; a thin grey border and a faint shadow.
  Colour stays in the icon tile and the small type label.
- Edit info and Not here / closed? moved behind a ⋯ corner button (`CardMore.tsx`), so each card is one row shorter:
  type, name, area, then distance + Map. Choosing Not here opens its two choices along the bottom of the card.
- README: Bengaluru (Namma Ooru) and the Kodigehalli pilot in Status, "Recently added" and the roadmap, with three
  new phone screenshots in `docs/images/`.

## Walking time, distance headings and ★ My places
- Cards show a rough travel time instead of "Within …": "7 min walk" (about 80 m a minute, from the list's distance band)
  up to 1.5 km, then "6 min by auto" (about 18 km/h). The band stays as the tooltip; estimated positions keep "≈".
- Lists sorted by distance get headings: Next door (under 500 m), Short walk (up to 1.5 km), Auto ride (beyond 1.5 km).
- A ☆ on each card saves the place to **My places** (kept only on the phone, `favourites.ts`); the row sits at the top of
  that category's list with walking times, and tapping a place scrolls to its card.
- Editors' "I'm here" button moved under the place name so the corner buttons don't cover it. Kannada text throughout.

## Open now and Call on Kodigehalli cards
- New `scripts/place_details.py` collects, for the places already in the list, OpenStreetMap opening hours and phone
  numbers (Overpass) and Overture Maps phone numbers (public S3 release). Nothing from Google Maps. Result:
  `data/places/details/kodigehalli.json`, one place per line: 1,610 places, **83 with hours, 1,565 with a phone**.
  Phones are only kept for shops and services (never apartments, parks, temples or stops), and only if they look like
  real Indian numbers (+91 mobile or landline with STD code).
- `openingHours.ts` reads the common OSM forms (24/7, day ranges, split shifts, past midnight, "Su off"; PH skipped) in
  Indian time, whatever the phone's own clock zone. Anything it can't read for certain (week-of-month like Sa[2,4],
  typos like "12.00-1.00") shows **no badge** rather than a wrong one: 78 of the 83 are readable.
- Cards show **Open · till 11 pm** (green dot), **Closed · opens tomorrow 7 am** (amber dot) or **Open 24 hours**, and a
  **Call** button (`tel:`) next to Map. Kannada: ತೆರೆದಿದೆ · ರಾತ್ರಿ 10ರವರೆಗೆ / ಮುಚ್ಚಿದೆ · ನಾಳೆ ಬೆಳಿಗ್ಗೆ 9ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ / ಕರೆ.
  The list's credits say where hours and phones come from and to call ahead.
- The details live in `data/places/details/`, which the server's area loader doesn't read (it loads `data/places/*.json`).
- Tests: e2e with a fixed clock (Monday noon and 11:30 pm, English and Kannada), unreadable hours show nothing,
  apartments never get Call.
- Next: Veg / Non-veg and the type of food on restaurant cards (OSM `diet:*` and `cuisine`, Overture categories).

## Veg / non-veg and type of food on Kodigehalli food cards
- `scripts/place_details.py` now also collects food details for restaurants, cafes and bakeries: OSM `cuisine` and
  `diet:*` tags (Overpass), the Overture category (e.g. `indian_restaurant`, `vegetarian_restaurant`,
  `chicken_restaurant`), and, only where neither source says, what the place's own name says outright.
  Result in `data/places/details/kodigehalli.json`: **584 of 1,018 food places** now have a type of food or a veg mark
  (558 with a type of food, 90 with veg / non-veg: 21 pure veg, 31 veg options, 6 veg & non-veg, 32 non-veg).
  Sources: 283 Overture, 144 OSM, 133 name only, 24 mixed. Hours and phones did not change (83 / 1,565).
- Honest rules: "Pure veg" only from OSM `diet:vegetarian=only`, Overture's vegetarian category, or a name with
  "Veg" / "Pure Veg" / "Vegetarian" / "Jain"; "Non-veg" only from OSM or a name with chicken, mutton, meat, fish,
  kebab, shawarma, military or non-veg. "Udupi", "Biryani" or "Grill" never decide veg / non-veg.
- Cards show the familiar mark (green square and dot, or brown square and triangle) with "Pure veg", "Veg options",
  "Veg & non-veg" or "Non-veg", and the small label says what they serve ("Biryani", "Snacks · Momos") instead of a
  plain "Restaurant". Kannada: ಶುದ್ಧ ಸಸ್ಯಾಹಾರ / ಮಾಂಸಾಹಾರ / ಬಿರಿಯಾನಿ / ದಕ್ಷಿಣ ಭಾರತೀಯ.
- Food lists get a chip row: All · Pure veg · Non-veg · the commonest kinds of food (Indian, Biryani, South Indian, …).
  A picked chip shows a note that only places whose food is known are listed. Typing "momos" or "biryani" in search
  finds places that serve it. The credits under the list say where food details come from.
- Tests: e2e for the marks, labels, chips (Pure veg, Biryani, All), search by food, and Kannada.
- Next: real place photos only where an honest, licensed one exists; the wrong-place sweep (M3).

## Wrong-place sweep (Kodigehalli)
- New `scripts/area_sweep.py` looks for more cases like the Coorg OYO: places Overture pins near Sowmya Sankalp whose
  **own address** is elsewhere. It reads the addresses of all 1,971 Overture rows in the list from the public Overture
  release. (Overture's `operating_status` marks nothing closed here, so that check finds nothing yet.)
- **11 removed**, address in another town: Apollo Pharmacy (Dandeli, Davanagere), Bank of Maharashtra (Hassan), a car
  shop (Shimoga), an electrical shop (Udupi), a medical store (Devanahalli town), a garage on Mysore Main Road
  (Kanakapura), Fresh Mart (Navi Mumbai), Fresh and Honest Cafe (Coimbatore), Kesari punjab (Rajasthan), and a
  person's name filed as a restaurant ("…, Chittoor AP").
- **20 more hidden** (`check: true`, shown again once residents or an editor confirm), address in a distant part of
  Bengaluru: e.g. Gobble Grill and Marudhar Pharma (Cambridge Road, Ulsoor), both shown just 750 m away before; Okinawa
  (Rajajinagar), Narayana Hrudayalaya (its 258/A address is the Bommasandra campus), Sarvodaya (JP Nagar), Kadai
  (Hennur), Karma & Kurry (Yelahanka), Max Muller High School (Girinagar), "Nandhini Restaurant Jayanagar".
- Honest limits: PIN codes alone are not used (Overture gives local places wrong ones, such as 560097), and names like
  "Udupi" or "Hyderabad" are food styles, never a reason. Three rule hits were checked by hand and kept (a hotel name
  "Udupi Parkk" as a landmark, "opposite Mysore Cafe", a chain listing all its branches).
- Tests: `backend/tests/test_area_sweep.py` (rules, local places left alone, the swept places gone or hidden).
  The area-data skill now says to run the sweep after every import.
- List now 3,201 places. Next: real place photos only where an honest, licensed one exists.

## Vaikunta Ekadasi wishes (Dec 2026)
- The festival card on the Tirumala page and the Home link (shown 20–29 Dec 2026) now carry Vaikunta Ekadasi
  wishes and blessings for everyone going for darshan, in English, Telugu and Kannada. e2e checks both.
## Distances you can trust (Dec 2026)
- Cause of "Diya Academy says 7 min by auto, but it's 1.4 km": 212 visible Kodigehalli places had no map position,
  only a rough distance someone estimated (Diya: 2 km). Cards showed that guess as an exact travel time and section.
- Data: 5 of them now have Overture positions (strict match: near-exact name, the only one within 7 km, within 1 km
  of the old guess). Diya Academy is 1.29 km from Sowmya Sankalp, so it's "19 min walk" under Short walk. Oceanus
  Classic's match was a real-estate office, so it stays as the owner gave it. 13 placed rows had a band 250–500 m
  off their own position; bands now always follow the position.
- Cards: a place not on the map shows "≈ 2 km" and "Not on the map yet · rough distance" (Kannada too), never a
  travel time. "I'm here" gives it an exact position. e2e covers Diya and an unplaced school.

## Vaikunta Ekadasi across India (Dec 2026)
- During the festival window the Tirumala page adds "Vaikunta Ekadasi across India": Tirumala, Srirangam,
  Bhadrachalam and Parthasarathy Temple (Chennai), in English, Telugu and Kannada, plus a "Temples near you" link
  to the town's own temples list. Facts are from Wikipedia; links go to the temples' own sites where Wikipedia
  lists one that works (Parthasarathy's is dead, so it links to Wikipedia). No timings or crowd figures. Leaves on 30 Dec.

## Bengaluru lists in search (sitemap fix)

- Bug: `/bengaluru/shops`, `/education` and `/doctors` were left out of the sitemap and marked `noindex`. The
  "empty section" check (`seo.empty_pages`) counted only the `places` table, but the Kodigehalli lists live in
  `area_places`, so the pages looked empty to search engines.
- Fix: `area_places.section_counts` adds the Kodigehalli list (only that area: `SEO_AREA`; Ayyappa Nagar stays
  off) to the check. The three pages are back in the sitemap, each with its Kannada address (`?lang=kn`).
- Search text: titles and descriptions name Kodigehalli and KR Puram, with live counts ("1,707 places … 631
  restaurants"). The page HTML search engines read first lists the nearest 25 places of each category under
  headings such as "Pharmacies and medical stores near Kodigehalli, KR Puram", with locality and rough distance,
  plus a schema.org `ItemList` (Restaurant, Pharmacy, School…; positions only from OpenStreetMap/Overture). It is
  the same list the app shows, with no hidden text. Places residents marked closed drop out.
- After deploy: resubmit the sitemap in Google Search Console.

## Whole of Bengaluru, step B1: city data and nearby API

- `data/places/city/bengaluru.json.gz` (2.1 MB): 50,607 places within ~28 km of the city centre, from Overture Maps
  Places with the Kodigehalli rules (confidence ≥ 0.5, no name-only guesses), plus 1,719 localities (Overture
  divisions) with Kannada names: Hoodi ಹೂಡಿ, Whitefield ವೈಟ್‌ಫೀಲ್ಡ್, KR Puram ಕೃಷ್ಣರಾಜಪುರ, Immadihalli ಇಮ್ಮಡಿಹಳ್ಳಿ…
  Each place's "area" is its nearest locality.
- Scripts: `scripts/city_import.py` (grid merge, 15 s for the city), `scripts/overture_fetch.py --localities`,
  `scripts/osm_tiles.py` (OSM tile by tile; the public Overpass server refused this machine, so OSM isn't in yet).
- Server: the city list loads into `area_places` as area `bengaluru-city` (bulk sync, ~2 s first time, 0.4 s when
  unchanged; migration 0088 indexes position). "Not here", "I'm here" and saved positions work for every place.
  The web process keeps only the localities in memory.
- `GET /api/nearby?lat&lon&radius&category`: places around any point, nearest first, with the distance from that
  point; the Kodigehalli list is merged in and wins over the same place in the city list. Outside the city it
  answers `covered: false`. `GET /api/localities` lists the areas. 20–40 ms for one category, < 0.5 s for all.
- No screen changes yet. The locality picker is step B2 (see ROADMAP.md, "Coming next").

## Whole of Bengaluru, step B2: Choose your area

- The "Measure distances from…" sheet now has **Or choose your area**: quick picks (Whitefield, KR Puram, Hoodi,
  Marathahalli, Indiranagar…) and a search over all 1,719 Bengaluru localities, in English or Kannada ("indira",
  "ಹೂಡಿ"). The choice is remembered on the phone, like an apartment.
- **Use my location** now works anywhere in Bengaluru (within 30 km of the centre), not only within 6 km of
  Kodigehalli. Outside the city it says how far away you are and offers "Ask for your town".
- Starting points more than 2 km from Sowmya Sankalp use the whole-city list (`/api/nearby`): the same cards
  (type chips, walking/auto time, Map, Call where known, My places star, "Shop missing? Add it"), a note that
  the data is open map data not yet visited by Mana Ooru, and Overture/OSM credits. Places from the
  hand-checked Kodigehalli list are marked "Local list". Nearer starting points keep the bundled Kodigehalli list.
- Category pills and "Popular near you" count from the new `GET /api/nearby/summary` (per category: count and
  nearest). `/api/nearby` takes several categories at once (`category=schools,colleges`).
- Places in the Kodigehalli list labelled only "Kodigehalli" now show their nearest real neighbourhood
  (e.g. Whitefield) in the city lists.
- Still to do: page titles/breadcrumbs say "Kodigehalli" (B3 brings per-locality pages); OSM for the whole city (B4).

## Whole of Bengaluru, step B3: search pages per area

- New pages `/bengaluru/near/<area>` ("Shops, schools and hospitals near Whitefield") and
  `/bengaluru/near/<area>/<category>` ("Pharmacies and medical stores near Hoodi, Bengaluru"), in English and
  Kannada (`?lang=kn`: "ಹೂಡಿ ಬಳಿಯ ಔಷಧಾಲಯಗಳು").
- Only where the open map data has enough real places: an area needs 100+ places within 3 km and a real area name
  (with a Kannada name; no "2nd Stage", "Block", "Ward" or numbered names); a category page needs 10+ places.
  Areas whose centres are within 400 m share one page (the better-known name). Today: ~715 areas, ~6,400
  category pages across 10 everyday categories (pharmacies, hospitals, schools, restaurants, groceries, bakeries,
  salons, gyms, preschools, banks).
- Search engines read the nearest 40 places with locality and distance, links to the area's other categories
  and to nearby areas, the OpenStreetMap/Overture credit and a schema.org ItemList. Figures are exact counts.
- In the app, an area page starts distances from that area (the same as "Choose your area"; Change undoes it) and
  shows the usual cards. `GET /api/near/<slug>` gives the area, its category counts and nearby areas.
- Any area chosen by name now uses the whole-city list (it includes the Kodigehalli places, marked "Local list");
  apartments and "My location" near Kodigehalli keep the bundled list.
- After deploy: resubmit the sitemap in Google Search Console.

## Whole of Bengaluru, step B5: monthly refresh, and an "All areas" page

- **Monthly refresh.** `scripts/city_refresh.py` finds the newest Overture Maps release, fetches Bengaluru's places
  and localities, rebuilds the city list with the same rules (`city_import.py`) and compares it with the current one:
  new, gone, moved (100 m+), renamed, per category. A place Overture gave a new id (same name and category within
  150 m) keeps its old id, so saved positions and checks stay with it. It refuses to write a list that lost more than
  15% of the places (or of a big category). The city file now records its `release`.
- **GitHub Action** `.github/workflows/city-refresh.yml` runs it on the 22nd of each month (or by hand from the
  Actions tab) and opens a pull request with the summary; nothing changes on the site until the owner merges.
  Needs the repository setting "Allow GitHub Actions to create and approve pull requests" (otherwise it pushes the
  branch and says so).
- **First refresh (in this PR):** release 2026-11-18.0 → 2026-12-16.0: 50,607 → 56,308 places (+8,791 new,
  −3,090 gone, 108 kept their old id). The site adds and retires them at deploy (`app.bootstrap`).
- **All areas page** `/bengaluru/near`: the 718 area pages A to Z, with English/Kannada search, popular areas and a
  letter bar; server-rendered for search engines (in the sitemap, Kannada alternate), linked from every area page
  (breadcrumb and footer link) and from "Where are you?" ("Browse all areas, A to Z"). API: `GET /api/near`.

## Whole of Bengaluru, step B4: OpenStreetMap in the city list, and one page per area spelling

- **OpenStreetMap for the whole city.** `scripts/city_refresh.py --fetch-osm` fetches OSM tile by tile
  (`scripts/osm_tiles.py`, public Overpass server) and merges it with Overture: the same place in both keeps OSM's
  position; OSM-only places (small shops, bus stops, apartment blocks) join the list. Overpass refuses Claude's build
  container, so the monthly GitHub job (`.github/workflows/city-refresh.yml`) does it; it can also be started by hand
  (Actions → City refresh → Run workflow). If OSM can't be fetched and the current list has OSM places, nothing is
  written (no place is dropped).
- **Ids kept across sources.** A place that comes back under another id (Overture renumbering, or OSM's id after a
  merge) keeps its old id when the name matches loosely within 150 m, so saved positions stay. Tried with an OSM
  download of north-east Bengaluru: +3,303 OSM positions, 608 ids kept, only 62 places gone.
- **Area spellings.** "Bellandur"/"Bellanduru", "JP Nagar"/"J.P Nagar", "Shanti Nagar"/"Shanthinagar" and 11 more
  pairs (centres within 2.5 km) now share one page (718 → 704 pages); the usual English spelling wins
  ("Bellandur", "Rajarajeshwari Nagar") and the other address redirects (301). Same names far apart (two
  "Ambedkar Nagar"s) stay separate.
- **Owner's corrections of area names** (`area_places.AREA_FIXES`): "A Adugodi" is not a place, it is Adugodi
  (near Koramangala). It leaves "choose your area" and the area pages (`/near/a-adugodi` redirects to
  `/near/adugodi`), and its 60 places are labelled Adugodi. The city import applies the same list.

## Second city: Hyderabad (Telugu and English)

- **City list.** `data/places/city/hyderabad.json.gz`: 40,253 places within 20 km of the centre (Overture
  2026-12-16.0) and 1,566 localities, 258 with Telugu names (Overture/OSM `name:te`). The import scripts take
  `--lang te`; the file records `"lang"`, and the monthly job (`city-refresh.yml`) now refreshes Bengaluru and
  Hyderabad one after the other (one town failing doesn't stop the other).
- **Town.** `hyderabad` starter town (Telangana, second language Telugu, market prices from Bowenpally), created as a
  **draft**: reachable at `/hyderabad`, but noindex and out of the sitemap until published in admin → Towns.
- **Home.** "Where are you?" area search (English or Telugu), popular areas, "Use my location", category chips and a
  1/2/3/5 km radius; the list is the same whole-city list as Bengaluru's. Saved area and position are kept per town.
- **Area pages** `/hyderabad/near/<area>/<category>` and `/hyderabad/near` (A to Z) in Telugu and English (211
  areas), server-rendered, with their own sitemap entries once the town is published.
- Area pages now prefer well-known areas when two localities are close together (`NEAR_PREFER`), so Madhapur gets its
  page instead of Kavuri Hills. In Bengaluru this gives Jayanagar a page and drops Byrasandra (still 703 pages).

## More Telugu cities: Vijayawada and Visakhapatnam

- **City lists** `data/places/city/vijayawada.json.gz` (14 km around the centre: 4,097 places, 230 areas, 92 with Telugu
  names) and `visakhapatnam.json.gz` (16 km: 5,342 places, 416 areas, 90 with Telugu names), from Overture
  2026-12-16.0. OpenStreetMap comes with the monthly refresh, which now covers all four cities (timeout 5 hours).
- **Towns** `vijayawada` (NTR district; Agmarknet market "Vijayawada", district "Krishna") and `visakhapatnam`, both
  Telugu, **draft**. Emblems: Prakasam Barrage with Indrakeeladri hill (Vijayawada), a lighthouse (Visakhapatnam).
- Same home ("Where are you?"), lists and area pages as Hyderabad: 28 area pages in Vijayawada and 62 in
  Visakhapatnam (an area needs a Telugu name and 100+ places within 3 km). Benz Circle, Governorpet and One Town are
  not in Overture's area list, so they have no page yet.
- Telugu "in the city" text: a joiner only after a final ్ (హైదరాబాద్‌లోని, విజయవాడలోని).

## Database moved from Neon to Render Postgres

- 21 Dec 2026, 13:54 IST: Neon's free plan refused all connections ("exceeded the quota"), so the site returned 502.
- New database `manaooru-db` on Render (Basic-256mb, Singapore, PostgreSQL 17, 5 GB), next to the website.
- `python -m app.backup` with `RESTORE_LATEST=1` restores the newest nightly backup from the private R2 bucket into an
  empty database (refuses a database that already has tables). Tried locally: 106 tables, 113,228 place rows.
- Lost: whatever residents/editors added between the 02:01 IST backup and the outage.

## Database restore: schema rights for the website
After the move to Render Postgres the restore recreated the `public` schema as the backup job's login. The website logs
in as another user of the same database, so it saw no tables ("no schema has been selected to create in") and the site
returned 502. `app.backup` now re-grants the public schema, its tables and future tables to every login after a restore,
and `FIX_GRANTS=1` on the backup job does only that, without touching data. The database accepts internal connections only.

## Outage alarm, database health and Telugu city launch prep (21 Dec 2026)

After the Neon outage (site down about 2 hours, noticed only from a screenshot):
- **Outage alarm** `.github/workflows/uptime.yml`, run by GitHub every 10 minutes: `/api/health` must answer 200
  (five tries, 30 s apart). A failed run makes GitHub email the owner (Settings → Notifications → Actions, email on).
- **Morning check** (08:47 IST, and on "Run workflow"): the nightly backup is under 30 hours old, the database is
  under 80% of its disk, and `www.mana-ooru.com` and `http://` both end at `https://mana-ooru.com/`.
- **`GET /api/health/status`** (`app/ops.py`): database size against the plan's disk (`DB_LIMIT_GB`, default 5),
  time and age of the last backup. The backup job records each backup in `site_settings["ops_status"]`.
- **Database**: production now runs on Render Postgres `manaooru-db` (Basic-256mb, Singapore, PostgreSQL 17). The
  website and the backup job use the same Internal Database URL. Restored from the 02:01 IST backup of 21 Dec.

Telugu cities:
- **Vijayawada and Visakhapatnam live as drafts** (PR #267): 4,097 and 5,342 places, 28 and 62 area pages.
- **Market prices**: checked on data.gov.in. Agmarknet lists "Vijayawada APMC" under district **NTR**, not
  Krishna, so the town now imports from NTR (existing databases are corrected once, only if they still say
  Krishna). Visakhapatnam is "Visakhapatnam APMC" in district Visakhapatnam, already right.
- **Launch checklist** `docs/CITY_LAUNCH.md` and **Telugu review sheets** `docs/telugu-review/<city>.csv`
  (every area, its Telugu name now, whether it has a page, an empty column for the corrected name), made by
  `python3 scripts/city_review.py`. Hyderabad 258, Vijayawada 92 and Visakhapatnam 90 areas have Telugu names.

## Delivery plan after #270 · 21 December 2026

- Added the [16-milestone plan](PRODUCT_ROADMAP.md), [project context](PROJECT_CONTEXT.md), [pilot comparisons](COMPETITOR_ANALYSIS.md), [listing quality rules](DATA_QUALITY.md), [Mana AI proposal](AI_ARCHITECTURE.md) and [release checks](RELEASE_CHECKLIST.md).
- #270 merged monitoring, the Vijayawada market correction and Telugu review preparation. Publishing the draft cities and confirming alert delivery are separate tasks.
- M1.1 next. Exercise successful and failed restores in isolation. No recovery drill or deployment is claimed by this planning update.

## M1.1 · Recovery checks

- Added a disposable PostgreSQL 17 CI job using synthetic records, a local archive and a separate application login. It checks the revision, counts, edited names, health, nearby search, town boundaries, draft visibility and reversible writes.
- The job rejects nonempty targets and truncated archives. Restore failures now stop the job without printing connection details. Explicit replacement downloads and preflights the archive before dropping the schema. The drop itself remains outside the restore transaction.
- Run evidence belongs in the recovery job log. This exercise does not access a production database or test private storage.

## M1.1 results and M1.2 runtime monitoring

- [#272](https://github.com/rajuerladinny/Mypattikonda/pull/272) passed all five checks. [PostgreSQL 17 drill](https://github.com/rajuerladinny/Mypattikonda/actions/runs/50793919575/job/156750818158) restored a 437,133-byte synthetic archive with 106 tables in 0.56 seconds. The simulated snapshot age was 2.29 seconds. These figures are not production recovery targets. Backend suite passed 642 tests.
- [Runtime health](RUNTIME_HEALTH.md) adds a bounded process-local API sample, connection use, four worker cycle monitors, admin-only details, an outage workflow check and a retryable panel in Admin → Stats. Local simulations covered an alert followed by recovery.
- Next verify notification receipt, source-level freshness and failure handling. Review provider cost inputs before adding historical spend. A private production-backup exercise remains separate.

## M2.1 · Search published city lists

- Extend the submitted search page with up to 24 city matches. Match words across names, locality, type and translated category terms. Group close copies, keep separate branches and prefer corrected map positions.
- By default the request carries no origin. With a valid city origin the visitor can choose 1, 2, 3, 5 or 10 km. The radius applies to the city section. Existing directory, Kodigehalli, bus and offline suggestion flows remain separate.
- Test synthetic data across all four cities and keep draft city discovery disabled. No town publication changes or migrations. Remaining work includes broader spelling, hours and result reconciliation. M1 alert delivery and cost history remain open.

## M2.2 · Smarter category keywords

- Share data/search-keywords.json between city search and the Kodigehalli list. Recognise everyday phrases, local-language terms and common misspellings. Limit automatic spelling expansion to long Latin category words.
- “Near me” removes filler words only. City distance filtering still requires an explicit radius. Opening hours, directory-wide aliases and cross-section reconciliation remain open.

## M2.2b · Hours, ranking and repeated listings

- Open now uses directory hours and readable Bengaluru schedules in Indian time. Unknown hours stay visible in ordinary search. Bus results are independent.
- Prefer category hits over incidental mentions after exact and prefix name matches. Check city schedules before the 24-card display limit, with up to 96 posted candidates.
- Prefer the directory, then neighbourhood results, then city matches for the same map ID or normalised name and pins within 50 metres. Preserve distant branches and unlocated names.
- More city schedules, full alias reconciliation and field checks near Kodigehalli remain open.

## M2.2c · Bengaluru aliases and radius consistency

- Use the same Bengaluru alias groups for submitted directory, city, neighbourhood and resident-tip searches. Keep apartment directions local. Q-Mart retains its resident landmark without an assumed distance.
- Include corrected pins in Nearby even when imported coordinates were outside the circle or missing. Exercise 2,999 m and 3,001 m from Sowmya Sankalp, moved pins, hidden records and a wider 5 km query with synthetic fixtures.
- Read explicit daily AM/PM ranges from existing schedules. No new hours or positions were inferred. Broader coverage still requires posted source data.

## M3 · Listing quality

- M1 recovery and monitoring (#272–273) and M2 city search through aliases and radius consistency (#274–277) merged. M1 notifications, provider trends and M2 recent queries and broader transliteration remain open.
- Migration 0089 adds optional town-scoped import identity and field reviews on places. Existing rows have no import key. Check older imports manually before resubmitting. An unchanged CSV row or the same source and source_id is skipped after its first keyed import. A changed row without a stable key may become a separate draft.
- Editor → Listing quality shows draft and published listings by category, current field evidence, pending claims, owner changes and corrections. Map closures stay separate from directory identities. Existing Inbox, Shop owners and Activity handle decisions and undo.
- Check names, contact details, hours or map coordinates separately. Source and date appear on public details, with private reasons kept in the editor. Changed values invalidate checks. After 90 days a reviewed schedule needs a new check. General listing verification cannot confirm individual fields.
- Next validate deployment, link older imports carefully, expand localisation of editor controls and continue with M4 personalised home.

## M4.1 · Personalised home

- Keep search first. Add Home, Nearby, Community and My Ooru below the hero, with up to four ordered shortcuts and a reset. Hide unavailable sections. A selected city area links to its shops, with the Bengaluru pilot retained for Kodigehalli.
- Preserve the existing Bengaluru resident storage key and separate other towns. Saved directory listings and six optional recent views stay on the device. Disabling history clears it without touching bookmarks or the separate neighbourhood search history.
- Phone tests exercise keyboard selection, cross-town isolation, language changes, resetting, saving and erasing views. Dark colours apply to the new panel only. The next step is M4.2, followed by M5 local answers.

### 22 December 2026 · M4.2 and M5.1

- #280 and #281 merged. Render marked the #281 merge live. Browser CI covered the selected Saved tab, temple links and keyboard search. Physical device QA remains open.
- M5.1 is a review build. The home entry opens a mode of Search, keeping the existing server route. Questions are parsed on the device. The speech service depends on the browser. No model or new database is required.
- Synthetic Playwright scenarios cover multilingual questions, unit conversion, missing comparisons, unknown hours, area selection and expired releases. See the PR checks for results.

### 22 December 2026 · M5.2 review

- PR #282 merged and Render reported the merge live. No live-data accuracy claim.
- M5.2 keeps questions local to the browser after speech recognition. Additional Playwright fixtures cover dates, unavailable quantities, locality confirmation, unknown hours, expiry and a simulated Telugu microphone. See CI for results.
- No new settings, model requests, roles, schema or routes. Physical-device voice QA remains open.

## 22 December 2026 · M5.2 deployment confirmed

- [PR #283](https://github.com/rajuerladinny/Mypattikonda/pull/283) merged into `main` as [8b86279](https://github.com/rajuerladinny/Mypattikonda/commit/8b86279714ab06dd4a1d4998614cdfa97e382060). Render reported that same commit live in deployment `dep-dckuu3ijnfac73bkvf3g`.
- [Final PR checks](https://github.com/rajuerladinny/Mypattikonda/actions/runs/50961171703) passed all five jobs. The browser suite passed 315 tests and the backend passed 658 tests with 42 warnings. The frontend build, Rust/Wasm and recovery checks passed.
- The pilot now covers pharmacies, supermarkets, bakeries and hospitals. It asks for confirmation on unclear locations, distinguishes historical crop prices from exact-day reports, and removes expired Tirumala booking releases.
- Automated tests used sample records and simulated Telugu speech. Physical microphone testing and live-data accuracy checks remain open.

## 22 December 2026 · Bengaluru map heading fix (merged, #284)

- The heading, browser title and coverage line now follow the starting point. A phone position uses an approximate nearby locality or a neutral fallback. The original pilot label belongs to the default starting point.
- Phone tests use synthetic areas to cover GPS, saved area selection, radius changes, reload, reset and Kannada fallback. Check the PR for CI results. Live GPS at the reported site remains unverified.

## 22 December 2026 · M6 Area updates (released)

- `/updates` puts outages, road changes, notices, clinic tokens, events (next 7 days) and residents' lost, found and notice posts in one feed. Each shows its source and end time. Items leave when they end, also while the page is open.
- A notice with no end time leaves the feed after 2 days (power, water) or 14 days (road, health, general), and the page says so. It stays on the Notices page.
- With an area chosen, only that area's and city-wide items show. Free text in a notice's Area box counts as an area only when it exactly matches one area's name.
- The same notice posted twice (same kind, title, area and overlapping time) shows once. An editor's or association's notice wins over a resident's report.
- Alerts: one per notice. Publishing again, repeating the same notice within 24 hours or publishing one that has ended sends nothing. A phone that was off isn't told about a cut that is over. Alerts can be turned on, moved to another area or stopped from the feed. Other alerts are kept.
- Migration 0090 adds `notices.alerted_at` and lets residents report a notice (three reports hide it until an editor checks). Notices already published are marked as alerted.
- Bengaluru's live traffic feed is not merged in; it stays on the Notices page until its provider's terms are checked. Events do not send alerts on their own yet.
- Found while reviewing: the outage alarm is set for every 10 minutes, but GitHub ran it only twice on schedule between 21 December 11:47 and 22 December 03:41 UTC. See the outage alarm section below.

## 22 December 2026 · "Is it just me?" and "Power is back" (released)

- Power and water notices on `/updates` have two buttons: mine is out too, and it's back. The card shows how many said each in the last 12 hours. One answer per phone; it can be changed or taken back.
- When the last three answers all say it's back, from at least two connections, the card says so, stays 2 hours and then leaves the feed. One "still out" reopens it. A second notice of the same cut goes with it; a cut that starts later is listed and alerted as new.
- City-wide notices and notices longer than a day only show counts, so a few neighbours can't end them for everyone.
- The Notices page and other pages still follow the notice's own end time. Editors see the answers in the notices table and decide.
- Migration 0091 adds `outage_answers`: keyed hashes of the phone and connection, no location, deleted after 7 days (listed on the Privacy page).
- The buttons need a published notice. A cut nobody has reported still goes through "Report a problem" and an editor.

## 22 December 2026 · Outage alarm, corrected (released)

- GitHub can't be relied on for a 10-minute check: it skips most scheduled runs. Its docs say scheduled runs can be delayed or dropped.
- Render's own health check is the main alarm. It is free, asks `/api/health` every 5 seconds and restarts the site when it fails. Render's event list shows it caught two stalls on 22 December (00:56 and 01:06 UTC, about 30 seconds each).
- GitHub stays as a free second look from outside, three times an hour at best, plus the morning backup, size and redirect check.
- A paid Render job every 10 minutes (minimum about $1 a month) was considered and left out to keep costs down.
- [ ] Owner: check that Render's failure emails are on and that the two 22 December failures arrived.
- [x] Find why the site stalled: see the next section.

## 22 December 2026 · Area pages no longer stall the site (released)

- **Cause of both stalls:** a burst of visits to hundreds of `/near/` area pages, probably a crawler. The database reached its limit (0.1 processor) both times, and health checks went unanswered for up to 30 seconds. Render restarted the site.
- An area page now reads its places once (2 database lookups, was 22). Its result is reused for ten minutes, so a place marked closed can stay on an area page that long. `/api/nearby` lists are always current.
- Two indexes on `area_places` (migration 0092) make lists of one category cheaper.
- Each city's list of areas is made once in the background at start-up. Before, the first area page after a restart took about 10 seconds.
- Three heavy pages are built at a time (`app/busy.py`); the rest wait their turn, and after 10 seconds get "503, try again shortly". Other pages and the health check don't queue.
- 418 pages and lists from three cities were compared before and after: identical.
- Burst test at Render's processor limits (240 area pages, 40 at a time): before, health checks took up to 19 seconds and only 107 pages loaded; now all 240 load in 37 seconds and health checks stay under 1 second.
- [ ] After release, watch database load during the next crawler visit.

## 22 December 2026 · M7, part 1: the map shows what the list shows (released)

- The Kodigehalli map used to draw only verified places, so it looked empty next to a list of 200. It now draws the listed places too, from the same rows after the same filters (category, distance, search, open now, place type).
- Each pin has its category's drawing. Pins that would overlap become one group with a count; tapping it zooms in. A dashed pin means the position is approximate.
- A line under the map says how many listed places are on it, and that the rest aren't placed yet.
- A pin shows the straight-line distance, says a road is longer, opens the place's card in the list, and links to a road route. Places with an approximate position get no road route.
- The circle, both lists and the verified search now start from the chosen starting point. Before, the circle and the verified search stayed on Sowmya Sankalp. The phone's own position is rounded to about 100 m for the verified search.
- Fixed: the map view was wider than the screen on phones.
- Within 1 km of Sowmya Sankalp, 142 of 187 listed places have no position in the area file, so the 1 km map can be nearly empty until neighbours place them.
- Left for part 2: search the visible area, several saved starting points, comparisons and a trip with several stops.

## 22 December 2026 · M7, part 2: trips, comparison and saved starting points (released)

- **Search this area:** move the map and a button makes its middle the new starting point, with 1, 3 or 5 km to fit the view. The circle, the pins and the list all move together.
- **Saved starting points:** up to five per city, named by the resident (Home, Office), one tap to switch. The phone's own position is saved rounded to about 100 m.
- **My trip:** add up to four places from a pin or a card, reorder them, or use the shortest order (every order is tried). The map joins the stops with dashed straight lines.
- Every distance says it is a straight line and that the road is longer. Road routes open in Google Maps, there and back. A place with an approximate position goes by name, not by its rough coordinates.
- **Compare:** the trip's places side by side: distance from up to three starting points, opening hours and phone. Missing details say "Not known".
- The trip and the saved starting points stay on the phone. No new database work or paid service.
- [ ] After release: check the map on a real phone. Native speakers check the Kannada.

## 22 December 2026 · Faster checks on pull requests (released)

- The backend and browser suites took about 11 minutes each, one test after another. Each now runs in four parts on four machines at once, with a separate database for each part. No test is dropped.
- `backend/tests/split.py` shares out the backend files by number of tests; `frontend/e2e/split.mjs` shares out the browser tests so the slow Kodigehalli ones don't pile up on one machine. New tests are picked up by themselves.
- GitHub's standard machines are free for a public repository. If the repository becomes private, eight machines use more paid minutes than two, so go back to fewer parts then.
- Set-up no longer asks Ubuntu's download server for things GitHub's machine already has. One slow download had taken over 3 minutes of a 6½ minute run. The throwaway test databases also skip flushing to disk.

## 22 December 2026 · M8, part 1: stock, prices and reservation requests at pilot shops (released)

- **For the shop:** an editor switches a shop on after making its private owner link. The owner lists up to 60 items there (pack size, price, optional offer with a last day, stock) and confirms them all with "All still right".
- **Stale stock:** an item not confirmed for 24 hours shows "Ask the shop" and can't be reserved until the shop confirms it.
- **Comparable prices:** every item shows its price per kg, litre or piece. The shopping list points out different pack sizes, and never ranks things sold by weight against things sold by the piece.
- **Reservation requests:** a resident asks the shop to keep up to 10 packs. Only the shop's acceptance confirms it, for 2, 6, 24 or 48 hours. An unanswered request lapses after 12 hours. The item and price are copied, so a later edit can't change what was agreed.
- **Shopping list** at `/shopping-list`: kept on the phone, totals per shop, and one WhatsApp message asking a shop about everything chosen from it.
- Phone numbers are stored encrypted, shown to that shop only while the request is open, and deleted after 30 days. One number can have three open requests. The Privacy page says so in all three languages.
- Migration 0093 adds two tables and one column. No paid service, and other shops' pages make no extra request.
- Left for part 2: price alerts, and telling the shop and the resident about a request without them opening the page.
- [ ] Before the first pilot shop: agree with a real shop owner to keep the list up to date. Native speakers check the Telugu and Kannada.

## 22 December 2026 · M8, part 2: phone alerts for shops, requests and prices (released)

- **Shop:** up to five of the owner's phones can hear of each new request or cancellation. The alert opens the owner's page, so that phone remembers the private link until alerts are turned off. A new owner link ends alerts set with the old one.
- **Resident:** "Tell me when the shop answers" on a waiting request.
- **Price:** "Tell me if it gets cheaper" on an item, up to five per phone. It is sent once, only while the item is in stock at that price, then deleted; unused ones go after 90 days.
- Alert text never holds a name or phone number, since it shows on a locked screen.
- These alerts are separate from the town's alerts, so nobody has to take those as well. They use the push system the site already has: no new service or cost. Migration 0094.
- [ ] After release: try all three on real phones, including an iPhone (alerts there need the site added to the Home Screen).

## 22 December 2026 · M9, part 1: plan a temple trip (released)

- `/temple-trip`, linked from the Pilgrimage page: choose Tirumala, Srisailam, Mantralayam or Yaganti, a date, one to three days, car or bus. It shows distance and a range of driving time, when you may arrive against the darshan hours, weather for those days, official booking sites, and tips for children, older people and anyone who finds steps hard.
- Unknowns are stated: no checked bus, no forecast yet, no official room site for Yaganti, no checked details on ramps. Driving times are our estimate at 40–60 km an hour and labelled so.
- Costs use only the family's own figures, with the date they were last changed. They and the family's needs stay on the phone. The shared link carries the temple, dates and travel only.
- The Vaikunta Ekadasi notice ends at midnight in India after 29 December, in the API and on the page. Tests cover both sides of midnight.
- [ ] The Mantralayam, Srisailam and Endowments Department sites are blocked from the build machine. Open each "Official site" link on a phone before release and confirm it leads to room booking.
- [x] The other six temples: see part 2.
- [ ] A native check of the Telugu and Kannada text.

## 22 December 2026 · Home shortcuts: an empty section no longer takes up a choice (released)

- Opening "Customise" before the page knew which sections have content could pick one that then disappeared. The count said "4 / 4" with fewer shown, and no other could be added. Choices are now counted from what is on offer.

## 22 December 2026 · M9, part 2: six more temples (released)

- The trip planner and the Pilgrimage page now also cover Mahanandi, Ahobilam, Lepakshi, Kanipakam, Srikalahasti and Arunachalam (Tiruvannamalai).
- Hours say whose page they come from. Ahobilam: the Endowments Department's temple page (it replaces a travel guide as the source; the hours are the same). Arunachalam: the temple's page on the Tamil Nadu HR&CE site, using the earlier of its two closing times. Lepakshi: Incredible India, marked as a tourism site. Mahanandi: still travel guides, and marked so.
- Kanipakam and Srikalahasti show no hours: the only official ones found date from 2021 and guides disagree. The page links to the official site, and gives Srikalahasti's office number.
- srikalahasthitemple.com is not linked. Wikipedia lists it as official, but it now reads like a travel guide.
- Positions are from Wikipedia and OpenStreetMap. The official pages are blocked from the build machine and were read through web search extracts.
- [ ] Open the six official links and call one office number from a phone before release.

## 22 December 2026 · The top menu fits a laptop in every city (released)

- In cities, the menu with every link was wider than a 1280 px screen: always, if all sections had content, and briefly while the page loaded. "Change town" could break into one letter a line. It showed up as a failed check on #297.
- Cities now leave Temples and Places to visit out of the computer menu when it would be too long. The footer and the phone menu still list them. A test fills every section and checks Bengaluru, Visakhapatnam and Pattikonda.

## 22 December 2026 · M10, part 1: local issues (released)

- New page `/issues` for things that stay broken: streetlights, garbage, roads, drains, leaks, footpaths and trees. The existing `/report` form stays for short power and water cuts; each page links to the other.
- An editor checks every report before it shows (editor tab "Local issues", also on Today's list). They can publish, publish without the photo or map spot, or send it back with a reason only the sender sees.
- The sender gets a reference and a private code, and the phone remembers them. Under "My reports" they can correct the report, say it is fixed or still broken, add where they complained officially, or withdraw it. A correction is checked again before it shows. Withdrawing deletes the report, photo, history and answers.
- Neighbours tap "I see it too" or "It's fixed now", one answer per phone. Their answers are shown as their word and never close an issue.
- An office's reply needs a source and is shown as "Office", apart from residents and editors. Without one, the page says no office reply is recorded. The page also says Mana Ooru is not a government office and links to the official complaint sites.
- Location and photo controls: the map spot is optional and rounded to about 100 m. Photos lose their stored location and camera details. Phone numbers and web links in the public text are refused.
- The contact number and official complaint number are stored encrypted. The contact is erased when the issue is fixed. Fixed issues are deleted after 180 days. The Privacy page lists these rules.
- The official links came from web search results, because the sites are blocked from the build machine.
- Also fixed: in Telugu, the top menu of smaller towns was slightly too wide for a 1280 px laptop when the weather showed. Those towns now leave "Visit" out of the laptop bar; the footer still has it.
- [ ] Open the official links from a phone. Native speakers check the Telugu and Kannada text.

## 22 December 2026 · M10, part 2: taking part (released)

- **Phone alert.** Under "My reports" the sender can ask to be told when an editor publishes the report, asks a question, adds an update or an office's reply, sets a help day, or marks it fixed. Their own steps and neighbours' answers send nothing. The lock-screen text names neither the place nor the problem.
- **Help days.** An editor can set a day, time and meeting place on an open issue. Only garbage, footpath and "something else" allow it; anything with wires, traffic, water mains, drains or trees needs the office. Neighbours tap "I'll come". Only a count is kept: no names or numbers. A cancelled day stays on the page as "off" until its date has passed.
- **Polls on issues.** An editor picks 2 to 6 open issues and the town votes on which to fix first. It uses the existing polls, shows on `/issues` and `/polls`, and says it is not an office's decision. The poll stores only issue numbers, so a withdrawn report's words leave the poll too.
- **Badges.** Four new ones under "My badges": Good neighbour, Spoke up, Saw it through and Helping hand. Like the others they stay on the phone. Each needs one action, so there is no reward for tapping many times.
- Also fixed: the poll's closing date and vote count now show in Kannada.
- Migration `0096` adds three tables. All of it is deleted with the report.
- [ ] Try the alert on a real phone, including an iPhone.
- [ ] Polls count one vote per internet connection, so people sharing one share a vote. Decide whether to count per phone instead.

## 22 December 2026 · M11, part 1: tools for shop owners (released)

- **Enquiries.** A shop owner can switch on "Send enquiry" for their page. Customers leave a name, number and message; only that shop and the editors can read them. The owner can mark one answered or delete it for good, and can have their phone told about new ones. The lock screen shows no name, number or message. Pharmacies, hospitals, banks and offices can't switch it on, because people would write private things. Halls and wedding services take enquiries as before.
- **Kept for a limited time.** Enquiries used to stay for ever. They are now deleted 180 days after they were sent, or after the function date if that is later. The Privacy page says so. A shop gets at most 40 a day.
- **Numbers.** The private page now shows page views for each of the last 8 weeks, the 30 days before (only when there were at least 20 views), and visits from printed cards and shared messages. An owner sees only their own shop.
- **Messages to share.** Drafts about the shop, each running offer, and today's prices (pilot shops, only prices confirmed in time). Fixed rules build them from published details; no AI model writes them, so they cost nothing and can't invent anything. The owner reads, edits and sends them. Nothing goes out by itself.
- **Cards and a counter sign.** `/owner/card` prints ten business cards or an A4 sign with a QR code to the shop's page.
- Also fixed: the town's posters printed an extra page. They print on one page now. In dark mode, unselected choice buttons across the site were white with pale text; they can be read now. The owner's numbers are also in Kannada.
- Migration `0097` adds the switch and two new counts.
- [ ] Print one sheet, scan it with a real phone, and measure a card (90 × 54 mm).
- [ ] Try the enquiry alert on a real phone. Native speakers check the Telugu and Kannada text.
- Next, part 2: pricing trial (free, ₹199, ₹499, ₹999), plan controls, and clear labels on paid listings.

## 22 December 2026 · Bengaluru's home page shows where you are (released)

- The home page said "Pilot · Kodigehalli (KR Puram) only" to everyone, wherever they were. That dated from before the lists covered all of Bengaluru.
- It now says "Find places near you". One tap asks for the phone's location, then it names the nearest area ("Near Ferns Habitat") and opens the places around it. On later visits it looks again, only if location is already allowed, so it follows people who move. Without location it offers the list of areas.
- The page behind it no longer says "Kodigehalli" when the phone is elsewhere, and doesn't ask for the location a second time.
- The location card said "Your location stays on this phone". Away from Kodigehalli the position is sent to our server to find nearby places, so the card now says what it is used for.
- Map: a pin's popup no longer closes by itself when the pins are redrawn (places arriving late on a slow connection, or a zoom). Closing it yourself keeps it closed. Found by a browser test that failed on this branch.

## 22 December 2026 · M11, part 2: plans, prices and paid labels (released)

- **Your plan.** An owner sees their plan and its last day on their private page. They can ask for Plus or Premium for 1 to 12 months, ask to stop, or cancel the request. Asking starts nothing and takes no money: an editor calls first, then starts or stops the plan. Requests are on the editor's Today list and in the Income tab.
- **Price question.** Owners are asked which they would really pay for each month: only the free listing, ₹199, ₹499 or ₹999 (docs/KODIGEHALLI_PILOT.md, section 8). It says these are ideas and not on sale. Editors see totals only, and the page says so when there are fewer than 10 answers. Sample listings don't count.
- The plans on sale stay as they were: Plus ₹299, Premium ₹599. Nothing at the new prices can be bought.
- **Paid labels.** Shops shown first, and highlighted jobs, board posts and property, now say "Sponsored" in place of "Featured" or "Highlighted". Shop Listings explains it when one is on the page. A plan never gives the "Checked by editors" mark; a test covers this. The slide on Shop Listings said "Featured" for shops that had not paid; it now says "Local shop".
- Fixed: stopping a plan left the shop at the top until the plan's old last day. It now comes down at once, unless a longer place was bought separately.
- Migration `0098` adds two tables. Both go with the listing.
- [ ] Ask real shop owners the price question. Native speakers check the Telugu and Kannada text.

## 22 December 2026 · Your exact location stays on your phone (released, PR #303)

- Finding places near you now sends our server the phone's position rounded to about 100 metres. Before, the whole-city lists, the maps of other towns, "My apartment" and "Ask the directory" sent it exactly, so it could end up in server logs.
- The distances shown are still exact: the phone works them out itself.
- The privacy page and the map said the location stays on the phone. They now say what is sent. Marking where a place is still sends the exact spot, because that is what gets saved.
- [ ] A native speaker checks the new Telugu text.

## 22 December 2026 · M12, part 1: opening a new city (released, PR #304)

- **City check.** Admin → Mana Ooru towns shows, for each city with a place list, whether its data, coverage, storage and language are ready: places loaded, age of the map data, areas with a page, everyday kinds of places, database room, last backup, and names checked.
- Publishing a city whose check isn't finished lists what is missing and asks again.
- **Area names.** A native speaker reads the names on the site and presses Right, or corrects them. The areas with their own page come first. A correction shows at once, needs no new data file and stays after a monthly refresh. An editor account for one city is enough.
- Migration `0099` adds the `area_names` table.
- [ ] A native Telugu speaker checks Hyderabad (211 areas with a page), Visakhapatnam (62) and Vijayawada (28); a Kannada speaker checks Bengaluru.

## 22 December 2026 · M12, part 2: how each city is doing (released, PR #305)

- **How it is doing** (Admin → Stats, for every town and city): visitors each week, searches that found nothing, most wanted searches and kinds of places, and the areas people open. Each number is compared with the same time before.
- **Small numbers stay hidden.** A search is shown only when it was asked at least 5 times on two different days. A change needs a big enough number on both sides.
- **Next week's guess is tested first.** It is tried on past weeks and used only when clearly closer than "the same as this week". It needs six complete weeks and at least 30 visitors in each of the last two.
- **Counting fixed.** A search is now "not found" only when the directory, the city's place list and the bus routes all found nothing. Before, only the directory counted, so a city search with many results could be listed as not found. "Open now" no longer counts the same search again every minute.
- Phone numbers and e-mail addresses typed into search are no longer kept. Area pages are counted from this release.
- Searches counted before this release keep the old fault until they are 28 days old; the report looks each one up again and marks it "found now".

## 22 December 2026 · M13, part 1: lighter pages (released, PR #306)

First visit on a phone-size screen at 1.6 Mbit/s, on a test machine: what arrives in the first seconds, before the visitor scrolls. Low data is part 2, below.

| Page | Before | After part 1 | Low data mode |
| --- | --- | --- | --- |
| Town home | 1,861 KB | 387 KB | 250 KB |
| Bengaluru home | 893 KB | 504 KB | 340 KB |
| Hyderabad home | 710 KB | 430 KB | 366 KB |
| A Hyderabad area | 674 KB | 394 KB | 330 KB |
| Kodigehalli page | 921 KB | 699 KB | 529 KB |
| Map | 746 KB | 535 KB | 472 KB |
| Market prices | 497 KB | 322 KB | 239 KB |
| Search | 509 KB | 329 KB | 266 KB |

These replace the figures first published with PR #306. That script stopped early and missed what the site's offline helper fetched, so it showed too little for several pages. The map row leaves out OpenStreetMap's own pictures, which the test machine can't reach. The next banner photo (about 70 KB each) comes only if the visitor stays.

- Repeat visits already used 0 to 1 KB, and still do.
- **Fonts.** The Telugu and Kannada fonts (122 and 88 KB) came with English pages too, for the few words in the header. They now load only when the site is read in that language, at about half the size (`scripts/trim_fonts.py`). English pages show those words in the phone's own font.
- **Kodigehalli lists** no longer load in other cities. In Bengaluru they arrive before a page that needs them (`areaStore.ts`).
- **Photos.** The home banner loads one photo, then the next shortly before its turn. Phones get the 960-pixel photo, not the 1600-pixel one. The tomato market picture is 72 KB instead of 120 KB.
- **Compression.** Scripts and styles are compressed once when the site is built, not again for each visitor. This saves the server work too.
- **Limits.** `e2e/page-weight.spec.ts` fails a change that makes a first visit too heavy, brings the lists or fonts back where they don't belong, or makes five common answers slow (400 ms).

## 22 December 2026 · M13, part 2: low data mode (released, PR #307)

- **Low data mode** loads pages without photos, map pictures or web fonts, and downloads nothing in advance. Text, prices, phone numbers and map pins work as before.
- **It comes on by itself** when the phone's data saver is on or the browser reports a 2G connection. Anyone can switch it on or off at the bottom of every page and in the phone menu. The choice is kept on that phone.
- **Photos on request.** A bar at the top says photos are off, with "Show on this page" and "Turn off".
- The server is told too (a small cookie, or the phone's own "save data" signal), so the first photo and the fonts aren't sent at all. It isn't stored; the privacy page says so.
- Still shown: photos of missing people, sponsors' pictures and payment QR codes.
- [ ] A native speaker checks the new Telugu and Kannada text. Try it on a real phone with data saver on.

## 22 December 2026 · M14: Android and offline use (released, PR #308)

- **Weak signal.** When the network doesn't answer in 6 seconds (8 for lists), a saved copy opens. Before, the page hung until the network gave up.
- **Saved copies say their age.** The bar at the top gives the time the oldest part of the page was saved, so an old price isn't taken for today's.
- **Updates.** Each release now has its own offline files. An app left open for days moves to the new version when the visitor opens the next page, never in the middle of reading. Editor pages wait. Saved answers and photos stay after an update; before, some updates wiped them.
- **Alerts blocked.** The Alerts page gives the steps to allow them on Android or iPhone, and changes by itself once they are allowed.
- **Alert choices.** With no signal the page used to show the usual choices as if they were the visitor's own, and saving replaced the real ones. It now says it can't read them.
- **Test alert.** A button shows one notification from the phone itself, to check that the phone lets them through.
- **Changed alert address.** Browsers sometimes change a phone's address and alerts stopped without a word. They now move to the new one, in every town (`/api/push/renew`).
- **Android app 1.3.0.** Links to mana-ooru.com open in the app at that page. It needs `ANDROID_PACKAGE` and `ANDROID_CERT_SHA256` on the server and a signed release; until then links open in the browser as now. GitHub builds the app when it changes.
- **Home page photo.** Phones sometimes fetched the banner photo twice, the second a 256 KB laptop size. An old background behind the slider asked for it.
- [ ] Device tests on real phones: the list is in `android/README.md`. The milestone closes after them.
- [ ] A native speaker checks the new Telugu and Kannada text.

## 22 December 2026 · M15, part 1: search and sharing (released, PR #309)

- **Shared links keep the language.** A page read in Telugu or Kannada is shared in that language, whatever the other phone is set to. An English page opens in the reader's own choice. All share buttons use one helper (`shareLink.ts`).
- **Shared links keep the town.** Links for the quiz, badges and "is this shop there?" sent people from Bengaluru to Pattikonda's page. They now keep their town.
- **Links for one area.** In a city, a list for one area has "Send this area's list to someone". The link (`?area=whitefield`) shows that area without changing the reader's own. Other share buttons never include the area, because it can tell people where the sender lives.
- **The browser's own Share** sent the first page opened, not the one on screen. It now follows the reader.
- **Sitemap.** `/sitemap.xml` is now a short list of one file per live town, plus one for each city's area pages. Making the single file took 12 seconds on the test machine and 25 on the live server; now no file takes a second on the test machine once the area lists are made at start-up. Drafts stay out. Nothing to submit again.
- **Share picture** in Telugu or Kannada for links in that language. The server needs the FriBiDi library to join the letters (added to the Dockerfile); without it the English picture is used.
- **Search results.** Area page descriptions fit in 160 characters. Bank branches have a Telugu title and structured data (IFSC, address, phone). Events, places, trips and articles give their Telugu name on Telugu pages.
- **Tests.** `test_discovery.py` opens every address in the sitemap and checks that it exists, names itself and may be indexed. `share-links.spec.ts` checks the links.
- [ ] A native speaker checks the new Telugu and Kannada text, including the words on the share pictures.

## 22 December 2026 · M15, part 2: invite neighbours (released, PR #311)

- **By choice.** Nobody has an invite link until they make one, at `/invite` (in the footer and on My badges). The link opens in the sender's language and town.
- **A count, not a person.** The maker sees how many phones used the link. The server keeps the link's code, a one-way hash of the key on the maker's phone, and a number. It doesn't know who made the link or who opened it.
- **The person invited is told first.** Their phone is counted once, and only when they tap to go on. They can also go on without being counted.
- **No reward**, so there is nothing to gain by inflating the number.
- **Deletion.** The maker can delete the link at any time. Otherwise it goes 180 days after its last use. The privacy page says so.
- Invite pages stay out of search engines and the sitemap, and page counts never keep a code.
- [ ] A native speaker checks the new Telugu and Kannada text.

## 22 December 2026 · M16, part 1: permissions and town separation (released, PR #313)

- **What was checked.** Every address of the API and who may use it; every table that belongs to a town; every private link (shops, clinics, associations and their members, sports organisers, property dealers, invites).
- **Found: an editor of one town could change what all towns show.** Categories, schemes, guides, holidays, last dates, news feeds and headlines, and Tirumala dates and fees are shared between towns. Editors can still add drafts and correct them. Only an admin publishes them or changes live ones. The editor screens say so.
- **Found: mandi prices.** An editor now changes the prices of their own town's market only, also when uploading a report. The Prices tab opens on that market; Bengaluru's and Hyderabad's were missing from it.
- **Found: the activity log** showed editors the changes of every town, with full copies of the items. It now records the town, and an editor sees only their own. Older entries, which have no town, are for admins.
- **No gap found** in the tables themselves (reads, changes and deletions all stay in the current town) or in the private links.
- **Tests.** `test_permissions.py` calls every editor address signed out, as another town's editor, as a village editor and as an editor. `tests/access.txt` lists who may use each address: a new or changed one fails until someone has looked at it (`python -m tests.access` rewrites the list).
- This is our own review, not an outside audit.
- Next: part 2 abuse controls, part 3 privacy and deletion, part 4 incidents and a recovery exercise.
- [ ] A native speaker checks the new Telugu and Kannada line in the editor screens.

## 22 December 2026 · M16, part 2: abuse controls (released, PR #314)

- **Photos could stop the server.** A 160 KB picture file made on purpose needed 560 MB of memory, and an ordinary 50-megapixel phone photo 580 MB; the server has 512 MB. Phone photos are now read at a smaller size (55 MB), and files in other formats over 16 megapixels are refused.
- **Photos no longer hold up the site.** Each upload froze every page for a second or more while it was resized. It now happens beside the site's other work, one photo at a time. When four are waiting, the next person is asked to try again in a minute.
- **Size of a request.** The limit trusted the size the sender declared. The bytes are now counted as they arrive. Forms without files may be 2 MB, uploads and editors' imports 16 MB. Shop applications have limits on hours, services and items.
- **Request limits.** The six public actions without one have it now, and a test keeps it so. On IPv6, one phone or home counts as one visitor; before, it could use a new address for each request, vote or sign-in try. Old counts are cleared from memory.
- **Sign-in.** Wrong two-step codes now count towards the account lock from any address; before, only tries from one address were limited. Guesses sent at the same moment are all counted. An email without an account is "locked" the same way, so the answer no longer shows which emails belong to editors. Password and code tries inside an open session are limited too.
- **Checked, no gap:** changing a password, "sign out everywhere", changing a role and switching an editor off all end open sessions at once.
- Votes from IPv6 visitors get a new anonymous mark once, so a few people could repeat a vote they gave before this release.
- Someone who knows an editor's email can still keep that account locked by trying wrong passwords. Sessions already open keep working, and an admin can set a new password to unlock it.
- Next: part 3 privacy and deletion, part 4 incidents and a recovery exercise.

## 22 December 2026 · M16, part 3a: personal details are deleted on time (released, PR #315)

- **What was checked.** Every table with a name, phone number, email, address, position or one-way hash. 17 kinds of data already had a time limit. Most forms that take a name or number had none, and the activity log kept full copies even after the original was deleted.
- **Time limits, agreed with the owner.** Messages and feedback: 180 days after they are closed. Board, property and job posts, wishes: 90 days after they expire or are taken down. The private number sent with a news story or a 90s memory: 90 days. Missing person alerts: 30 days after they are closed. Blood requests: 30 days. Home service bookings: 90 days after the visit; a review stays without the name. Shop claims and editor applications: 180 days after the decision. Turned-down or removed associations, members, workers and property dealers: 90 days. The marks that stop double votes: a year; the totals stay. Activity log: a year.
- **Never answered:** a message, claim or application that nobody dealt with goes after a year.
- **The activity log** gives up its copies of what people sent after 90 days, or 30 days after a change when the item itself has gone. The entry stays: who, what and when. Such a change can no longer be undone, and the log says why.
- **Photos** go with the post they belong to, and a photo that was sent in but never published goes with its message.
- **Closing an editor's account** (Users tab, admins only) deletes the name, email, password and two-step codes and signs the person out. The log and payment records show "Former editor 12".
- **One place for the rules.** `app/retention_people.py` holds the limits and the text on the Privacy page, so the page says what the code does. A test fails when a new table holds personal details without a time limit or a written reason.
- Kept without a limit, with the reason in the code: blood donors until they leave the list, listed shops, approved workers and associations, questions and stories on the site.
- Next: part 3b, a "Delete my data" page and checks that alerts and location are used only with consent; then part 4.
- [ ] A native speaker checks the new Telugu and Kannada text on the Privacy page and in the Users tab.

## 22 December 2026 · M16, part 3b: Delete my data (released, PR #316)

- **New page, `/delete-my-data`** in English, Telugu and Kannada, linked from the footer and the Privacy page. It has what is on this phone, links to remove a post, wish, story, issue or donor entry, and a form for everything else.
- **Asking for everything:** the person gives their mobile number. An editor calls it to check it is theirs, then deletes everything under it in one step. No SMS cost. The form gives the same answer whether or not we hold anything, so it can't be used to look someone up.
- **New editor tab, Delete requests.** It shows how much is kept, by kind, before anything is deleted. The delete button works after the editor ticks that they called. Waiting requests show under Today.
- **What goes:** messages, feedback, posts, dealer accounts, bookings, claims, applications, donor and member entries, with their photos and their copies in the activity log. A reported issue, a notice or a review stays without the number.
- **Left to the editor:** a listed shop, a clinic or an association's contact. Deleting those would take down something other people use, so they are listed by name to settle on the call.
- **Towns.** An editor deletes in their own town only. If there is more in another town the request stays open for an admin, without saying where.
- **The request itself:** the number is encrypted, and wiped when the request is closed. A reference and the counts stay for 180 days to show it was done.
- **Consent, checked.** No page asks for location or alerts by itself; a browser test opens twelve pages to keep it so. If someone allowed location before, two places on the site use it again without a new tap. "Forget my location" is new, for all towns. "Stop all alerts" is on the same page.
- `backend/app/my_data.py` lists where numbers are kept. A test fails when a new table with a phone number is missing from it.
- **Not found by number:** questions, answers and contest photos, which are kept without one. The form has a box for their link.
- Next: part 4, the incident guide and a recovery exercise.
- [ ] A native speaker checks the new Telugu and Kannada text on the page and in the Delete requests tab.

## 22 December 2026 · M16, part 4: incidents and recovery (released, PR #317)

- **Guide:** [INCIDENTS.md](INCIDENTS.md) says in plain steps what to do when the site is down, an editor's account is stolen, private details get out, or the data has to come back. It has the reporting deadlines and a text for the people affected.
- **Recovery exercise, recorded.** The database was lost on purpose and the site brought back from its backup: 121 tables, 110,917 rows, answering again after 11.5 seconds. On PostgreSQL 17, the live version, it took 7.7 seconds on GitHub, where the check now runs on every pull request. Throwaway data both times.
- **Found: a restore revived cancelled sign-ins.** A stolen editor session that was cancelled after the backup worked again. Every restore from our backup now signs everyone out. Render's own recovery can't do that, so the guide has a step for it.
- **Found: only the newest backup could be restored.** That is no use when the damage is noticed a day later. `RESTORE_NAME` picks an older one.
- **Activity log by person.** Admins can list everything one account did, to check it after a theft.
- Not tried yet, because they need the owner's Render account and a paid spare database for an hour or so: a restore of a real nightly backup, and Render's own recovery.
- [ ] Owner: check that Render's failure emails arrive (Workspace settings → Notifications).
- [ ] Owner: keep a copy of `DATA_KEY` in a password manager.
- [ ] A native speaker checks the two new words in the Activity tab.

## 22 December 2026 · M2, last part: search by sound and recent searches (released, PR #318)

- **Names across scripts and spellings.** "అపోలో", "ಅಪೋಲೋ" and "apolo" now find Apollo, and "రత్నదీప్" finds Ratnadeep. They found nothing before. It runs only when the plain search finds nothing, and the page says the names sound similar.
- **How:** each listed place keeps its name in a loose spelling (`area_places.name_key`, migration 0105, `backend/app/soundkey.py`). The first start after the release fills about 110,000 names. The phone's search uses the same rules, and one file of examples tests both.
- **Everyday words:** "mandula dukanam", "aspatri", "medicalshop", "shaale", "dinasi", "గుడి", "హోటల్", "where can i buy medicines" and others.
- **Recent searches:** the last six in each town, kept only on the phone. Clear them from the search box or the Delete my data page. Anything that looks like a phone number is not kept.
- **Nothing found:** a "Search all areas" button when a distance is chosen, and six common searches to tap.
- **Fixed:** "atm" listed names such as "Atma" before real ATMs. Ten map entries named "#Na" (blank cells in the map data) are no longer listed.
- **Checked** in each of the four cities: the same place from search and nearby, wider distances, two branches of one name, and drafts staying out. Browser tests cover unknown hours, no connection and no results.
- Not found: petrol bunks. The city lists have no such category yet.
- [ ] A native speaker checks the new Telugu and Kannada words in `data/search-keywords.json` and the new texts.

## 22 December 2026 · Place lists for six towns, five of them published (released, PR #319)

- **Lists from OpenStreetMap and Overture** (release 2026-12-16.0), nothing from Google Maps:

  | Town | Places | Groceries | Pharmacies | Hospitals and clinics | Schools |
  |---|---|---|---|---|---|
  | Kurnool | 1,506 | 19 | 54 | 326 | 104 |
  | Anantapur | 1,119 | 28 | 22 | 350 | 75 |
  | Adoni | 319 | 2 | 8 | 73 | 14 |
  | Guntakal | 231 | 6 | 12 | 35 | 14 |
  | Gooty | 79 | 0 | 1 | 7 | 12 |
  | Pattikonda | 47 | 0 | 2 | 11 | 6 |

- **Published:** Adoni, Guntakal, Gooty, Kurnool and Anantapur go from draft to live with this release (migration 0106). An admin can turn one back into a draft.
- **Home page:** "Around you" lists the nearest places. The four small towns start at the town centre; Kurnool and Anantapur ask for the area first. In the small towns it loads as the reader comes near it, so the first visit stays within its size limit.
- **Search** covers each town's whole list, by sound too. Area pages: 42 in Anantapur, 5 in Kurnool (an area needs a Telugu name and 100 places near it).
- **Fixed: "Use my location" could answer with an old, rough position.** The quiet "you seem to be near another town" check left its answer behind for a minute. A tap now always asks the phone afresh.
- The monthly refresh now includes the six towns. The city check stays for cities only.
- **Groceries in Pattikonda and Gooty:** neither map has a single one, so the list says so and asks for them ("Know one? Add it").
- [ ] Owner or an editor: add the main grocery shops of Pattikonda and Gooty.
- [ ] Owner: replace the "Demo" places in Pattikonda with real ones, or delete them.
- [ ] A native speaker checks the area names; most areas of Kurnool, Adoni and Guntakal have no Telugu name yet.

## 22 December 2026 · How the site looks in Google (released, PR #320)

- **Icon.** Google shows one icon for a whole web address, taken from its first page, so every town had Pattikonda's tomato. That page now carries a neutral green pin (`site-icon-192.png`, `favicon.ico`, `favicon.svg`). Each town keeps its emblem in the header and on the home screen; other towns keep it in the browser tab too.
- **Titles.** The app replaced the server's full title with a short one after loading, and Google showed the short one. The home pages now keep the full title.
- **Descriptions.** Google quoted the "independent site" note and the welcome tour. The note is marked as not for quoting, and crawlers no longer get the tour.
- **Links.** Every town's home page now links the other open towns.
- The sitemap needs no work: it lists every open town by itself.
- Google decides when to look again and what to show; an icon can take weeks.
- [ ] Owner: in Search Console, check that `https://mana-ooru.com/sitemap.xml` is submitted, and press "Request indexing" for the home page and each new town.

## 22 December 2026 · M1.3: health and cost over time (released, PR #322)

- **Admin → Stats → Health and cost over time.** Daily requests, server errors, answer speed and database size for 7, 30 or 90 days, as charts and as a table, plus backup size and failed background jobs. Admins only.
- **History.** The site used to forget its readings at every restart. It now adds its counts to one row a day (`health_days`, migration 0107) every 15 minutes and when it stops. If the database is down the counts are kept and saved later. Rows hold totals only: no address, town or person.
- **Honest gaps.** A day with nothing recorded is an empty space, never a zero. Speed is a limit ("95% of answers came under 300 ms"), not an exact figure.
- **Cost.** The database's growth per month and when it would reach 80% of the plan, once there is a week of readings. Render does not give its bill to the site, so an admin types each month's total.
- **Outages.** The last readings stay on screen with their date, even after a reload in the same tab. With none kept, the panel says the history is unavailable. They are forgotten on sign-out.
- [ ] Owner: enter the hosting bills so far, if you want to see the change month by month.

## 22 December 2026 · M1.2b: fresh information, and an alarm you can test (released, PR #323)

- **Information from outside** (Admin → Stats → System health). News, market prices, TTD fee pages, weather and the map lists are each judged by the newest thing they gave us. Before, "News" looked healthy whenever our job ran, even if every news site had refused it.
- A source that goes quiet for too long is marked in the panel and noted in the morning check. It sends no email: the site is not down.
- **Testing the alarm.** GitHub → Actions → Outage alarm → Run workflow has a "Test the alarm" box. It fails on purpose, so the same email goes out as in a real outage. The panel explains the steps, keeps the date the email was confirmed, and asks again after 90 days.
- [ ] Owner: run the alarm test once and press "The email reached me".

## 22 December 2026 · The right town's name from the first moment (released, PR #324)

- Found by opening the live site in a browser. Until the town's details arrived, other towns showed no name and "Kurnool district · Andhra Pradesh": about 6 seconds on a slow line in Bengaluru. Google could read the page like that.
- The server now writes the town's details into every page, so the name, district and language are right at once. They are still checked in the background. A page with no details shows no district rather than another town's.
- Pattikonda's English top menu was 45 pixels too wide on laptops (1280 to 1366 pixels) with News and the games button there. "Visit" now moves to the footer there, as Telugu already did, and "About Pattikonda" is just "About" (the name is beside it).
- In Kannada our own name is "ನಮ್ಮ ಊರು" everywhere, also in page titles and search results; some places still said "ಮನ ಊರು".

## 22 December 2026 · M17, part 1: found on Google (in review)

- New panel in Admin → Stats, for administrators: when Google and Bing last read our pages and sitemap, how many of each town's pages they have read, pages Google was refused, how people arrive (Google, Bing, Facebook, AI answers and others), and which pages people find by searching.
- Only the real Google and Bing count. Anyone can use their name, so the visitor's address is checked in DNS both ways. The address is held in memory for that and never stored.
- Reads are saved every 15 minutes in one go, so a big crawl adds almost nothing to the database's work.
- For arrivals the phone sends one word ("google") with the first page, never the other page's address or what was searched. The privacy page says so.
- Reading a page is not the same as showing it. Position in the results is only in Search Console.
- [ ] Part 2, after about a week of real numbers: fix what Google cannot open, link to what it has not reached, improve titles few people click.


## 23 December 2026 · Organic discovery and sharing in review

- Checked main through #351. M15 and M17 already cover sharing and search for general pages. Add /journey/hyderabad to Journey and the sitemap with four days of server-rendered text, localised previews and redirects for existing trip links.
- Keep family dates and choices in the itinerary link only. Offer a separate public caption and card. Generate dated captions from the existing /today feed without posting automatically. Count copies and shares as actions, never confirmed deliveries.
- Keep the existing owner claims and invites (#339, #343, #345, #349–350), opt-in referrals, weekly digest, daily cards and Search Console workflow. Show the existing new-browser count alongside returning browsers. These are daily counts summed over seven days, not cohort retention.
- Pending after release: check WhatsApp link rendering, indexing and acquisition trends. Merchant response and repeat use require real users.


## 23 December 2026 · M23–M25 in review

- M23. Area names now links to up to five real area pages and two category pages in both languages, lists possible spelling collisions and can focus on names with area pages. Existing reviews and publication controls remain authoritative. A read-only check of the live directories returned 211, 28 and 62 area links in Hyderabad, Vijayawada and Visakhapatnam. All 42 sampled responses (7 per city in English and Telugu) had a heading, matching language and noindex. Native spelling review, device checks, local source checks and publication remain open.
- M24. Separate opt-in event reminders in the existing evening loop (MORNING_PUSH), grouped by town or city area. Only published occurrences starting the next local day qualify. Existing weekly WhatsApp summary stays at /this-week. Pilot owners can review individual items in the portal each Indian calendar day. Customer freshness still expires after 24 hours. Test delivery on opted-in phones and validate with a pilot owner. The trip page joins the allowed aggregate page counts.
- M25. Local Android package and links passed the new checker at version code 4. The live assetlinks response was an empty list. Configure the actual Play app signing fingerprint and application ID, verify the live association and run the internal-track device checklist before release. No signing, upload or city publication performed.


### 2026-12-23 · M23–M25 follow-up after #355 (in review)

- M23. Added eight Hyderabad and five Visakhapatnam district-sourced destinations with Telugu names. Check both draft /visit pages, local spellings and directions before launch. Hyderabad links to the four-day planner. No change to publication status.
- M24. The selected day suggests the next unvisited stop, skipping known Friday closures on dated trips. Check nearby ranks stops within 50 km for five minutes on this device. The distance is straight-line and driving time is an estimate. Only manual check-ins persist. Browser coverage includes the Friday fallback, a simulated Charminar visit and unchanged share links.
- M25. Added Android shared-trip URL tests and a read-only --device check. Verify with a Play-signed build, the live certificate and a real phone before release. Simulated adb responses do not establish production readiness.


### 2026-12-23 · City day plans after #356 and #358 (in review)

- M23. Keep the fuller 19-entry Visakhapatnam list from #358, including the five shared sights. Its two transport hubs stay outside Visit. Check for duplicate city keys and place slugs before release.
- M24. On the Visit page in Hyderabad, Vijayawada and Visakhapatnam, build an ordered day plan of up to six places in English or Telugu. One list per city stays on this device. Share an ordered link with the family without including the current area. Incoming plans open separately and cannot overwrite the saved list.
- M25. Cover the encoded day-plan link in Android routing tests. Play signing association and real-device verification remain outstanding. No city published.

## News feed rate-limit cooldown · 29 December 2026 · in review

- Carries forward the two-hour host cooldown from #403. A publisher returning HTTP 429 is temporarily skipped while other publishers continue to refresh. Existing headlines remain available during the cooldown.
- Tests cover the same host, other hosts, recovery after cooldown, and stored HTTP 429 errors. No migration.

## 30 December 2026 · M17 and M18 · City search and useful visits · proposed

- P0. Date wholesale prices, limit share cards to sourced rates for the current day in India, and keep empty rental pages out of search. Market price pages stay in search with their titles even without a price (search engines already show them); the page itself says there is no price yet. Separate published listings from dated checks and show a preview notice for draft towns.
- P1. Give each area a shared identifier across its languages, add navigation for missing areas, and keep footer text out of snippets. Show distances and route actions first on Pattikonda–Kasapuram–Gooty Fort and Anantapur–Kasapuram. Keep other trips as comparisons. Add an editor queue, daily sitemap checks and aggregate actions per 100 page views.
- P2. Trial distance filters in Guntakal, share dated market cards and offer an opt-in evening digest of new rentals in the selected city area.
- Checks. Built the web app and ran three phone browser tests on synthetic data. Compared 20 Bengaluru area pairs in English and Kannada including Bagalagunte and KR Puram. The declared canonical, alternate links, stable area identifier and rendered local links matched the expected area. The public sitemap check covered ten towns and sixteen files.
- Follow-up. Grouped historical missing URLs by cause. Tested nine exact redirects against public equivalents and the local build. When an original page exists or a destination is unavailable, drafts and unrelated paths keep their normal behaviour.
- Seventeen old Byrasandra addresses lead to Jayanagar, whose page took its place 140 m away (`MOVED_AREAS`). The other missing addresses (demo shops, other towns' places) stay missing.
- Open. Check Google's selected canonicals and historical soft errors after recrawl. Verify suspected duplicates and categories locally before changing any records. Check push delivery on a real subscribed device. No publication status, source data or schema changes.

## 30 December 2026 · M20 market audit and release history

- Added a website changelog comparing #446 and #447 and summarised earlier merges back through #443. Linked the changelog from the README and release checklist.
- Checked the public market page API, selected-market summaries and HTML for all ten published towns. Nine returned same-day prices, including six using an alternate market. Bengaluru had none in this snapshot.
- Documented follow-up work for coverage, metadata, alert selection and repeat use in [the market backlog](MARKET_PRICE_BACKLOG.md). No application, database or feed configuration changes.

## 30 December 2026 · M20 market reliability and reader tools · in review

- Added district pagination and diagnostics, a Bengaluru recovery query, source corrections, dated titles, opt-in alerts, device favourites, price sheets, basket quantities, net proceeds, like-grade comparisons and history with gaps. See [verification and release notes](MARKET_PRICE_BACKLOG.md).
- Local PostgreSQL migration through its own step (now 0124) and frontend production build passed. The main targeted backend run passed 76 checks. A follow-up run passed 33 checks including reruns, the Gooty fallback, sitemap titles and share cards. Eight mobile checks passed, including the first-load budget and opt-in confirmation. Inspected one-page PDF exports in English, Kannada and Telugu using synthetic data.
- Pending production import results, real-device delivery, Google recrawl and adoption measurement. No live price data, settings or keys were changed.
- [PR #449](https://github.com/rajuerladinny/Mypattikonda/pull/449) follow-up. Reviewed editor-only access to import coverage and the shared district status table. Regenerated the access list and recorded the shared table. All 12 local permission and import checks passed. The pre-release comparison found dated prices for nine of ten towns and no Bengaluru quote.

## M25 · Government sources in the app and store drafts · 30 December 2026 · pending review

- Google flagged an inaccessible government source. The 403 evidence did not identify the URL. The three listing drafts now lead with the independent guide disclosure and label the official links. The app shows a source near each scheme title and links government price reports to Agmarknet.
- The live national scholarship endpoint returned 404 in Bengaluru and Hyderabad and 200 in Pattikonda. The startup repair replaces exact starter values and makes the unmodified national student guide available across states. Andhra Pradesh pension details stay local. Other central guides with local instructions need review before any scope change.
- Local checks passed. 33 focused PostgreSQL and Android tests, four Chromium phone checks, production frontend build, app link configuration and listing validation. No change to the Android package or version. See [release checks](ANDROID_APP.md#government-source-checks) before resubmitting. No deployment or Play submission in this change.

## M25 · Pension eligibility link and reviewer access · 30 December 2026

- Production and the separate reviewer service now include #455. Both scholarship requests for Bengaluru and Hyderabad returned 200. The isolated demo passed its startup checks for four roles and logout.
- The district pension page was indexed but failed a live browser check. The state department’s detailed eligibility page opened with pension categories and requirements. The three saved Play descriptions use that page. All eight listed destinations opened in the browser. Updated the reviewer instructions to remove two obsolete roles.
- The app link correction updates either of the two previous default URLs without changing edited links or text. Seven focused tests, frontend type checking, store file checks and local Android link configuration passed. Pending deployment, Data safety reconciliation and a new closed-test submission. Production on Play stays inactive.

## 31 December 2026 · 01–03 · Closed testing and reliability

[Milestones 01–05 · PR #457](https://github.com/rajuerladinny/Mypattikonda/pull/457) · Branch changes await merge and deployment. The Play submission below used the existing version 6.

- M25. #456 reached the website and isolated reviewer demo. The demo checked pension and scholarship sources, role access and logout. Removed the obsolete health collection selection and clinic access wording from Play. Google finished quick checks and showed all 16 changes in review for India Alpha 1.5.0 (6). The decision is pending. Production is inactive.
- M14. Local version and app link configuration passed with `python android/check_release.py --previous-code 5`. Device verification and the continuous closed test are still pending. See [device and feedback checklist](ALPHA_CHECKS.md).
- M1 and M12. Compared two seven-day windows of service request volume. Route-level metrics were unavailable there. Use town counters for actual resident actions. Alarm receipt, private backup recovery and a town-level baseline still need verification.
- Added an offline comparison of the eight reviewed sources in English, Telugu and Kannada. Store validation passed. Twelve synthetic changes covering a missing, duplicated, replaced or insecure link were rejected. The offline comparison cannot confirm mobile network access.

## 31 December 2026 · 04–05 · Travel and market switching · local verification

- M4. The first version let a saved town win over the phone’s location. The owner asked to keep #424 and #426: the published town the phone is in opens by itself, with a way back that is remembered. Uncertain positions and explicit draft entries cannot trigger automatic selection. Shared town links still open directly.
- M8. Reproduced the previous price remaining available under a new market address while the next report loaded. A pending selection now uses a neutral heading and withholds the quote, calculator and sharing actions until its own report arrives.
- The uncertain-location check and the delayed-market check failed before the fixes. The frontend production build and 22 Chromium phone tests passed locally with synthetic API responses using first-town, home-town and price-opening. No production data or physical devices were used in these tests.
- Next checks after deployment approval include a phone on mobile data and Wi-Fi, five crop and market pairs per pilot city where reports exist, and separate town-level counts for market opens, missing reports and nearby substitutions. No database migration or new Android build.

## 31 December 2026 · M45–M46 · Selling a crop

- **Baseline.** [#457](https://github.com/rajuerladinny/Mypattikonda/pull/457) merged and the live deployment reached #464. The phone still opens a reliably detected town with a way back. Market switching hides the previous quote. The existing single-market estimate, price alerts and basket editor are part of the baseline. Separate release checks still need their own evidence.
- **[PR #465](https://github.com/rajuerladinny/Mypattikonda/pull/465) · branch only.** M45 compares two net amounts for one load using same-day reports of the same market type. In a synthetic example, 1,000 kg at ₹14/kg with ₹500 costs leaves ₹13,500. At ₹17/kg with ₹4,000 costs it leaves ₹13,000. Different grades may sell for different prices.
- **M46.** A buyer collecting that load at their own expense would match the first estimate at ₹13.50/kg. A ₹14.25/kg offer leaves ₹750 more. Offers and expenses stay on the device. No price is submitted or saved.
- **Checks.** Frontend build passed. All 20 Chromium checks for `price-opening.spec.ts` passed with synthetic responses across phone and desktop layouts. Three additional local checks covered English, Telugu and Kannada, keyboard controls and narrow screens. Real device and live report checks remain open.
- **Next.** Verify the two comparisons with a dated report after deployment. [M47–M50](PRODUCT_ROADMAP.md) cover household basket comparisons, last buses home, step-free entrances and schoolbook exchange.

## 31 December 2026 · M47 · Compare a household basket

- **[PR #466](https://github.com/rajuerladinny/Mypattikonda/pull/466)** builds on [#465](https://github.com/rajuerladinny/Mypattikonda/pull/465). The city basket editor compares the same quantities at two markets of the same type. A second report is requested on selection. Editing quantities recalculates locally.
- **Complete reports.** A synthetic basket of 1 kg tomatoes, 2.5 kg onions and 0.5 kg potatoes cost ₹77 versus ₹69. The ₹8 difference excludes travel. Equal totals show a tie.
- **Incomplete reports.** An absent price, another date or a different unit names the affected vegetable and prevents ranking. Zero quantities are excluded. A delayed response hides the previous comparison. An unexpected market gives a retry option.
- **Checks.** The production frontend build passed. All 26 market-page tests passed on synthetic reports across phone and desktop Chromium, including ten basket checks. Three additional keyboard and narrow-screen checks passed in English, Telugu and Kannada.
- **Pending.** Merge and deployment, followed by a physical Android check using two dated reports. No schema or Android version changes. Next is [M48](PRODUCT_ROADMAP.md), beginning with a check of return journey coverage.

## 31 December 2026 · M51–M57 before M48

- **[PR #467](https://github.com/rajuerladinny/Mypattikonda/pull/467).** Hosting efficiency and verification now come before the last-bus planner. The [roadmap](PRODUCT_ROADMAP.md) supersedes the next step recorded under M47.
- **M51 and M57.** The branch adds aggregate response counts and bytes to daily health history. Admin → Stats projects monthly costs with editable example rates. Warnings appear at 90% and 100% of budget while viewing the panel. Actual bills remain separate.
- **M52, M54–M56.** Lazy photos use responsive sizes. Offscreen slides pause. City footers skip the unused tomato request. Ticker freshness matches its five-minute interval. Public market and directory responses support revalidation. Repeated expensive reads have per-client limits on misses.
- **M53.** [CDN evaluation and rollout checklist](HOSTING_COSTS.md). Defer a proxy change until measurements show enough paid, reusable traffic. No DNS, plan, billing or infrastructure changes.
- **Local checks.** The production frontend build, Python compilation and streamed response test passed. An isolated Chromium preview with synthetic data passed at widths of 360, 390 and 768 pixels. Checked near budget, exceeded, below budget, invalid input and exclusion of missing days and today.
- **Network checks.** In an isolated Chromium test, no new slide was requested over two offscreen intervals. Loading resumed on return and manual next worked. A delayed city lookup exposed a redundant price read. After the fix, city footers made zero price requests and town footers made one with a dated price, both with immediate and delayed data. Both ticker components shared one request across a simulated two-minute remount.
- **Integration checks.** GitHub passed recovery, all backend groups, Rust and the frontend build. The bill test matched both the new heading and the month field. It now selects the exact field. The bill save/remove, forecast and delayed city tests passed together on the production frontend build with synthetic responses. See PR checks for the full rerun.
- **Pending.** Review after #465 and #466, migration 0126, deployment and a comparison of full weeks. Verify the production client address, mobile behaviour, data freshness, errors and outbound bytes per 1,000 requests. No measured production savings yet.
