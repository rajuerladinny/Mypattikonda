# Market price backlog

Follow-up to [M20](PRODUCT_ROADMAP.md) and the [December market release](../CHANGELOG.md). These are proposals. The sequence prioritises accurate answers before new distribution features.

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
