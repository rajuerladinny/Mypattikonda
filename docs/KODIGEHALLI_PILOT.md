# Mana Ooru · Kodigehalli neighbourhood pilot

**Product brief and implementation roadmap**

- **Location** — Kodigehalli near KR Puram, Bengaluru · Whitefield rollout
- **Status** — Boundary selected and field research started · 13 December 2026

## Project prompt

Build a neighbourhood directory within Mana Ooru Bengaluru that helps residents of Kodigehalli near KR Puram find nearby shops, apartment communities, services and public facilities. Start with a small, clearly mapped area. Make it easy to check whether a place is open, see when its details were last confirmed, get directions, contact the business or report an error.

Give owners a free way to submit or claim a listing. Let local editors review each submission, separate verified facts from promotional claims and correct stale information. Grow through resident recommendations, apartment associations and direct owner participation. Expand across Bengaluru once the pilot shows residents can reliably find what they need.

## 1. Define the pilot boundary

- Use Whitefield as the rollout grouping. Keep each listing’s actual locality and postal address.
- Use Kodigehalli near KR Puram. Check each address with a local editor before importing listings. Avoid mixing in similarly named neighbourhoods.
- Start with a 3 km radius and allow expansion to 5 km. Show the selected radius and label straight-line distances clearly.
- Count places inside the boundary separately from providers outside it who deliver or work there. Keep an area picker available when location access is declined.
- Aim for comprehensive coverage. Track streets surveyed and missing categories before claiming completeness.

### Selected pilot centre

The project owner selected **Sowmya Sankalp Apartment** in Kodigehalli near KR Puram. Use **13.004874, 77.730565** from the [project map](https://houssed.com/bangalore/sowmya-builders/sowmya-sankalp-100600) for straight-line distances. This is a reference point only. An on-site visit is still needed to verify the entrance. The earlier Sadaramangala Lake reference was about 229 m southwest.

- [Core map, 3 km](https://mana-ooru.com/bengaluru/map?pilot=kodigehalli&radius=3) · [Extended map, 5 km](https://mana-ooru.com/bengaluru/map?pilot=kodigehalli&radius=5)
- Use the Bengaluru area code `kodigehalli-kr-puram`. The map uses its published coordinates. Whitefield remains the rollout grouping. The boundary crosses neighbourhoods and postal districts. Confirm each listing’s PIN individually.
- The map filters verified, published, non-fictional records by straight-line distance before pagination. It shows the nearest 100 matches. Service coverage alone does not qualify as a physical pin.
- Start at Sowmya Sankalp and survey Sadaramangala Main Road, then check Kodigehalli Main Road toward Ayyappa Nagar, Hoodi Main Road and Kaveri Layout. Record the actual entrance coordinates before classifying any candidate as core (up to 3 km), extended (over 3 through 5 km), or outside.
- Research batch KRP-001 through KRP-051 is a separate review sheet. The 51 candidates cover 13 requested categories. A map reference is a lead only. Check identity, duplicates, current operation, permitted reuse, address and location before editorial review. Upload the sheet in Admin → **Pilot** → Review places (see section 9); it is not in this public repository.

## 2. Directory coverage

| Category | Include |
|---|---|
| Residential | Apartments, gated communities, paying guest accommodation and rentals |
| Groceries | Supermarkets, kirana and general stores |
| Personal care | Salons, barbers, beauty parlours and spas |
| Automobile | Two-wheeler mechanics, car garages, tyre and puncture repair |
| Education | Schools, colleges, preschools and tuition centres |
| Beverages | Juice shops, tea stalls and cafés |
| Shopping | Gift shops, stationery, clothing and footwear |
| Fresh produce | Vegetable shops, fruit sellers and flower shops |
| Food and stays | Restaurants, tiffin centres, bakeries, cloud kitchens, hotels and lodges |
| Places of worship | Temples, churches and mosques |
| Entertainment | Malls, cinemas and gaming centres |
| Healthcare | Hospitals, clinics, pharmacies and diagnostic laboratories |
| Financial services | Banks, ATMs and insurance offices |
| Home services | Plumbers, electricians, carpenters, cleaners and appliance repair |
| Fitness | Gyms, yoga centres and sports academies |
| Pet services | Veterinary clinics, grooming and pet shops |
| Transport | Bus stops, Metro connections and auto stands |
| Public facilities | Parks, playgrounds and government offices |

## 3. Listing and onboarding workflow

1. **Collect candidates** through owner submissions, field visits, resident suggestions and sources that permit reuse. Record the source, collection date and photo permissions.
2. **Check for duplicates** using name, street, map pin and public business contact. Keep distinct branches separate.
3. **Review before publishing.** Confirm the category, address, locality and map pin. Check opening hours and contact details where supplied. Mark missing details as unknown.
4. **Publish a dedicated page** with authentic photos, directions, distance, public phone or WhatsApp, products, services, price range, delivery coverage, offers, reviews and the last checked date where available.
5. **Handle claims and corrections.** Let owners request control and residents flag incorrect or closed listings. Keep evidence private and record the editor’s decision.
6. **Recheck stale records.** Expire offers automatically, queue reported closures for review and remove unsupported badges. Never fabricate reviews or list demo records as real places.

Keep owner claims, editorial verification, worker ID checks and paid placement distinct. A payment cannot grant a verification badge.

## 4. Apartment communities

Each apartment gets a public overview with location, approved photos, amenities, nearby services and permissioned rental or sale listings. Provide a separate membership-controlled space for announcements, maintenance contacts, events, resident discussions and buy-and-sell posts.

Confirm association participation before enabling private features. Restrict member content to approved residents. Keep unit numbers, personal phone numbers, access instructions and private discussions out of public pages, search results and assistant answers.

## 5. Discovery and language support

Build on the existing Bengaluru area picker, service filters and shop directory. Add map and list views, distance, category, hours, delivery and verification filters. Support English, Kannada, Telugu and Hindi queries.

| Resident question | Expected behaviour |
|---|---|
| Which supermarket is open near me? | Show stores with known hours matching the current Bengaluru time. Label unknown hours separately. |
| Find a bike mechanic within 2 km. | Filter for two-wheeler repair and display measured distance from the chosen point. |
| Which schools are near my apartment? | Use the selected apartment’s public map pin and show matching schools. |
| Which vegetable shops deliver here? | Show shops with confirmed delivery coverage for the chosen area. |
| Are there 2 BHK flats near Kodigehalli? | Show active, approved rental listings and their update dates. |
| Where can I walk for dinner? | Show nearby restaurants and link to walking directions. Avoid estimating walking time without route data. |

Use reviewed records for assistant answers and link back to the listing. When no match exists, explain which filters were applied, offer a wider search and clearly label external map results. Never invent availability, ratings or contact details.

## 6. Milestones and acceptance criteria

These are planning targets. Adjust them after the initial survey. Count each published record once, even when it belongs to several categories.

| Milestone | Proposed target | Completion check |
|---|---|---|
| M1 · Boundary | 3–5 km | Local editor confirms the centre, PIN code, boundary and streets to survey. |
| M2 · Apartments | 50+ | Deduplicated apartment pages have checked locations and public details. |
| M3 · Local businesses | 300+ | Published records pass review. A coverage report identifies missing categories and streets. |
| M4 · Education and healthcare | 50+ combined | Editors check names, addresses and public contacts. Track overlap with M3. |
| M5 · Service providers | 50+ | Approved profiles have skills and service areas. ID checks are displayed separately. |
| M6 · Map discovery | All 18 categories | Map and list filters agree. Test location denial, empty results and corrections. |
| M7 · Owner onboarding | 50 owners | Owners complete a reviewed claim or submission and can request updates. |
| M8 · Apartment communities | 10 active communities | Approved members can post and non-members cannot access private content. |
| M9 · Local assistant | 4 languages | Test the six example questions in every language, including missing-data cases. |
| M10 · Android pilot | Test release | Validate signed build, location permissions, privacy disclosures, device testing and Play Console readiness. |

## 7. Organic launch and measurement

Start with free listings. Invite participating associations and owners to share their own approved pages through QR codes and community channels. Ask residents to suggest missing places and report inaccurate details. Obtain permission before posting in groups.

Review weekly coverage by street and category, zero-result searches, directions and contact taps, repeat visits, owner claims, unresolved corrections and records due for review. Report aggregate counts. Review gaps with local editors before expanding the radius.

## 8. Pricing experiments

| Offering | Proposed price | What it covers |
|---|---:|---|
| Basic listing | Free | Public directory entry, corrections and owner claim |
| Owner profile tools | ₹199/month | Additional profile management tools |
| Premium business page | ₹499/month | Expanded catalogue, photos and offers |
| Featured neighbourhood listing | ₹999/month | Clearly labelled sponsored placement |
| Local campaigns | From ₹1,499 | Time-limited promotions with agreed scope |

Test willingness to pay after residents are using the directory. Prices are proposals. Verification remains independent of every plan.

## 9. What the software does for each milestone

The site now has the tools each milestone needs. The numbers still come from fieldwork: nothing below creates listings, and the coverage report counts only published, checked, non-fictional records.

| Milestone | Where | What it does |
|---|---|---|
| M1 · Boundary | Map `?pilot=kodigehalli` | 3 and 5 km circles from Sowmya Sankalp. A local editor still confirms PINs and streets. |
| Map research | Admin → **Pilot** → Review places | Startup loads up to 345 [source-linked candidates](../backend/app/data/README.md) across the core and extended areas, including 110 possible apartment buildings. A separate live OpenStreetMap import can create drafts within 5 km. Preview it and check for overlap first. Neither route verifies a place. |
| M2–M5 | Admin → **Pilot** | Progress against each target, counted live: apartments, businesses, education and healthcare, and home-service workers whose area matches Kodigehalli. Also lists places with no map pin and places not checked for 180 days. |
| M6 · Map discovery | Categories, Admin → **Pilot** | New categories give each of the 18 directory groups a home (apartments, PG stays, salons, mechanics, tuition, cafés, bakeries, vegetables and flowers, places of worship, malls, labs, insurance, gyms, pet care, transport stops, parks…). The report shows each group's core and extended counts and marks the missing ones. |
| M7 · Owner onboarding | Listing page → "Is this your business?" · Admin → **Pilot** | Owners claim a listing with name, role and phone (sealed, editors only). An editor calls them, then approves: that makes the private owner link, shown once. Other open claims for the same listing close. Payment never buys a ✓. |
| M8 · Apartment communities | `/society` and `/society/space` | An approved association opens a members-only space, approves residents itself and sends each a private link. Members post discussion, events and buy-and-sell; the association also posts announcements and maintenance contacts. Posts never appear in notices, search, the feed, the sitemap or directory answers. No flat numbers are asked for. |
| M9 · Local assistant | Pilot map → "Ask the directory" | Questions in English, Kannada, Telugu or Hindi become filters (kind of place, open now, within N km, delivers here, walking distance, BHK rentals). Answers come only from checked listings; places with unknown hours are shown apart, never as open. It shows the filters it used, offers a wider search, and labels any external map search. No language model: the six example questions are tested in all four languages (`backend/tests/test_pilot.py`). |
| Research leads | Admin → **Pilot** → Review places | Upload the review sheet (CSV, same columns as KRP-001…). Each lead shows its sheet category mapped to a directory category, distance from Sowmya Sankalp once a pin is recorded (core, extended or outside), possible duplicates, and what is still missing. The reviewer records the entrance pin from their own visit (not copied from a map service), the confirmed address, PIN, their name and the check date, then marks it confirmed. **Add as draft** makes a draft listing; it refuses leads outside 5 km or matching an existing listing within 150 m. Re-upload a filled sheet at any time; **Download sheet** gives it back with everything recorded. Leads are never public. |
| Street survey | Admin → **Pilot** → Street survey | Streets and blocks with zone, status (to do, in progress, done), reviewer and date. One button adds the five starting streets from section 1. The coverage report shows streets surveyed. |
| Apartment pages | Any listing in Apartments | Amenities an editor ticked, checked places within 2 km by group (groceries, vegetables, schools, healthcare, transport, food) with straight-line distance, approved rentals and sales that name the apartment, and a link to its residents' space if the association runs one. No flat numbers, phone numbers or members' posts. |
| M10 · Android pilot | `android/`, `docs/ANDROID_APP.md` | Needs the owner's signing key and Play Console account. Checklist: signed release build, location permission prompt only on "Near me", privacy disclosure for location and phone numbers, test on at least three phones (small screen, Kannada keyboard, slow network), internal-testing track before production. |

## 10. First fieldwork checklist

- [x] Select Sowmya Sankalp as the reference point and initial 3 km boundary.
- [ ] Confirm local street coverage and postal details in the field.
- [ ] Assign streets and categories to local reviewers (Admin → Pilot → Street survey).
- [x] Shortlist named map leads, add five proposed street surveys and test preview and import of KRP-001 through KRP-051 locally.
- [x] Imported KRP-001 through KRP-051 privately on 13 December 2026. The queue rose from 332 to 383 pending reviews, with zero rows overwritten or skipped. Check overlaps before promoting any record.
- [ ] Visit each entrance. Record independent coordinates, address, PIN, reviewer and date. Confirm the category and reject duplicates. Add eligible leads as drafts and review publication separately.
- [ ] Check duplicates, map accuracy, publication permission and source dates.
- [x] Build the owner claim, correction and empty-search flows (tested locally with sample data, then removed).
- [ ] Test a listing, owner claim, correction and empty search end to end with a real owner.
- [ ] Review the first coverage report and choose the next streets to survey.

### Planning an entrance survey

In **Pilot → Review places**, choose a category and a distance from Sowmya Sankalp. The 1 km shortlist is part of the 3 km core. Distance filters order candidates nearest first. Recorded entrances take priority over approximate map distances (~). Use **Unknown** for leads with neither, and **All** for the complete list including outliers. Search ignores spacing, periods and hyphens.

**Download this page** exports up to 20 visible rows in order. **Download sheet** still exports the entire review sheet. Record each entrance separately, confirm phase names on site and preview the completed sheet before importing. Distance estimates never fill entrance coordinates or confirm a lead.

## Resident dashboard · M11–M20

Open [My apartment](https://mana-ooru.com/bengaluru/neighbourhood) from the Kodigehalli guide. The account-free dashboard keeps choices in the browser. A saved building grants no resident privileges.

| Milestone | Behaviour and limits |
|---|---|
| M11 | Start at the Sowmya Sankalp reference point or select a verified apartment from the nearest 100 in the 5 km pilot. Nearby lists show up to 20 matches at 1, 3 or 5 km. The wider pilot map still uses the shared centre. |
| M12 | Save verified listings and revisit up to six submitted pilot searches. Remove saved links and clear search history on the device. Bookmarks can become stale when an editor withdraws a listing. |
| M13 | Use Community to enter the existing association-approved board. Filter visible posts by maintenance, announcements and events. |
| M14 | Select plumbing, electrical or mechanic services by area. Availability requires approved providers. Booking requests need acceptance. My bookings opens this device’s recent requests. |
| M15 | Offers shows active Bengaluru promotions. Owners can include a separate line such as `Coupon: SAVE10` in details. An editor reviews the offer. Residents can save and show the merchant’s code, which the merchant honours at checkout. No payment processing or single-use redemption tracking. |
| M16 | Within the private community board, choose Buy and sell and label an item Buy, Sell, Rent or Exchange. Association approval remains required. Public real estate listings stay separate. |
| M17 | Shortlist verified schools, colleges and tuition providers. The device remembers an admissions checklist per category. Check availability with the institution. |
| M18 | Filter posted city and local notices by roads, power or water. Topic filters are separate from notification subscriptions. No live utility feed is implied. |
| M19 | Ask uses the selected apartment point and the four-language directory vocabulary. A local character-bigram nearest-neighbour matcher attempts misspellings only when exact intent parsing fails. The response flags suggestions and uses reviewed listings. No generative model. |
| M20 | The Bengaluru offline warm-up includes the dashboard. Local choices remain accessible after caching. Live bookings, offers, notices and private content require network access. Android 1.2 adds the apartment launcher shortcut where the launcher permits four. Device tests, owner signing and Play Console release remain separate. |

## M21 · Apartment onboarding and nearby shops

On [My apartment](https://mana-ooru.com/bengaluru/neighbourhood) choose **Suggest an apartment** and supply the public name and street only. Keep personal details and building access instructions out of this form. A suggestion enters private field review. It does not activate a listing, open a residents’ space or grant access. Residents can separately request association approval through **Request to join your association**.

Editors can use **Pilot → Review places → Resident requests** to find new RES- entries. Check existing projects, phases and streets, then verify the entrance, address and PIN in person before confirming. Repeated submissions of the same normalized name and street do not create more tickets. Existing records are never marked verified by this form.

The **Groceries** and **All shops** views supplement checked listings with a separate, attributed [OpenStreetMap data sample](../frontend/src/components/kodigehalli-shops.json). This data file is adapted from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The 13 December 2026 snapshot covers part of the surrounding area. It is not a complete census. The 5 km limit applies to the sample around Sowmya Sankalp. Smaller search rings use the selected apartment and straight-line distance. Directions target map features, which may differ from actual entrances. Do not use map-only records for open-now, verification badges, membership, coverage targets or assistant results.

Refresh by passing a public Overpass snapshot with names, shop tags and coordinates or centres to `python scripts/kodigehalli_shops.py snapshot.json`. Review changed names, update attribution dates and run the resident browser tests before release. The generator never reads the editor queue.

### Everyday shopping coverage

The [local retail references](../frontend/src/components/localRetail.ts) supplement the OpenStreetMap sample and Q-Mart tip. On 13 December 2026 the survey identified 21 grocery, general store, supermarket or dairy references, 16 bakeries or cake suppliers and 5 produce stores. Some are home or wholesale businesses. A map result is not evidence of a walk-in store. Check before travelling.

- [Groceries](https://mana-ooru.com/bengaluru/map?pilot=kodigehalli&view=list&category=kirana), [bakeries](https://mana-ooru.com/bengaluru/map?pilot=kodigehalli&view=list&category=bakeries) and [produce](https://mana-ooru.com/bengaluru/map?pilot=kodigehalli&view=list&category=fruit-veg-flowers) have separate filtered lists. Residents can also choose Kodigehalli on the shops page.
- Public references use a map listing ID and a broad distance band from Sowmya Sankalp. If another verified building is selected, the dashboard shows only bands that fit within its search circle. This conservative rule can omit shops. The results do not claim exact walking distances, hours or availability.
- Before refreshing, compare searches from the apartment and adjacent streets. Check both spellings of Kavery Bakery, keep distinct branches separate and investigate the two Giridhari map entries before counting a second shop. Review public business pages where available, such as [KPN Fresh](https://stores.kpnfresh.com/kpn-fresh-ayappa-nagar-bengaluru-ayappa-nagar-bengaluru-42794/home) and [Aspire Mini Mart](https://www.localsaathi.in/business/aspire-mini-mart-in-kadugodi-in-bengaluru).
- Keep private field records separate. After an entrance check, reconcile the reference with its approved listing. Never infer a home baker's door, availability or private contact details. Test area switching, duplicate suppression, language, radius and open-now filters after a refresh.

- Use **Walking directions from** for routes from Sowmya Sankalp, Midtown Raaga, Chaitra Greenwoods, Oceanus Classic, Sri Balaji White Woods, Candeur Sunshine or Green Avenue Layout. Opening a route sends the selected landmark and destination to Google Maps. Changing this temporary route origin leaves the search radius, distance labels and saved home unchanged.
- Compare separate searches for each of these landmarks as well as Kodigehalli Main Road, Kurudusonnehalli Main Road, Kaveri Layout, Shakti Layout and Sonnenahalli Colony. Check for multiple branches, spelling variants, home bakers and delivery-only businesses. Retain separate map IDs for distinct branches.

Continue with the [compact delivery plan and handoff](KODIGEHALLI_NEXT.md).
