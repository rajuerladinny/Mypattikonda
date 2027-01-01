# Market price backlog

Follow-up to [M20](PRODUCT_ROADMAP.md) and the [December market release](../CHANGELOG.md). The December implementation is on main. Continue checking coverage and usage separately. See M45–M47 in the [delivery plan](PRODUCT_ROADMAP.md) for comparisons after costs, farm pickup and household baskets.

## Delivery notes · 30 December 2026

- **P0** The editor's Market import coverage panel records the last request, last successful response, status, rejection counts and up to 100 safe market labels per area. A district is accepted only after pagination completes, with a limit of 20 pages of 500 records. If the city has no recent match, the Karnataka query only accepts recognized Bengaluru yard names. An unfamiliar yard needs review before mapping.
- **P1** A saved pair is a dated snapshot on this device. Opening it requests the latest rate. First-price and threshold alerts require explicit opt-in. The A4 PDF uses the browser's fonts and a linked footer. It includes sourced rows from one market and date within three days. Text sharing is available separately. The custom basket accepts zero to omit an item. Net estimates subtract transport, loading and a percentage commission from gross.
- **P2** Newly imported lots retain variety and grade. Comparisons require matching labels, market type and report date. The 90-day switch appears when a selected crop has both current and older observations. Missing dates interrupt the line. Admin Stats counts events per town, including PDF starts. Existing image-share success counts are separate from link taps. Repeated visits can contribute multiple events.
- **After release** Apply migration 0124 before serving the new code. Check the first scheduled import in Admin, verify a sourced amount and date, and compare page titles with the report. Check the downloaded sheets on Android. Review search impressions, clicks and returning use after two complete weeks. No historical lots are invented. Roll back to the previous application first. Keep the additive columns and table unless their contents have been backed up and a downgrade is necessary.

## P0 · Trust and coverage

| Work | Acceptance check |
| --- | --- |
| Diagnose Bengaluru coverage | Track the last request, successful response, rows received, rows rejected by reason, distinct market aliases, last report date and saved rows per district. Distinguish no report from failed fetch. Never log full request URLs or credentials. |
| Handle complete responses and corrections | In [the importer](../backend/app/mandi.py), test a district with over 500 rows, empty or repeated pages, a partial failure and a revised same-day rate. Fetch remaining pages when supported. Review revisions without overwriting editor corrections or repeating alerts. |
| Align search and sharing titles | Use the same selected market, crop, unit and report date in [search HTML](../backend/app/seo.py) and the [app](../frontend/src/pages/MarketPrices.tsx). Test paddy in Vijayawada, a fallback in Gooty, a basket in Hyderabad and an empty Bengaluru page. Keep existing URLs. |
| Explain what the number means | Distinguish reported modal prices, averages across varieties and computed midpoints. Identify wholesale and farmers’ markets. Show the report date separately from the sync time. Do not call a stale quote current. |
| Preserve the intended alert | Carry the selected crop and actual market to [alerts](../frontend/src/pages/Alerts.tsx). Confirm them before opt-in. Test a nearby market, threshold, unsubscribe and duplicate suppression. |

## P1 · Repeat use

1. **My markets.** Save favourite crops and markets on the device. Show a dated list in the current language. Offer an opt-in notification when an unavailable rate first arrives.
2. **Shareable price sheet.** Extend existing cards with a printable PDF for a single market and date. Include units, source, wholesale or retail basis, a link to the latest page and text sharing. Hide the export when no eligible prices exist.
3. **Net proceeds.** Extend the existing load calculator with optional transport, loading and commission inputs. Show gross, costs and estimated net separately. Maintain the distinction between kg and quintals.
4. **Household basket.** Allow quantities and selected vegetables. Compare the same basket only when each item has a dated observation. Keep local store prices separate from wholesale quotes.

## P2 · Deeper comparisons

- Preserve variety and grade on new imports. Compare like grades across markets and keep distinct market yards separate.
- Add 90-day views after enough observations accumulate. Show gaps and the number of reporting days. Never fill missing dates with zero.
- Measure aggregate page opens, missing quotes, fallback use, successful shares, alert subscriptions and calculator use by town. Keep phone numbers, notification endpoints, user-entered costs and precise location out of analytics.

## Verification

Use synthetic fixtures for API errors, unit conversion, missing modal prices, old dates and mixed market types. Check the first HTML response, rendered page, sharing preview and alerts in English, Telugu and Kannada. Compare two complete weeks after deployment with two preceding weeks. Report impressions and clicks separately and review actual usage alongside search visibility.
