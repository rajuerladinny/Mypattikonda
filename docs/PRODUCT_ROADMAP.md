# Mana Ooru 2.0 delivery plan

Updated 31 December 2026 after [#464](https://github.com/rajuerladinny/Mypattikonda/pull/464). After M45–M47, complete M51–M57 before M48. Keep milestone numbers stable. The original delivery plan remains below for reference.

The goal is for residents to find a useful, trustworthy answer and take an action in their own language. Track searches leading to a call, directions or save, alongside no matches, corrections and repeat visits. Count a tap as intent, never as a completed purchase. Establish a baseline by town before setting targets. Use aggregate data and avoid storing precise locations or raw personal queries.

## New milestones · 31 December 2026

The earlier 01–10 list covered existing features and rollout checks. See [progress](PROGRESS.md) for results and [Alpha checks](ALPHA_CHECKS.md) for device testing. The location rule from #457 stays in place. A reliable fix can open the current town and offers a way back.

| Order | What changes for residents | Acceptance test | Status |
| --- | --- | --- | --- |
| M45 | Compare two markets after costs | A higher price can leave less after expenses. Only use the same crop, date and market type. Show the difference for one load. | Implemented on branch |
| M46 | Compare a farm pickup offer | Calculate the minimum pickup price per kg or quintal that matches the market after costs. Explain who pays for pickup. | Implemented on branch |
| M47 | Compare a family’s weekly vegetable basket across markets | Carry the same quantities across two markets for one date. Show missing items and refuse to rank incomplete baskets. Keep quantities on the device. | [PR #466](https://github.com/rajuerladinny/Mypattikonda/pull/466) |
| M51 | See where traffic goes | Compare measured bytes and counts for page groups, files and APIs. Preserve gaps in old records. | Awaiting rollout |
| M52 | Download only useful photo sizes | Use responsive WebP variants, keep the first photo eager and pause the slideshow off screen. | In review |
| M53 | Evaluate free CDN delivery | Consider only fingerprinted public files. Check potential savings and document rollback before touching DNS. | [Evaluated, deferred](HOSTING_COSTS.md) |
| M54 | Avoid duplicate reads | Skip unused city price requests and share fresh ticker results across navigation. | In review |
| M55 | Recheck directory and market answers | Unchanged public responses send no body. Changed data, towns and private requests remain separate. | In review |
| M56 | Protect busy reads | Limit repeated uncached reads per client. Verify ordinary traffic and cached hits still work. | In review |
| M57 | Forecast monthly cost | Show sample size, editable assumptions and warnings at 90% and 100% in Admin. | In review |
| M48 | Plan the last bus home | Choose a return deadline and time needed at the destination. Show a feasible pair only when both journeys have verified times for the day. Handle holidays and missing return data. | After M51–M57 |
| M49 | Find places with step-free access | Pilot an entrance filter for shops and public offices. Show the source and date for each entrance. Keep unknown access separate and accept corrections for review. | Proposed |
| M50 | Match used schoolbooks locally | Match edition, board, class, language and town. Use moderated adult listings, hide children’s details and expire taken books. Start with a privacy review and synthetic records. | Proposed |

**How to test M45 and M46.** Open Market prices, select a crop and expand “Estimate net proceeds”. Enter the first market’s costs, then choose a comparison. Enter all charges for the second market or a collection offer per unit. A blank comparison must show no estimated difference. Verify both outcomes with a dated report before rollout. Keep all entered amounts out of analytics.

**How to test M47.** On a city market page with a recent vegetable basket, expand “Build my basket”, edit quantities and choose a second market. Check that each selected vegetable has a per-kg price for the same date in both reports. A missing price should name the vegetable and hide the comparison. Set its quantity to zero to compare the remaining basket. A household can see the difference before travel costs.

**First verify M51–M57.** Compare two matching weeks of usage, response times and errors with the [hosting checklist](HOSTING_COSTS.md). Keep the site usable on slow phones. A CDN switch is optional.

**Then M48.** First check which bus routes have confirmed schedules in both directions. Test the last feasible return, an earlier deadline, an unavailable return timetable and a holiday exception before suggesting journeys.

## Phase 1 · Reliability and search

### M1 · Keep services available and recoverable

- [x] Move to Render PostgreSQL and restore schema access after migration (#268–269).
- [x] Add scheduled uptime checks, morning backup age, storage and redirect checks (#270). Confirm delivery of alarms separately.
- [x] Correct Vijayawada APMC to NTR and generate Telugu launch review sheets (#270).
- [x] **M1.1** Verify the [disposable PostgreSQL 17 recovery job](../backend/recovery_drill.py) in CI. Verify the app login, schema, migration revision and sample counts. Test invalid archives. Treat failed restores as failures even when tables exist. Record elapsed time and the potential data loss window.
- [x] **M1.2a** Add [process-level monitoring](RUNTIME_HEALTH.md) for connection pressure, API latency, server errors and worker cycles. Simulate alert and recovery conditions.
- [x] **M1.2b** Distinguish upstream freshness from worker completion, and add a safe test of the alarm email.
- [ ] Owner: run the alarm test once and confirm the email arrives.
- [x] **M1.3** Show health and cost trends to authorised admins. On dependency failure show dated cached results or an unavailable state. Test both paths.

Exit when a failed restore cannot pass, a good restore is usable by the app, and operators can detect, diagnose and recover from a simulated outage. Record results in [PROGRESS.md](PROGRESS.md).

### M2 · Search all eligible places

- [x] **M2.1** Add submitted city searches with separate town caches, saved map pins, multilingual category matching and optional 1/2/3/5/10 km filters. Keep the offline index small. Respect publication and town boundaries.
- [x] **M2.2a** Share category keywords, natural phrases and spelling variants across city and bundled neighbourhood results.
- [x] **M2.2b** Filter places by known opening hours, prefer category matches and suppress repeat listings across search sections.
- [x] **M2.2c** Share known Bengaluru business aliases, check corrected pins around the 3 km Kodigehalli boundary and read explicit Monday–Sunday AM/PM hours. Additional schedules require source data.
- [x] Support English, Telugu, Kannada, spelling variants, transliteration, recent queries on device and natural phrases. Offer 1, 2, 3, 5 and 10 km filters, known opening hours and useful alternatives for empty results.

Exit when the same place resolves from search and nearby in each city fixture. Test the Kodigehalli boundary, duplicate names, widening radii, unknown hours, offline mode and zero results. Draft city fixtures stay out of public discovery.

### M3 · Make listings dependable

- [x] **M3.1** Protect CSV repeats with town-scoped source IDs and exact-row fallback. Never merge branches by name.
- [x] **M3.2** Give editors a queue for pending claims, owner updates, corrections, disputes, missing contacts and pins, hours and map closure reports.
- [x] **M3.3** Confirm or dispute individual fields with a reason. Show source and date for current checks. Keep private evidence off public pages and use Activity for undo.
- [ ] **Rollout** Apply migration 0089, review legacy CSV keys, test against each town's real coverage, and validate the 90-day hours threshold with editors. Keep the [data policy](DATA_QUALITY.md) current.

Exit when a repeat import preserves verified changes, disputed edits are reversible and separate branches stay distinct.

## Phase 2 · Daily experience

### M4 · Personalised home

- [x] **M4.1** Offer Home, Nearby, Community and My Ooru in the homepage panel. Save up to four shortcuts, directory bookmarks and optional recent views per town on this device. Follow the device colour scheme in the panel.
- [x] **M4.2 shared components** Reuse the home navigation and icons before the footer on public inner pages. Follow the device theme on shared surfaces and loading states. Recommend related sections from custom shortcuts and similar Kodigehalli places from neighbourhood stars. Neither uses browsing history.
- [x] **M4.2 visual pass** Check mobile search suggestions, directory loading, pilgrimage guides, Tirumala links and neighbourhood saved places in device dark mode. Share action icons and translated loading states.
- [ ] **Homepage town switcher** Verify that the control beside the town name opens the existing picker on small screens and that a visitor who declines location can still choose and keep a city. See [progress](PROGRESS.md).
- [ ] **Further QA** Review remaining custom layouts, particularly map overlays and forms, on physical devices.

Exit when users can switch language, reset preferences and reach existing services on a small phone or keyboard without losing deep links.

### M5 · Mana AI

- [x] **M5.1** Start [grounded local answers](AI_ARCHITECTURE.md) under /search?mode=mana. Use local rules, existing voice input, selected areas, directory listings, market reports, TTD guidance and two short follow-ups. No model credentials or spend.
- [x] **M5.2** Add hospitals and bakeries, selected-town confirmation, exact India dates, historical labels, comparison follow-ups and checks for unsupported quantities. Test synthetic voice and release expiry.
- [ ] **M5 launch checks** Evaluate live evidence coverage, real microphones, recognition accuracy and latency on devices in all three languages. Model budget remains zero. Verify spending controls before adding any optional provider.

Exit when multilingual evaluations check every factual claim against retrieved records, missing data produces a clear fallback and a budget limit disables model use cleanly.

### M6 · Neighbourhood updates

- [x] Combine notices, outages, road changes, clinic tokens, local events and neighbourhood posts. Add moderation, source, expiry and opt-in alerts by area.
- [ ] Confirm a real alert and the stop button on physical phones.

Exit when expired and out-of-area notices disappear, duplicate alerts are suppressed and residents can unsubscribe.

## Phase 3 · Location and commerce

### M7 · Interactive map

- [x] Match the Bengaluru map heading and scope to the selected starting point. Label approximate GPS matches and handle missing locality names.

- [x] Draw the listed places as category pins and counted groups, from the same rows as the list. Measure the circle, both lists and the verified search from the chosen starting point. Say which distances are straight lines and link to a road route.

- [x] Search the visible part of the map, save several starting points, compare places and plan a trip with several stops.

Exit when map and list agree under identical filters and route estimates are distinguished from straight-line distances.

### M8 · Local availability and prices

- [x] Pilot merchant stock updates, comparable units, offers, shopping lists, reservation requests and WhatsApp enquiries.
- [x] Price alerts, and notices to the shop and the resident about a request.
- [ ] Run it with a first real shop.

Exit when stale stock requires confirmation, incompatible pack sizes are flagged and only merchant acceptance confirms a reservation.

### M9 · Travel and pilgrimage planning

- [x] Hyderabad four-day planner in Journey. Choose stops, share a dated plan, check the palace closure and compare entered cab distances. Device review remains open.

- [x] Combine journey and pilgrimage guides with official notices, travel times, family preferences, weather, lodging links, dated cost estimates and shareable itineraries.
- [x] Start with Tirumala, Srisailam, Mantralayam and Yaganti.
- [x] Review sources for Ahobilam, Mahanandi, Lepakshi, Kanipakam, Srikalahasti and Arunachalam before adding each.

Exit when closed festival windows disappear on IST boundaries and unknown availability or travel times stay explicit.

## Phase 4 · Community and revenue

### M10 · Civic issues and participation

- [x] Moderated issue reports, location and photo controls, community confirmations, official complaint links and status history.
- [x] Volunteer help days, polls on issues, contribution badges and an alert when a report changes.

Exit when residents can correct or withdraw a report and community updates are clearly distinguished from authority decisions.

### M11 · Merchant tools

- [x] Extend the owner portal with enquiries, aggregate analytics, message drafts the owner approves, business cards and QR links. The drafts use fixed rules, not a paid AI model.
- [x] Add subscription controls: an owner asks for a plan or to stop it, and an editor calls and does it.
- [x] Label sponsorship separately from verification and organic ranking.
- [ ] Test willingness to pay for free, ₹199, ₹499 and ₹999 monthly tiers before enabling billing. The question is on each owner's private page; it needs at least 10 answers.

Exit when merchants can see only their own data, review promotional drafts and understand what each tier provides.

### M12 · Insights and expansion

- [x] Aggregate demand, unanswered searches and market trends. Evaluate predictions against a simple baseline and suppress small samples: the "How it is doing" report in Stats.
- [x] Automate city onboarding and language review using the [city checklist](CITY_LAUNCH.md): the city check and the Area names tab.

Exit when each new city passes data, coverage, storage and editorial checks. Publish only after local review.

## Phase 5 · Product quality and distribution

Apply performance, accessibility, privacy and security checks to every change. These milestones extend them across the product.

### M13 · Performance

- [x] Measure cold and repeat visits on constrained networks. Set budgets for page size, code and API latency, checked on every change.
- [x] Add a low-data mode, automatic on data saver and 2G.

Exit with before/after measurements and automated regression checks.

### M14 · Android and offline use

- [x] Improve existing PWA and Android flows for deep links, offline reading, updates and notification preferences.
- [ ] Run the device tests in `android/README.md` on real phones.

Exit after device tests for fresh install, upgrade, lost connectivity and denied permissions.

### M15 · Discovery and growth

- [x] Expand multilingual structured data, sitemaps, share previews and opt-in referrals.

Growth follow-up in review · G1 and G2 give the Hyderabad planner its own search page and multilingual card. G3 uses M22 self-service claims. G4 and G7 turn published daily information into a reviewable caption. G5 shows new and returning browsers together. G6 retains opt-in invites and counts planner share actions without adding referral IDs. Check actual previews, Search Console and shop participation after release.

Exit when canonical URLs resolve, drafts stay excluded and shared links retain the intended language and area.

### M16 · Security and privacy review

- [x] Audit permissions, abuse controls, consent, retention, account deletion and incident handling across roles and towns.

Exit when automated tests cover cross-town isolation and sensitive actions, and a recovery exercise has a recorded outcome.

### M17 · Being found on Google

- [x] **Part 1** Show administrators which pages Google and Bing have read in each town, what they could not open, and how people arrive (app/found.py). Released.
- [ ] **Part 2** Links between pages (released), one main copy of pages shared by towns (released), shorter titles (released), fuller pages (released). Then act on a week of real numbers.

- [ ] **30 December follow-up** Review the city and search changes below after deployment. Recheck locality canonicals and old error examples after Google's next crawl. Compare the two Kasapuram pilots with unchanged routes using clicks and directions per 100 views. Keep city publication and listing corrections with local editors.

Exit when every open town's main pages have been read by Google and none are refused.

### M18 · Fill the empty pages

- [x] **Part 1** Emergency numbers in every town.
- [ ] **Part 2** Holidays for 2027, Andhra Pradesh and Karnataka, from the official orders, as drafts for the owner to compare and publish (waiting for the two PDFs).
- [x] **Part 3** Last dates for exams, scholarships and schemes, from official pages, as drafts (released, PR #335; the owner checks and publishes each).
- [ ] **Part 4** Trains, only from a current official timetable (waiting for the January 2027 one).
- [x] **Part 5** Keep pages that are still empty out of the menus (released, PR #336).

Exit when no menu link in an open town leads to an empty page.

### M19 · Every town's shops, doctors and schools on the right page

- [x] **Part 1** Shops page: each town's shops, places to eat and places to stay from its open map list, by kind, with distance and a map link, under the shops owners and editors added (released, PR #337).
- [x] **Part 2** The same for Doctors, Schools and Services (released, PR #338).
- [x] **Part 3** "Is this your shop?" on each place, checked by the site's owner before anything shows (released, PR #339).
- [x] **Part 4** Faster opening: fewer requests on the home page, no buttons for empty pages while it loads, and no early download of the town list on a slow phone (released, PR #340).

Exit when each open town's Shops, Doctors, Education and Services pages show its own map list, with its source named.

### M20 · Everyday places and prices

- [x] **Part 1** Temples, churches, mosques and dargahs, bus stands and railway stations from each town's open map list (released, #341).
- [x] **Part 2** Petrol bunks, post offices, police stations and cinemas from the open map (released, #342).
- [ ] **Part 3** Bring shop owners in: a ready WhatsApp message and a printable card that open a shop's "Is this your shop?" page. (invite screen, message and cards released, #343; tracking and count released, #345)
- [x] **Part 4** Daily Agmarknet prices via data.gov.in and comparisons with nearby markets ([#447](https://github.com/rajuerladinny/Mypattikonda/pull/447)). The public API returned dated prices on 30 December 2026.
- [x] **Part 5** Released. District import coverage, consistent titles, dated sharing, saved markets, basket and net estimates, alerts and comparisons. Follow up separately on Bengaluru report dates and two weeks of aggregate usage. See the [market backlog](MARKET_PRICE_BACKLOG.md).

Exit when parts 1 and 2 are live in each open town and market prices either show from a named source or stay out of the menus.

### M26 · Family trips

- [x] **Part 1** Visakhapatnam and Araku trip planner (live, #379).
- [x] **Part 2** Bengaluru and Vijayawada trips (live, #380).
- [x] **Part 3** One "Trips" page with every trip, linked from each town's home page (live, #381).
- [x] **Part 4** My own trip: families choose their own places and days. Step 4a: choose, add own stops, times, budget, save on the phone, share (live, #382). Step 4b: "Put in a good order", warnings, ready trips, print page (live, #383).

Exit when each trip shows hours and prices only from named official pages and can be shared on WhatsApp.

### M27 · Sankranti in our towns

- [x] One festival page per town: days, greeting picture, muggulu photo contest, events and trips (live, #384).

Exit when the page is live before 11 January 2027 and an editor approves contest photos daily that week.

### M28 · Complete the places to visit

- [x] Hours from official and government pages, map positions and Kannada names (27 December 2026).
- [ ] Hours for the other 26 places, when an official source can be read or an editor calls.
- [ ] Photos for places without one, free licence only.

Exit when every place shows checked hours or clearly says to check before going.

### M29 · Sankranti week

- [x] Alert when the photo contest opens, reminder for admins about waiting photos, and the winner's picture to share.
- [x] M35: the whole week rehearsed on a private copy, with fixes for crowds, weak signal and shared networks.
- [x] Police station pages for the towns that list stations. Left: call the draft numbers and publish the ones that answer.
- [ ] After 18 January: check that the alert went out, how many tapped it, and that each town's winner shows.

### M30 · Fill the empty pages

- [x] Part 1: an events form that is quick on a phone.
- [ ] Part 2: 2027 holidays from the two government orders (waiting for the owner's PDFs).
- [ ] Part 3: train times from the January 2027 timetable.

### M32 · Maha Shivaratri

- [x] Festival page for every town: date, greeting picture, nearest Shiva temples, programmes.
- [ ] Festival timings of the temples, only once they announce them (late February).

### M33 · Exam season

- [x] Part 1: exam page, own timetable to share, reminder the evening before.
- [ ] Add the 2027 dates from the boards' own PDFs (waiting for the owner's files).
- [ ] Results season: links to the official results pages on the day (April to May).

### M34 · Ugadi

- [x] Page, greeting picture, links from mid-March, full text for search engines.
- [ ] Temple programmes, only once they announce them (late March).

### M36 · Answer what people already search for

- [x] **Part 1** A town's own name: facts, a real About page and a title that begins with the town, for all nine towns (Pattikonda and Guntakal first).
- [x] **Part 2** A map data refresh can never drop an area page that search engines have.
- [x] **Part 3** Railway station to bus stand, and more distances people ask for.
- [ ] **Part 4** NTR Bharosa pension page (its official website refuses automated reading; needs the owner's screenshot or PDF).

### M37 · Help search engines show more of our pages

- [ ] **Part 1** Pages that are nearly the same in every town get the town's own content: temple trips first (live, #409), then news (live, #410), then weather, timings and emergency (live, #413), then temples and sights (live, #415).
- [ ] **Part 2** Area pages answer at the top (a hospital, bank and school close by, distance to the bus stand; live, #411).
- [ ] **Part 3** Clean the lists: a place shown once (in review), then names that say nothing hidden.
- [ ] **Part 4** More links from town and place pages to nearby areas.

### M38 · A better home page for the towns

One home page for every town that isn't a big city, with the design the owner approved on 29 December 2026: today's cards, eight large buttons, the nearest hospital, medical shop, bank and bus station, places to go, the town in a few facts and short news. Built for six towns; new towns get it by default. Live (#435). Next: compare visits and taps in mid-January.

### M39 · A better Buses page for every town

The bus stand, road distances and railway station first, next buses where a town has real times, and one card to add a time. Live (#436). Next: train times after the January 2027 timetable.

### M40 · A better Shops page for every town

Search first, then the kinds of shops with their number and the nearest by name; in a town with few known shops, all of them, a card to add the missing ones and the towns nearby. The made-up example shops leave the lists. Live (#437).

### M41 · Road distances between more towns

A page for each pair of our towns and for the places people go to from the big cities, measured by two route planners. Live (#438).

### M42 · A better Places to visit page for every town

The best-known place first, close places as photo cards, ready-made trips, farther places, search and "Near me"; road distances from every town. Live (#440).

### M43 · A better page for each temple and place to visit

Timings and the route first, the road from each of our towns, the closest places and the trips that stop there. Live (#441). Next: a map point for Urukunda.

### M44 · More taps from Google

One kind of page at a time; titles that already get taps and all addresses stay. Part 1, area lists for every city (closest place, small map, groups), live (#443). Next: police stations with checked numbers, vegetable rates when the price key is saved, then a comparison in mid January, which also shows how the trip pages of 28 December do.

### M23 · Hyderabad ready to publish

Introduction, photo, stations and its own road distances. Live (#439); published by the owner on 30 December 2026. Next: train times after the January 2027 timetable.

### City, engagement and Android milestones

- **M21 · Real local timings** (part 1, the bus times screen, released, #346; part 2, help from residents, released, #347; part 3, timings from temples and clinics, released, #348) Bus times from the bus stands and residents, trains from the official January 2027 timetable, temple hours from the temples, and the 2027 holidays from the official orders.
- **M22 · First real shops** (part 1, from the call to a live page, released, #349; part 2, hours by buttons, enquiries and a progress list, released, #350; then 3 to 5 real shops on one Pattikonda street) One town, a few real shops: claim a page, answer an enquiry, and answer the price question (M11). Fix what gets in their way.
- **M23 · Open the big Telugu cities** (Vijayawada and Visakhapatnam published by the owner; Hyderabad published on 30 December 2026; review tools merged in #353, Vijayawada prepared in #355, Hyderabad and Visakhapatnam previews merged in #356, expanded lists for Visakhapatnam in #358 and Hyderabad in #361; the owner publishes each) Hyderabad, Vijayawada and Visakhapatnam: a native speaker's check of area names, tidied lists, then publish one at a time.
- **M24 · Reasons to come back** (part 1, "This week" writes itself every Monday; part 2, a Sunday evening message people can choose; part 3, real events from organisers' own pages, as drafts; part 4, a count of whether people come back, first answer on 11 January 2027; weekly digest already available, opt-in event reminders and daily in-portal stock review merged in #353, next-stop suggestions merged in #356, shareable city day plans merged in #359) A reminder the evening before an event, a weekly summary to share on WhatsApp, and a daily "is this still in stock?" question for shops.
- **M25 · Android app on the Play Store** (release checker merged in #353, device verification tooling merged in #356, part 1, name, icon, store page and answers, and the posting rules and hiding a person's posts, which Google asks for, 23 December 2026; next: part 2, the app in Play Console; live app association outstanding) Tests on real phones (M14), a signed release and app links.
  - 30 December 2026. The isolated demo and public site have #455. The Play drafts now use the pension department eligibility page. Verify the same link in the app before sending for review.
  - 30 December 2026. Google rejected an inaccessible government information source. [Source checks before another closed test submission](ANDROID_APP.md#government-source-checks) remain open until the changes are deployed and tested from a signed-out phone.
