# Bengaluru rollout

See the [Kodigehalli pilot brief](KODIGEHALLI_PILOT.md) for the Whitefield rollout near KR Puram, including coverage, onboarding and milestones.

Keep Bengaluru in draft while preparing local data. Deploy the frontend and API together. Run the usual migrations and bootstrap. Check that existing edited area coordinates are intact. Neighbourhood coordinates are approximate navigation anchors, including the Kaikondrahalli stretch of Sarjapur Road.

| Phase | What to verify |
|---|---|
| 1. City readiness | Review the admin checklist with a Bengaluru editor. Confirm contacts, directory facts, market coverage and channel ownership. The checks are advisory. |
| 2. Neighbourhoods | Select each of 19 areas, reload and switch to Pattikonda. Confirm each city remembers its own selection. |
| 3. Transport | Check BMTC, BMRCL and traffic links. Supply sourced routes and review Metro data before enabling it. No live position feed is connected. |
| 4. Utilities | Check local notices against BESCOM and BWSSB. Test publication and expiry. Zero notices means nothing has been posted. |
| 5. Businesses | Verify ten real shop records. Confirm demo and paid-only entries cannot pass the verification filter. Review service providers separately. |
| 6. Housing and jobs | Check PG, room and job filters with moderated listings. Confirm area labels with publishers. |
| 7. Local guide | Try English, Kannada, Hindi and Telugu keywords. Ranking runs locally and returns service links. There is no conversational model. |
| 8. Business plans | Review local prices. Compare monthly plans over 1 and 12 months. The calculator only estimates. Existing booking and payment review remain manual. |
| 9. Discoverability | Run the Bengaluru Playwright suite against the seeded API. Check phone layouts, draft indexing, performance on slow mobile data and canonical URLs before promotion. |
| 10. Release | Follow the Android README. Confirm final package name and Play account, signing, domain association, device tests and declarations. Publish only after local review. |

### Kodigehalli only

To launch with just the Kodigehalli pilot, an admin opens Bengaluru's **Towns** tab and clicks **Show only Kodigehalli**. Every other published neighbourhood becomes a draft. It leaves the area picker, its own page and the sitemap, but nothing is deleted. **Bring back hidden areas** publishes exactly the areas that button hid; an area an editor unpublished by hand stays unpublished. City-wide pages (helplines, buses, Metro, notices, directory) are not tied to an area and stay public once Bengaluru is published.

For rollback, return Bengaluru to draft and restore the previous frontend and API together. Preserve editor data. An installed launcher loads the deployed website, so testing the web build locally does not change the Android app on a phone.

## Metro fares and notices

The Bengaluru fare calculator at `/bengaluru/buses?mode=metro` is separate from the editor-controlled journey planner. It shows a standard one-way estimate per passenger. Group and return totals multiply that amount. Confirm prices and discounts with [BMRCL](https://english.bmrc.co.in/). The table covers 88 distinct stations, combining interchange platforms. The four line labels identify stations, not operating hours or live routes.

The adapted database in `frontend/src/components/metroFares.json` is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) with attribution to India Metro (Reclaim City) and © OpenStreetMap contributors. The calculator includes a JSON download. To update it, review the [Bengaluru metro.zip](https://github.com/reclaimchennai/India_GTFS/tree/main/karnataka/bengaluru), run `python scripts/metro_fares.py path/to/metro.zip`, compare the generated changes with BMRCL, and rerun the Bengaluru tests. The calculator suppresses totals outside the feed dates. Review earlier when fares change.

The server caches the [India Metro service alerts](https://metro.reclaim.city/rt/bengaluru/service_alerts.pb) for five minutes. It accepts only active periods with original OfficialBMRCL status links. A snapshot over an hour old is unavailable. An empty list makes no claim that trains are running normally.

### Interchanges on the fare screen

Each valid estimate includes the outward journey, line terminals, stops and changes. Swap stations to see the reverse direction. This static guide does not predict departures or respond to disruptions. Service notices are displayed separately.

The importer extracts a full ordered trip per line and checks that every shared station supports both transfer directions. Compare any changed sequence with the [BMRCL network map](https://english.bmrc.co.in/schematic-route-map/) before accepting a new digest. The reviewed interchanges are Majestic, Rashtreeya Vidyalaya Road and Jayadeva Hospital. Run the metroJourney Playwright test for every ordered pair and the Bengaluru browser suite for both languages.

### My routes

Use **Save route** to pin up to ten directional station pairs in this browser. Selecting a shortcut updates the shareable trip and recalculates the fare with the current passenger and return settings. Saved lists are excluded from shared links.

History is off by default. When enabled under **My routes**, it keeps the last five distinct valid selections after a short pause. Opening a shared URL does not add a history item. Clear history or switch it off to erase recent pairs. Remove favourites individually with ×. Clearing site data removes both lists. These lists stay in local storage and are visible to anyone using the same browser profile.

### Neighbourhood directory

On the Bengaluru homepage choose an area, then Services or Shops. Quick links pass the skill or category and selected filters to the directory. The area comes from this browser's saved city choice. A recipient opening the link uses their own area. Expanding the search to all areas clears the saved neighbourhood and preserves the other filters.

Worker results and skill counts use published profiles only. The ID filter requires the editor's ID check. Enter a published area's English name, Kannada name or slug when joining. To list multiple areas, separate labels with commas, slashes or semicolons. Free-text addresses and partial names do not count as exact coverage. Review existing profiles with providers before changing coverage. Shop matches include deliveries to the area. Shop verification and listed opening hours use the existing directory filters.

When a search has no matches, Bengaluru offers a separate Google Maps link with a category and area. No Maps request is made by this component until the link is opened. External results do not inherit directory filters or verification.
