# Mana Ooru changelog

This log tracks website changes on the main branch in merge order. Use the comparison links for exact file changes. Android releases keep their own version names and codes.

## Unreleased

- [#471](https://github.com/rajuerladinny/Mypattikonda/pull/471) · Villages near Pattikonda: each has a page with its road distance, hospitals, schools, temples, buses and shops, and the home page lists the near ones.
- [#470](https://github.com/rajuerladinny/Mypattikonda/pull/470) · The sample shop page and its link preview are in Telugu for Telugu readers.
- [#469](https://github.com/rajuerladinny/Mypattikonda/pull/469) · Admin: one Inbox for every town, and an alert on the phone when someone writes.
- [#468](https://github.com/rajuerladinny/Mypattikonda/pull/468) · “See how a shop page looks” opens the sample shop from every town.
- [#467](https://github.com/rajuerladinny/Mypattikonda/pull/467) · Reduce repeat downloads for photos, market prices and listings. Admin → Stats now estimates monthly cost and flags budget pressure.
- [#466](https://github.com/rajuerladinny/Mypattikonda/pull/466) · Compare the same vegetable basket across two markets. See the difference for one date or which prices are missing.
- [#465](https://github.com/rajuerladinny/Mypattikonda/pull/465) · Compare what one load would bring after expenses at two markets or with a buyer who collects it at the farm.
- [#464](https://github.com/rajuerladinny/Mypattikonda/pull/464) · Kannada and Telugu area pages write the area beside each place in that language.
- [#463](https://github.com/rajuerladinny/Mypattikonda/pull/463) · The site tells Bing about new and changed pages by itself; Admin → Stats shows how many.
- [#462](https://github.com/rajuerladinny/Mypattikonda/pull/462) · Telugu pages write Bengaluru's district in Telugu letters too.
- [#460](https://github.com/rajuerladinny/Mypattikonda/pull/460) · Telugu pages write Bengaluru in Telugu letters when you are near it and in “Change town”.
- [#459](https://github.com/rajuerladinny/Mypattikonda/pull/459) · Anantapur’s logo is its clock tower.
- [#458](https://github.com/rajuerladinny/Mypattikonda/pull/458) · 90 companies and offices no longer appear among hospitals, restaurants, schools, salons and gyms. The monthly update lists new places that look wrong.
- [#457](https://github.com/rajuerladinny/Mypattikonda/pull/457) · The town you are in still opens by itself, with a way back to the town you saved. An uncertain reading no longer chooses between two towns.
- Switching markets or crops hides the previous quote, sharing controls and calculator until the matching report loads.

- NTR Bharosa pensions link directly to the Andhra Pradesh department’s eligibility rules in the app and Play descriptions.

- Scheme pages explain who runs Mana Ooru and show the source beside the scheme name. Pension and scholarship links open the relevant government pages. The standard national scholarship guide also opens outside Andhra Pradesh. Government market reports link to the Agmarknet dataset. The three Android listing drafts include the same sources.

- Market pages open on the newest reported crop and show its market, date, unit and price basis. Search and sharing titles follow the selection. A missing report no longer promises today's price.
- Readers can save crop and market pairs on their device, download a dated PDF, adjust a vegetable basket, estimate proceeds after costs and opt in to one alert when a price arrives. Longer charts and like-grade comparisons appear when reports support them.
- Editors can see district import results. The feed checks additional Karnataka records for missing Bengaluru rates, reads multiple pages and accepts provider revisions while preserving manual corrections.
- Price page titles keep the words "price" and "market" on every day. The page has fewer share buttons and plainer words. The home page strip and cards show the nearest market that sends prices, with its name.

Add a short entry here for each user-visible change, with a pull request link. At release, move the entries under the date and include a comparison with the previous release.

## 30 December 2026 · Market prices for every town

[PR #447](https://github.com/rajuerladinny/Mypattikonda/pull/447) · [Compare with #446](https://github.com/rajuerladinny/Mypattikonda/compare/b14b45daeae08fc06b3738d97047274c2b02af59...1c1ee59d7328f931d8a42ef50ab34a8d402e929f)

| Before | What changed |
| --- | --- |
| A town without its own prices could open on an empty page. | Where available, a nearby reporting market appears with its name and road distance. The market picker lets visitors change markets. |
| A visitor had to check markets individually. | The comparison lists recent quotes for the selected crop and shows each quote’s date. |
| Farmers had to calculate the value of a load separately. | The page calculates gross value from bags or crates and weight, before costs. |
| City residents had to add vegetable prices themselves. | An eligible city market shows the cost of one kilogram each of up to five vegetables. |
| The importer covered a smaller set of markets and crops. | It recognises 44 markets and six additional vegetables. Availability depends on the reports received. |

The new market page API provides the opening crop, up to 30 days of observations and a comparison with the preceding market day when available. There is no database migration.

## 30 December 2026 · Earlier updates

- [#446](https://github.com/rajuerladinny/Mypattikonda/pull/446) Market pages can open on another available crop when tomato has no recent price. Government rates show their source. Commodity matching distinguishes lookalike names.
- [#445](https://github.com/rajuerladinny/Mypattikonda/pull/445) A failed district request no longer discards other districts’ results. Government feed errors omit the request URL.
- [#444](https://github.com/rajuerladinny/Mypattikonda/pull/444) Updated Kannada labels, evening weather summaries, wording and route distances.
- [#442](https://github.com/rajuerladinny/Mypattikonda/pull/442) Added draft-city notices, rental alerts by area, the Guntakal distance filter, city verification counts, listing review candidates, sitemap checks and recovery for nine old links.
- [#443](https://github.com/rajuerladinny/Mypattikonda/pull/443) Area category pages show the nearest place with directions and sharing, plus distance choices for the wider list.

For older work and verification notes, see [project progress](docs/PROGRESS.md).
