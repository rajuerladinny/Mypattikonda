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
