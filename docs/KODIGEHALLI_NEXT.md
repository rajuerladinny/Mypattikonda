# Kodigehalli delivery plan

Start here for the next change. Read only the active row and the linked files. Record checks here and use the merged PR and Render status to confirm release.

**Baseline** · PR #150 delivered 42 map references plus Q-Mart. Sowmya Sankalp remains the centre. Seven landmarks can start walking directions.

| Step | Scope | Acceptance check |
| --- | --- | --- |
| M21.1 · Nearby services | Find pharmacies, salons, restaurants, cafés and juice counters, and mechanics using the seven landmarks and adjoining roads. | Each category has distinct public map IDs, a locality and a conservative distance band. Exclude ambiguous matches. |
| M21.2 · Discovery | Connect the apartment dashboard, map and applicable shop filters. Keep English and Kannada labels. | Category, radius, search and walking links work on mobile and desktop. Keep unconfirmed results out of verified and open-now results. |
| M21.3 · Coverage checks | Track duplicate IDs and category coverage in automated tests. | No repeated map ID, no loss of the existing grocery and bakery coverage. Check the deployed pages. |
| M22 · Private marketplace | Extend the members space with structured buy, sell, rent and exchange listings. | Test private photos, price, availability, filtering, membership revocation and association boundaries before rollout. |

## Files

- [Field checks and publication rules](KODIGEHALLI_PILOT.md)
- [Map references and origins](../frontend/src/components/localRetail.ts)
- [Results](../frontend/src/components/NearbyRetail.tsx) and [resident dashboard](../frontend/src/pages/Neighbourhood.tsx)
- [Browser checks](../frontend/e2e/bengaluru.spec.ts)

Map listings may be incomplete. Leave hours, phone numbers and entrance pins unset until checked locally. Keep field verification separate from software release.

## Handoff · 13 December 2026

M21.1–M21.3 merged in [PR #151](https://github.com/rajuerladinny/Mypattikonda/pull/151). M22 implementation follows below. Check the latest merged PR for deployment status.

- 37 additions across 6 pharmacies, 8 salons, 11 restaurants and food counters, 6 cafés and drinks shops, and 6 mechanics. Total of 79 distinct map references plus the separate Q-Mart resident tip. The OpenStreetMap layer is counted separately.
- Search the seven landmarks independently. Keep the distance bands relative to Sowmya Sankalp. A landmark selected for walking directions only affects the external route. Several juice listings had conflicting categories, so the drinks results include broader 1.5 and 2 km bands.
- The production build, 16 local browser checks and all four GitHub jobs passed. Release only after the full repository checks pass. Confirm the deployed bundle and the five category links.
- Fieldwork remains open. Check entrances and business status with each location before promoting a lead to the verified directory.

## M22 handoff

[My apartment → Community → Apartment marketplace](https://mana-ooru.com/bengaluru/society/space?market=1) uses the existing association approval flow. Existing text posts remain readable. Structured listings can include one photo, price or budget, and a daily or monthly rental period. Members can search the most recent 50 listings and narrow by type, maximum price or status. Only the author and their association can change availability or remove a listing.

- Apply migration 0073 before serving the new API. Downgrading it discards structured details and photos.
- Private photos use a membership-checked endpoint, no public media URL and no browser cache. Removing a post clears its photo. Test both revoked members and other associations.
- Local checks passed for the production build, four society backend tests and all 18 focused phone and desktop checks. The UI test uses a simulated member. Never seed demo listings into the public site.
- Next candidate milestone is a private way to express interest without publishing phone numbers. Payments and messaging are outside M22.

## M23 · Private enquiries

1. Let an approved resident ask about availability, price or a viewing on another person's available listing. Use preset questions and replies so the enquiry cannot carry a phone number.
2. Show the enquiry only to that resident and the listing author. An association can answer for its own listings. Moderators have no access to residents' conversations. Allow withdrawal and one pending enquiry per resident per listing.
3. Add a private inbox independent of the latest 50 posts. Test cross-association isolation, member removal, closed listings, old text posts, phone and desktop flows. Use demo data only in tests.

### M23 handoff

- [Marketplace](https://mana-ooru.com/bengaluru/society/space?market=1) → **Ask privately** → choose a question → **Send question**. Use **Private enquiries** for sent and received items. Replies are Yes or No. No free text, contacts or external notifications.
- The inbox shows pending questions and the latest 50 replies. It refreshes every minute while the marketplace is active. A buyer may withdraw a pending question. A reserved or closed listing cannot receive questions or replies until made available again.
- Migration 0074 stores question and answer codes and ties them to existing posts and members. A partial unique index prevents simultaneous pending questions from the same resident on a listing. Downgrading drops all enquiries.
- [API](../backend/app/routers/society_space.py) · [Enquiry UI](../frontend/src/pages/MarketEnquiries.tsx) · [Access tests](../backend/tests/test_society_space.py). Keep the members-space API outside the service worker cache.
- M24 candidate · mutually agreed pickup windows using preset times and common-area options. Keep flat numbers, contact details and payments out of this flow.
- Local validation passed for the production build, migration 0074, five backend tests and six phone and desktop checks. Browser fixtures use simulated residents.

## M24 · Agreed pickup windows

1. After a Yes reply, the listing author proposes a date in the next seven days, a one-hour IST window and a common area. Only the enquirer can confirm or decline. Either party can cancel.
2. Keep one active arrangement per listing. Reject stale actions, hide expired details and clear plans when access ends or a listing closes. Show active plans independently of the latest 50 replies.
3. Test permission boundaries and expiry on the server, then run the marketplace checks on mobile and desktop. Use demo data for screenshots.

The marketplace uses React and TypeScript, FastAPI and PostgreSQL. Rust compiled to WebAssembly powers separate modules such as [search](../wasm/search) and [metro routing](../wasm/metro).

### M24 handoff

- In **Private enquiries**, choose **Arrange pickup** after replying Yes. Choose main gate, lobby or clubhouse and a one-hour window beginning at 9 am, 1 pm or 6 pm IST, tomorrow through day seven. Residents should select only places that exist at their complex.
- Unconfirmed offers disappear at the start of the slot. Confirmed plans remain visible until the end. To change plans, cancel and propose again. A new proposal requires fresh confirmation. Booking does not change the public availability of the listing.
- Migration 0075 adds one private plan per post. Expired records are hidden and replaced on a new offer. Downgrading removes pickup plans. [API](../backend/app/routers/society_space.py) · [UI](../frontend/src/pages/MarketPickup.tsx)
- Local checks passed for migration 0075, the production build, six backend tests and eight mobile and desktop checks.
- Next candidate, M25 · offer an optional calendar download for confirmed pickups. Keep resident details, member links and contact data out of the event.

## M25 · Optional calendar download

Generate a single local .ics event when a participant taps **Download calendar file** on a confirmed pickup. Use UTC timestamps for the IST slot. Include a generic title and the agreed common area. Exclude resident names, listing text, keys, URLs and internal IDs. Warn that cancellation will not remove a downloaded event. Test both screen sizes, file privacy, time conversion and the confirmation requirement.

### M25 handoff

- M24 merged in [PR #154](https://github.com/rajuerladinny/Mypattikonda/pull/154). M25 adds a [browser-only export](../frontend/src/pages/pickupCalendar.ts) to the confirmed plan. Calendar import is optional and does not subscribe to updates.
- Local production build and eight browser checks passed. Checks cover UTC conversion, the confirmation requirement and excluding personal fields. An expired slot cannot be exported.
- Next candidate, M26 · show a short private checklist for upcoming pickups and let the two participants mark a handover complete.

## M26–M27 · Handover and nearby shops

- M26 · Show upcoming pickups in time order. After the start, each participant can acknowledge handover. Only both confirmations complete it. Preserve private access and make stale actions safe.
- M27 · Run nearby distance, ranking and duplicate detection in Rust compiled to WebAssembly. Compare with TypeScript on the local shop data. Preserve approximate distance bands, named branches and a fallback if WebAssembly cannot load.
- Check the production build, database migration, Rust tests, browser behaviour and live deployment. Use simulated residents for screenshots.

### M26–M27 handoff

- [Apartment marketplace](https://mana-ooru.com/bengaluru/society/space?market=1) shows the next confirmed pickup. Tap the card for all confirmed pickups in time order. Each party confirms separately during the agreed hour. After both confirmations the meeting details are cleared, the private enquiry records the completion time and the listing author retains control of availability. The Completed filter covers the replies in the inbox. Migration 0076 adds two acknowledgement flags and a completion timestamp.
- [Nearby engine](../wasm/nearby/src/lib.rs) ranks exact names, then prefixes, then other matches by distance. For mapped points, a verified name within 150 m takes priority. Same-name map entries of the same kind within 25 m are treated as likely duplicates. This display filter never deletes source data. Public references with no coordinates keep their approximate bands and distinct same-name branches.
- The [browser adapter](../frontend/src/components/nearbyEngine.ts) uses normalized IDs and a TypeScript fallback. Rebuild with scripts/build-wasm.sh. Run node scripts/check-nearby.mjs for reference comparisons. Local checks passed for 282 map rows at seven origins and three radii, three Rust tests, six server tests, migration 0076 and 24 mobile and desktop checks.
- Next candidate · let residents flag an incorrect pin or a missed branch from a shop card. Keep corrections in the existing review process.

## M28–M31 · Neighbourhood guide

1. Refresh the shop cards first. Use category illustrations with visible labels, compact filters and accessible map actions. Check groceries and pharmacies on a narrow phone.
2. M28 · Pass the shop name and location to the existing correction form. Route missing shops to editor review.
3. M29 · Use the existing Rust search engine for English, Kannada and Telugu names, categories and spelling variants.
4. M30 · Provide a downloadable offline directory of public local references. Keep private and saved account data out.
5. M31 · Show coverage by apartment, category and radius. Label distance estimates and gaps transparently.

### M28–M31 handoff

- Open [Near home](https://mana-ooru.com/bengaluru/neighbourhood) and choose a category. Edit info opens a prefilled correction. Search or expand a coverage group to report a missing shop. Residents still submit the form for review.
- The local guide searches across all 79 map references and one resident tip. An isolated Rust WebAssembly index handles spelling variants without replacing the town search index. Plain substring matching remains available while it loads or if it fails.
- Offline copy downloads a static HTML snapshot of these references. Use Find in page offline. Download again for changes. Maps and submissions need a connection.
- Coverage compares seven landmarks at 500 m, 1 km, 3 km and 5 km. It adds an upper estimate of each landmark’s displacement from Sowmya Sankalp to each listing’s distance band. Shops near a boundary can be omitted. Counts exclude the separate OpenStreetMap layer and do not establish completeness or verified opening hours.
- Regression checks in frontend/e2e/bengaluru.spec.ts cover mobile and desktop layouts, form routing, multilingual queries, offline reading and switching landmarks independently of the saved home.

### M32 · Schools and colleges

- [Near home](https://mana-ooru.com/bengaluru/neighbourhood) offers Schools, Colleges and Preschool & tuition. The [Education page](https://mana-ooru.com/bengaluru/education) includes the wider 5 km set. Map list, coverage, offline copy and the Rust search index use the same public references.
- The [education data](../frontend/src/components/localEducation.ts) records Google Maps place IDs and approximate distance bands from Sowmya Sankalp, reviewed 14 December 2026. At 3 km the sample includes 11 schools, 10 higher education or PU institutions and 12 preschool or tuition entries. The wider 5 km set adds two schools, four colleges and two preschools. Distinct programmes on the same campus can share an address.
- These references do not supply verified map pins, hours, admission status or endorsements. They are excluded when filtering for open places. The 1 km college view offers a wider search. Before adding entries, check the campus and place ID, update the offline and coverage counts and run the Kodigehalli browser tests.

The [Belathur Road school address](https://www.kangarookids.in/preschool-in-bangalore/belathur-road/contactus) identifies United Sai Arcade as its neighbour. Its map link uses the car entrance. United Suncity is a separate complex. A resident identified Vaishno Serene opposite Jeevika Medicals. Radiant Silver Bell and Radiant Silver Bell 2 have distinct map IDs and streets.

### M33 · Coverage audit

The [neighbourhood guide](https://mana-ooru.com/bengaluru/neighbourhood) and [pilot list](https://mana-ooru.com/bengaluru/map?pilot=kodigehalli&view=list) now offer the same 22 categories. The home page shows six shortcuts before expansion. The neighbourhood picker also has an aggregate All shops option.

The directory now has 258 public map references and one resident tip. From Sowmya Sankalp the list includes 151 entries at 1 km, 217 at the default 3 km and 259 at 5 km. The map shows the resident tip separately. Distances use approximate upper bounds. No college is currently listed within 1 km. The existing OpenStreetMap sample and verified database records remain separate. Coverage measures how many records we have, not how many places exist.

| Category | 1 km | 3 km | 5 km |
|---|---:|---:|---:|
| Apartments and layouts | 21 | 29 | 38 |
| Groceries including Q-Mart | 20 | 23 | 24 |
| Bakeries | 16 | 17 | 18 |
| Fruit and vegetables | 5 | 6 | 8 |
| Restaurants | 11 | 13 | 15 |
| Cafés and juice | 3 | 6 | 8 |
| Salons | 8 | 9 | 11 |
| Mechanics | 6 | 7 | 8 |
| Pharmacies | 6 | 8 | 9 |
| Schools | 4 | 11 | 13 |
| Colleges | 0 | 10 | 14 |
| Preschools and tuition | 10 | 12 | 14 |
| Gifts and stationery | 4 | 7 | 8 |
| Hotels and stays | 1 | 7 | 8 |
| Places of worship | 10 | 11 | 12 |
| Shopping centres | 1 | 3 | 5 |
| Clinics and hospitals | 9 | 11 | 12 |
| Banks and ATMs | 2 | 6 | 7 |
| Fitness and yoga | 5 | 7 | 9 |
| Pet care | 3 | 4 | 5 |
| Transport stops | 2 | 5 | 7 |
| Parks | 4 | 5 | 6 |

- The [new local references](../frontend/src/components/localPlaces.ts) include place IDs for branch checks. Preserve separate campuses and remove duplicate entrances. Private apartment access, clinic capabilities, school admissions and opening times are not inferred.
- Run the Kodigehalli and lake guide tests in frontend/e2e/bengaluru.spec.ts after changing categories. They compare both pickers, exercise each category with no verified records, check map links, radius expansion and offline totals, and keep city-specific results separate.
- This audit covers the public pilot categories. Home-service bookings and the editor report still use their own reviewed data.
