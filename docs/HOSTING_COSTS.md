# Mana Ooru hosting costs · M51–M57

Keep prices and listings current while reducing the amount downloaded per visit. The next product milestone is [M48](PRODUCT_ROADMAP.md) after these rollout checks.

## Measure before changing the hosting plan

1. Before deploying, record seven full days of service outbound bandwidth, requests, p95 response time, errors and the workspace's actual billed usage in the private operations record. Keep invoices and traffic figures out of the public repository.
2. Deploy migration 0126 before the new server. Check Admin → Stats → Health and cost over time after a scheduled save. The first projection requires a previous India day with readings. Older rows stay unknown.
3. Compare the same weekdays after rollout. Use Render outbound GB per 1,000 requests for the before/after comparison. Check totals as well. Growth can increase the total even if each visit costs less. Compare the same service, time zone and traffic mix. Check slow responses, 429s, errors, searches leading to actions and market freshness alongside the cost.
4. After a full week of measurements, use the largest groups to choose the next change. Compare two measured weeks by group once both are available. Revisit M48 after verifying the efficiency work.

## What the panel measures

The app counts HTTP response body bytes after app compression, including streamed chunks. HEAD and 304 responses count as requests with zero bytes. The health probe is excluded. Groups are fixed, including market, bus and directory pages, other HTML, images, assets and public API families. The transfer counters never save raw URLs, query strings, IP addresses or user IDs. They share the existing daily health write. An interrupted process can lose its latest unsaved counts.

The projection uses the selected range. It excludes today and missing readings. It multiplies average daily bytes by the number of days in the displayed month and divides by one billion. A partial deployment day can skew this. Adjust the example amounts in the panel for the current view.

**Estimated monthly rupees** = fixed charges + max(0, projected GB − included GB available to this app) × price per extra GB.

Warnings appear in Admin at 90% and 100% of the entered budget. They do not send messages, enforce a spending cap or interrupt service. Check [Render outbound bandwidth](https://render.com/docs/outbound-bandwidth) and the workspace invoice for the actual charges. Other services can consume the shared allowance. Headers, edge delivery, server-initiated transfers, build usage, currency conversion and taxes can all cause differences.

## Release checks

- On a phone, inspect the first hero image and a small card. Keep the first image eager and check that small cards choose an appropriate existing WebP size. Scroll the hero fully off screen or hide the tab for two slide intervals. No new slide photo should begin loading until it returns. Check manual navigation and reduced motion.
- Visit a city page without a market widget. The footer should make no seven-day tomato request. Check that the town footer still shows dated prices. Navigate back within five minutes and check for duplicate ticker reads.
- Request the same public market report and directory query twice with the returned ETag. The repeat should return 304 with no body. Verify that edits and different responses return 200, and check two different towns and offline fallback. The existing server reuse window stays at 15 seconds. Requests with credentials in Authorization bypass sharing.
- Verify the configured client address behind the trusted proxy. Each process allows 120 uncached reads per minute per client in each of the directory and market groups with rate limiting enabled. Cached answers bypass these limits. Check Retry-After and watch for shared mobile networks hitting the limit before tightening it. This control does not cover distributed scraping.
- Check both budget warnings with example rates, empty history and a missing day. Compare the entered monthly bill separately.

## M53 decision · defer a CDN switch

Existing fingerprinted build assets have long browser caching. Reconsider Cloudflare Free only if repeated public file downloads account for meaningful **paid** outbound traffic after these changes. The upper bound on monthly savings is the smaller of billable overage GB and eligible repeat GB, multiplied by the overage rate. Cache misses reduce that bound.

A future trial requires separate owner approval for DNS and proxy changes. Review [default caching](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/) and [cache rules](https://developers.cloudflare.com/cache/how-to/cache-rules/). Start with a staging host. Allow only fingerprinted public build assets. Explicitly bypass everything else, including HTML, API responses, admin and owner pages, service workers, manifests and uploads. Verify TLS, correct client addresses, cache hits on repeats and fresh files after a release. Test two towns and signed-in pages. Restore the recorded DNS and proxy settings and purge trial entries if checks fail. No provider change is required for M48.

## Rollback

Revert the application first. The extra nullable array on health_days is compatible with the previous server. Leave it in place to retain the measurements. Only downgrade to 0125 after all new processes stop and loss of the new counters is acceptable.
