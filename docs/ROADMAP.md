# Mana Ooru roadmap and launch history

## Current priorities · 21 December 2026

Use the [16-milestone delivery plan](PRODUCT_ROADMAP.md) for upcoming work and [progress](PROGRESS.md) for completed changes.
M1 is in progress. The database migration and monitoring work merged in #268–270. Synthetic recovery passed in #272. Next, verify runtime alarms and service recovery.

### A. Bengaluru coverage

City-wide nearby search extends the original Kodigehalli pilot. The curated list remains useful for local corrections.

| Step | What you get | Status |
| --- | --- | --- |
| **B1 · City data and API** | 50,607 places across ~28 km of Bengaluru (Overture Maps) and 1,719 localities with Kannada names; `/api/nearby` (any point, nearest first, real distance) and `/api/localities`. The Kodigehalli list and its resident checks are merged in and win | Done (live, PR #257) |
| **B2 · Choose your area** | A locality picker (type "Hoodi" or "ಹೂಡಿ") plus "My location" anywhere in the city; the lists, cards and distances come from the new API. Kodigehalli keeps its richer hand-checked list | Done (live, PR #258) |
| **B3 · Search pages per locality** | Pages such as "Pharmacies near Hoodi", "Schools in Whitefield", only where a locality has enough real places, plus their own sitemap, and an "All areas" page (A to Z, with search); spellings of one area ("Bellandur"/"Bellanduru") share one page | Done (live, PRs #259, #260) |
| **B4 · OpenStreetMap for the whole city** | Add OSM places (hand-mapped shops, bus stops, apartments) to the city list. The public Overpass server refuses big jobs from our build machine, so the monthly GitHub job fetches it (GitHub's machines can reach it) | Merged (PRs #261, #263); the monthly job is still getting OSM through busy Overpass servers (retries and resume: PR #264) |
| **B5 · Monthly refresh** | Re-run the city import each month (new Overture release), so closed shops leave and new ones arrive. A GitHub Action on the 22nd opens a pull request with a summary; the owner merges it | Done (live, PR #260) |

### B. Telugu cities and expansion
- **Hyderabad** (Telugu + English): the same whole-city list (40,253 places within 20 km, 1,566 localities, 258 with
  Telugu names), choose-your-area home, area pages in Telugu and English, monthly refresh. Merged (#265–266). A draft
  town until the owner publishes it in admin → Towns. Telugu text needs a native speaker's check.
- **Vijayawada and Visakhapatnam** (Telugu + English): the same way as Hyderabad, with 4,097 and 5,342 places from Overture (no OSM
  yet; the monthly job adds it), 28 and 62 area pages. Merged (#267). Follow the [city checklist](CITY_LAUNCH.md) before publishing.
- Other cities and towns the same way (Kerala, Tamil Nadu, Warangal, Tirupati…): state by state.
- Malayalam and Tamil screens. Measure Render PostgreSQL storage, import time and search latency before expanding.

### C. Other open items
- **Add a photo of this place**: residents add a shop's board photo (needs the owner's decision on moderation).
- **Redirect monitoring** merged in #270. Verify the morning run and delivery of alerts.
- **Kannada and Telugu review** of the new search titles and category names by a native speaker.
- **Ayyappa Nagar list**: on hold until the owner asks (the city list already covers the area itself).

---

## Historical launch notes and earlier proposals
Status as of 25 November 2026 (rounds 5–7 merged or in review; see below).

**Built in round 5:** weather and rain forecast (MET Norway), doctors and OPD timings, public event
submissions, farm service categories (seeds/fertilisers, agriculture offices, veterinary), Telugu bus
origin, an editor "Re-check" list, a bilingual editor guide in the admin (Help tab), and GitHub CI.

**Built in round 7:** prices for **Adoni and Kurnool** markets alongside Pattikonda, **price alerts**
on the phone ("tell me when tomato goes above ₹20/kg"), **share today's price on WhatsApp**,
**voice search** in Telugu and English, Event structured data for festivals, plus a new Home design
(photo hero, tagline), shop sliders and SEO work (Telugu pages, server-rendered content, hreflang).

**Built in round 6:** market prices for 12 crops with Agmarknet CSV import (and automatic
data.gov.in fetch with a free key), phone alerts (web push) for notices, tomato price and events,
read aloud in Telugu and English, a then-and-now photo slider, and two-step sign in for editors.

---

## 1. Where we are

The site is feature-complete for a first public launch. It isn't online yet.

| Area | What's built |
| --- | --- |
| **Directory** | Shops, education, cinemas with showtimes, bus routes, offices and services, Temples tab, places to visit. Telugu and landmark search, Open now, map with Near me |
| **Everyday information** | Market prices for 12 crops with 30-day charts (CSV import or automatic), phone alerts, town notices, events calendar, jobs board, emergency and helpline numbers |
| **News and learning** | Cricket, Telugu cinema and trending headlines (links to publishers), plus beginner guides on AI, chatbots, UPI scams and viral messages |
| **History** | Sourced timeline with confidence labels, how the name came, old-photo collection drive, then-and-now slider, read aloud |
| **Places to visit** | 10 temples and forts with sourced timings, 7 suggested trips with Google Maps routes |
| **Shop owners** | ₹499 paid page workflow (application, private preview, editor checks, manual payment), demo shop |
| **Money** | Local sponsored ads with view/click counts; Google AdSense ready but off |
| **Experience** | English/Telugu switch, works offline and installs like an app, WhatsApp share previews, accessible on phones |
| **Running it** | Editor admin with roles, two-step sign in, activity log and undo, statistics without tracking, rate limits, sitemap, structured data |
| **Hosting** | Docker, Render paid and free setups, S3/R2 photo storage, photos in the repository, daily backups |

Quality: 102 backend tests; every page checked by browser scripts in English and Telugu at 320–1366 px.

---

## 2. Before launch (must do)

None of these need new code. They need someone in Pattikonda and a few accounts.

### Accounts and hosting
- [ ] **Render account.** Try `render.free.yaml` first, then launch on `render.yaml` (paid, about $13/month; check current prices).
- [ ] **Domain name** (e.g. `pattikonda.in`), pointed at Render.
- [ ] **Two storage buckets** (Cloudflare R2 recommended): public for photos, private for backups.
- [x] **Google Search Console:** verify the domain and submit `/sitemap.xml`.
- [ ] **Restore test:** restore one backup into a spare database to confirm backups work.

### Content checks (most important)
- [ ] **Telugu review** of all interface text (`frontend/src/i18n.tsx`), the Learn guides, history and temple pages, by a native speaker.
- [ ] **Temple facts and timings:** confirm each of the 10 places to visit locally (phone or notice board) and record the source and date in the admin. Only Mantralayam's timings come from an official source.
- [ ] **Adoni "Avva":** confirm it is Sri Mahayogi Lakshmamma Avva's shrine and add timings.
- [ ] **Urukunda:** add the exact map location (latitude/longitude).
- [ ] **Town temples:** check the 7 draft temples (are they in Pattikonda town?), add hours, deity, pujas and festivals, and publish.
- [ ] **Starter listings:** verify and publish the Tomato Market, Lakshmi Theatre, Government Degree College and the two bus routes; add map locations.
- [ ] **History:** check the "Reported" entries against the 1886 *Manual of the Kurnool District* and the District Gazetteer.
- [ ] **Local emergency numbers:** add the hospital and police station numbers after calling each one.
- [ ] **Remove sample data** if you used `SEED_DEV_SAMPLE` anywhere real.

### Photos
- [ ] Permission-cleared photos for the Home slider (Tomato Market, Lakshmi Theatre, college gate) and for the temples. Add them to `frontend/public/assets/photos/`.
- [ ] Start the old-photo drive (share `/share-photos` on local WhatsApp groups).

### People and process
- [ ] At least **two editors** (one admin), each with **two-step sign in** on. Decide who enters or imports the **daily market prices** and from which source.
- [ ] **Mandi prices:** request a free data.gov.in API key and set `DATA_GOV_API_KEY` (then check that Pattikonda appears in the dataset), or have an editor upload the Agmarknet CSV daily.
- [ ] **Phone alerts:** test on a real Android phone and an iPhone (added to the Home Screen) after deploy. Keep the generated key: changing it ends all sign-ups.
- [ ] **Telugu voice:** check read aloud on a few local phones; some need Telugu added under Text-to-speech settings.
- [ ] Decide the **shop page price** (₹499 is a proposal) and the **ad prices**.
- [ ] **News feeds:** confirm the terms of each feed (the defaults are Google News searches), since the site is commercial.
- [ ] Review the **privacy policy** text against how you'll actually run the site.
- [ ] **MET Norway weather terms:** someone running the site must read and accept https://api.met.no/doc/TermsOfService (free, commercial use allowed with credit).
- [ ] **Doctors:** collect each doctor's OPD timings and clinic phone, with their consent, and publish them.

---

## 3. Known gaps (honest list)

| Gap | Impact | Fix effort |
| --- | --- | --- |
| Editor admin is English-only | Telugu-only editors can't use it comfortably | Medium |
| Shop payments are recorded by hand | Editors must confirm each UPI payment | Phase 3 |
| No password reset by email/SMS | An admin resets passwords for editors | Small–medium |
| Rate limits count per server process | Fine on one server; needs proxy limits if scaled | Small |
| No automated frontend tests (CI runs backend tests, typecheck and build) | UI regressions caught only by manual browser runs | Medium |
| News feeds and S3 were tested with simulated services only | Real feeds and buckets should be checked after deploy | Small (after deploy) |
| Docker image's database-tool step wasn't run here (blocked network) | Backups need `pg_dump` in the image; works on normal hosts | Verify on first deploy |
| Automatic mandi fetch is untested against the live data.gov.in API (blocked here) | CSV import works; the API path needs a check with a real key | Small (after deploy) |
| Phone alerts tested with a simulated push service only | Real delivery needs checking on phones | Small (after deploy) |
| Free Render plan: site sleeps, database expires in 30 days, uploads vanish | Testing only | Use paid plan for launch |

---

## 4. Phase 3: earning from shop pages (next big step)

Needs a payment provider account (Razorpay or Cashfree) and an SMS/WhatsApp sending service.

| Feature | What it does | Effort |
| --- | --- | --- |
| **Online UPI payment** | Owner pays ₹499 on the site; page publishes after editor checks; automatic receipt | M |
| **Owner sign-in by phone code (OTP)** | Owners log in without a password | M |
| **Owner self-service** | Owners update hours, offers and photos; each change goes to an editor | M |
| **Offers and announcements** | "Diwali sale" on the shop page until an end date | S |
| **Renewal reminders** | WhatsApp/SMS 30 and 7 days before the term ends | S |
| **Owner dashboard** | Page views and taps on Call / WhatsApp / Directions | S |
| **QR poster** | Printable poster linking to the shop page | S |
| **Self-serve ad booking** | Advertisers upload a banner and pay online; editor approves | M |

---

## 5. Good-to-have features

Rated by value to residents (★) and effort (S small, M medium, L large).

### For farmers and the market
| Feature | Why | Value | Effort |
| --- | --- | --- | --- |
| ~~Automatic mandi prices~~ | **Built** (CSV import; automatic with a data.gov.in key) | ★★★ | Done |
| ~~More crops and nearby markets~~ | **Built** (12 crops; Pattikonda, Adoni and Kurnool) | ★★★ | Done |
| ~~Weather and rain forecast~~ | **Built** (MET Norway, with rain alerts) | ★★★ | Done |
| ~~Price alerts~~ | **Built** as phone alerts (up to 5 per phone). WhatsApp alerts need a WhatsApp Business account | ★★ | Done |
| ~~Farm services directory~~ | **Built** as categories; listings to be added by editors | ★★ | Done |
| **Government schemes guide** | Plain-language, sourced guides (eligibility, documents, where to apply) | ★★ | M |

### For residents
| Feature | Why | Value | Effort |
| --- | --- | --- | --- |
| ~~Push notifications~~ | **Built** (`/alerts`: notices, tomato price, events) | ★★★ | Done |
| **WhatsApp channel or bot** | Daily tomato price, notices and events where people already are | ★★★ | M |
| ~~Doctors and OPD timings~~ | **Built**, with "In OPD now" | ★★★ | Done |
| **Blood donors and blood banks** | Opt-in donor list (shared only with requesters, never published) | ★★ | M |
| **Buy and sell (classifieds)** | Tractors, livestock, second-hand goods; editor-moderated | ★★ | M |
| **Lost and found** | Documents, animals and phones, moderated | ★ | S |
| **Bus timings confirmed by residents** | Residents confirm departure times; editors publish | ★★ | S |
| ~~Read aloud and voice search~~ | **Built** (voice search works in Chrome on Android, Telugu and English) | ★★ | Done |
| **Exam and results alerts** | SSC and intermediate dates and results links | ★ | S |

### Community and history
| Feature | Why | Value | Effort |
| --- | --- | --- | --- |
| ~~Then-and-now slider~~ | **Built** (needs real photo pairs) | ★★ | Done |
| **Spoken memories** | Short recorded stories from elders, with consent | ★★ | M |
| ~~Public event submissions~~ | **Built** | ★★ | Done |
| **Recommended by residents** | Moderated short reviews of shops | ★ | M (moderation-heavy) |
| **Volunteer and donation drives** | Temple cleaning, blood camps, school help | ★ | S |

### Running and growing the site
| Feature | Why | Value | Effort |
| --- | --- | --- | --- |
| **Telugu admin** | Editors who prefer Telugu | ★★ | M |
| ~~Editor guide~~ | **Built** (admin → Help, English and Telugu) | ★★★ | Done |
| ~~Automated tests in CI~~ | **Built** (backend tests, migrations, typecheck, build) | ★★ | Done |
| ~~"Stale listing" reminders~~ | **Built** (admin → Re-check) | ★★ | Done |
| **More towns** | Reuse the platform for Devanakonda, Tuggali, Aspari, etc. | ★★ | L |
| ~~Two-factor sign-in for editors~~ | **Built** (authenticator app + recovery codes) | ★★ | Done |

---

## 6. Suggested order

1. **Launch** (section 2): deploy, check content, add photos, train editors. *About 1–2 weeks of local work.*
2. ~~Quick wins~~ (done in round 5).
3. ~~Next to build~~ (done in round 6). **Next candidates:** price alerts ("tell me when tomato crosses ₹20"), Telugu admin, government schemes guide, nearby markets' prices.
4. **Phase 3** once 5–10 shops have signed up and the ₹499 price is confirmed.
5. **WhatsApp channel** alongside phone alerts to bring people back daily.
6. Community features, then **more towns**.

---

## 7. Product enhancement plan (next rounds)

**Brief:** make Pattikonda the site residents open every day and trust: useful daily information,
fast on cheap phones and weak signal, fully in Telugu, easy for a small editor team to keep fresh,
and earning enough from shop pages and local ads to pay for itself.

| Priority | Feature | Why it matters | Needs | Effort |
| --- | --- | --- | --- | --- |
| 1 | **Daily price card image** to forward on WhatsApp | Prices travel where people already are; every forward advertises the site | Nothing | S |
| 2 | **Telugu admin** | Editors who read Telugu better can keep content fresh | Nothing | M |
| 3 | **Government schemes guide** (sourced: eligibility, documents, where to apply) | High-value, high-search content; must be checked carefully | Editor research | M |
| 4 | **Lost and found / community notices from residents** (moderated) | Brings residents back; low cost | Editor time | S |
| 5 | **Blood donor list** (opt-in, never public; matched by editors) | Saves lives; must protect privacy | Clear consent process | M |
| 6 | **Buy and sell** (tractors, livestock, second-hand) | Popular; needs moderation | Editor time | M |
| 7 | **Online UPI payment and owner self-service** (Phase 3) | Makes shop pages self-running | Razorpay/Cashfree, SMS provider | L |
| 8 | **WhatsApp channel or bot** | Daily price and notices in WhatsApp itself | WhatsApp Business API | M |
| 9 | **Exam and results alerts** (SSC, Intermediate) | Seasonal spikes in visits | Editor time | S |
| 10 | **More towns** (Devanakonda, Tuggali, Aspari) | Growth once Pattikonda works | Editors per town | L |

### Round 8 status (25 Nov 2026): all 10 built

| # | Feature | Where | Still needs from you |
| --- | --- | --- | --- |
| 1 | Daily price card image | Market prices → "Price card for WhatsApp" | Post it to the WhatsApp channel each morning |
| 2 | Telugu editor screens | Editor follows the site's తెలుగు switch | A native speaker to review the wording |
| 3 | Government schemes guide | `/schemes` (12 schemes, sources in `docs/SCHEMES.md`) | Re-check every 6 months (Editor → Schemes) |
| 4 | Lost and found, residents' notices | `/board` (editor-approved) | Editors to approve posts daily |
| 5 | Blood donor list | `/blood` (encrypted, never public) | Volunteers to call donors; set `DATA_KEY` once |
| 6 | Buy and sell, wanted, to rent | `/board` | Same as 4 |
| 7 | UPI payments and owner self-service | "Pay by UPI" on shop pages; `/owner` private links | Nothing: UPI goes straight to the shop, no payment provider needed. Razorpay is only needed later for charging shops online |
| 8 | WhatsApp channel and bot | Footer button; bot at `/api/whatsapp/webhook` | Create the channel; Meta WhatsApp Business number for the bot (`docs/WHATSAPP.md`) |
| 9 | Exam and results alerts | `/exams`; notice type "Exams & results" pushes to the new alert topic | Editors to post results on the day |
| 10 | More towns | `/towns` (8 nearby places, drafts until checked) | Local editors per town |

Security hardening done in the same round: see `docs/SECURITY.md`.

## 8. Decisions needed from you

1. The hosting plan and domain name.
2. Who the editors are, and who owns the daily tomato price.
3. Shop page and ad prices.
4. Payment provider (Razorpay or Cashfree) and SMS/WhatsApp provider, needed for Phase 3.
5. Whether to keep Google News feeds or switch to specific Telugu publishers' feeds.
6. Which "good to have" features matter most to you; pick 3–5 for the next round.
