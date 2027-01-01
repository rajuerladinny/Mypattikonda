# Reading system health

Open **Admin → Stats → System health** as a site administrator. The panel reloads once a minute while visible. After a failed refresh the last readings remain on screen with their observation time and a warning. Try Refresh after checking the database and service logs.

| Warning | Initial threshold | What to check |
| --- | --- | --- |
| Connections | Client backends reach 85% of PostgreSQL max_connections | Review active and idle connections and pool usage before increasing capacity |
| Errors | At least 20 requests, at least 5 server errors and at least 5% errors | Compare deployment time and service logs |
| Latency | At least 20 requests with p95 at or above three seconds | Check slow queries and external dependencies |
| Jobs | Two consecutive failed cycles for a tracked worker | Inspect the affected worker and confirm its next successful cycle |

The outage workflow checks these warnings on its existing schedule. Check GitHub Actions notification preferences if no failure email arrives. Use the morning backup and storage checks separately. The public status API exposes warning categories. Detailed values require an administrator login.

API timings include response delivery by the application. The in-memory sample holds the latest 2,000 API requests in 15 minutes per process, excluding health probes. It contains no paths or request bodies. It resets at restart. A quiet window may have too few samples to trigger a warning. Database connection counts cover the PostgreSQL cluster. Provider-reserved slots can reduce usable capacity.

Worker timestamps cover news, market prices, retention and TTD fee checks. A successful cycle can have no new content or handled item-level errors. Check the original evidence date before publishing freshness claims. Disabled workers appear only after they run. A successful cycle clears the consecutive failure counter. See the next two sections for what our sources sent and whether the alarm reaches you.

## Information from outside

Each source is judged by the newest thing it gave us (`backend/app/freshness.py`), not by our job.

| Source | Newest means | Too old after |
| --- | --- | --- |
| News | publication time of the newest article | 36 hours |
| Market prices | newest market day from data.gov.in | 5 days (Sundays and festivals have no market) |
| TTD fee pages | last time an official page was really read | 3 days |
| Weather | newest forecast received, any town | 6 hours |
| Map lists | oldest Overture release among the city lists | 75 days |

A quiet source shows in the panel and as a warning in the morning run of the outage workflow. It does not fail the run. Sources that are not switched on say so.

## Testing the alarm email

GitHub → Actions → Outage alarm → Run workflow → tick "Test the alarm". The run fails on purpose and checks nothing. When GitHub's email arrives, press **The email reached me** in the panel. GitHub emails the person who started a manual run; for scheduled runs it emails whoever last changed the schedule, so both must be the owner's account. The next normal run turns green by itself.

## Over time

**Health and cost over time**, below the panel, shows one line of totals per India day (`health_days`). The site adds its counts every 15 minutes and when it stops; a crash loses at most the last 15 minutes. If the database refuses, the counts wait in memory. A gap means nothing was recorded. The nightly backup adds its size. Storage growth needs at least seven days of readings and is a straight-line estimate, not a promise. Hosting bills are typed in by an administrator.

The **Traffic and monthly cost** panel uses the same daily records and range selector. See [how to interpret the estimate](HOSTING_COSTS.md) before comparing it with an invoice.
