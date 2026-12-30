# Mana Ooru changelog

This log tracks website changes on the main branch in merge order. Use the comparison links for exact file changes. Android releases keep their own version names and codes.

## Unreleased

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
