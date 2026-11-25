# Launch checklist

A one-page plan to take the Pattikonda site from "built" to "used every day". Tick items as you go.
Detailed guides: hosting in `DEPLOY.md`, security in `docs/SECURITY.md`, search in `docs/SEO.md`,
WhatsApp in `docs/WHATSAPP.md`, editors' daily work in Editor → Help.

## 1. Before anyone sees it (week 1)

**Hosting and safety**
- [ ] Paid hosting for the app and the database (the free plan sleeps and its database expires).
- [ ] Own domain (e.g. `pattikonda.in`), `SITE_URL` set to the `https://` address.
- [ ] `ENVIRONMENT=production`, a long random `SECRET_KEY` and `DATA_KEY` (keep a copy of `DATA_KEY`).
- [ ] Daily database backups to a **private** bucket, and **one test restore** to prove they work.
- [ ] Uptime check: a free monitor (e.g. UptimeRobot) on `https://<domain>/api/health` every 5 minutes,
      alerting your phone or email. It returns an error if the site or the database is down.
- [ ] Error alerts (optional, free tier): create a Sentry project and set `SENTRY_DSN`. Errors from the
      server and from visitors' browsers then reach you by email. Without it, errors are still in the logs.
- [ ] Every admin: two-step sign-in on (Editor → Account).
- [ ] Editor → Users → **Grievance officer**: a real name and email. It appears on the Terms page.

**Content people come for**: an empty section is hidden automatically until it has content, so
fill these first:
- [ ] Today's tomato and other prices (or a data.gov.in key for automatic prices).
- [ ] Bus timetables: Gooty, Anantapur, Kurnool, Adoni (photo of the bus station board).
- [ ] Emergency numbers: hospital, police station, ambulance, fire; each confirmed by calling.
- [ ] 5–10 doctors with OPD timings.
- [ ] 20–30 real shops with photos (with permission) and checked phone numbers.
- [ ] Temple timings for the town temples.
- [ ] A native Telugu speaker reads the main pages and the editor screens.

**People and routine**
- [ ] 2–3 editors with their own accounts (role "editor"; only you as "admin").
- [ ] One named person enters prices by 10 am every day.
- [ ] Everyone opens Editor → **Today** once a day and clears the list.

## 2. Soft launch (weeks 2–3)
- [ ] Share with about 50 people: family, friends, a few shopkeepers, a teacher, an auto driver.
- [ ] Ask three questions: What did you look for? Did you find it? What's missing or confusing?
- [ ] Fix the top 5 problems. Check Editor → Stats → "Searches with no results" for what to add.

## 3. Public launch (week 4)
- [ ] Create the WhatsApp channel; add its link in Editor → WhatsApp.
- [ ] Post the daily price card in the channel and local groups every morning.
- [ ] Share useful pages in groups: bus timetables, schemes, blood donors, exam results.
- [ ] Google Search Console and Bing Webmaster Tools; submit `/sitemap.xml` (see `docs/SEO.md`).
- [ ] Ask schools, temples, the market committee and shops to link to their page.

## 4. Measure (every week, Editor → Today → Last 7 days)
| Number | Good sign after 1 month |
| --- | --- |
| Page views per week | Growing week on week |
| Phones with alerts | 100+ |
| Board posts and messages | A few every week, so people trust it enough to post |
| Searches with no results | Shrinking, as you add what people look for |
| WhatsApp channel followers | 300+ |

## 5. Later (only once the basics are steady)
Nearby towns · Google ads and paid shop pages · WhatsApp bot · "Where is my bus" (after timetables)
· APSRTC data request · Android app in the Play Store.
