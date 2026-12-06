# SEO plan: getting Pattikonda found on Google

**Honest expectation:** nobody can guarantee position 1. For the bare word "Pattikonda", Wikipedia,
government sites and news sites will usually rank above a new site for months. Where this site *can*
realistically reach the top is the specific, everyday searches that no one else answers well, in
English **and Telugu**. Those are listed below. Google takes weeks to months to trust a new domain,
so start the off-site steps (section 3) on launch day.

## 1. Searches to win

| Search (English) | Search (Telugu) | Page | Why we can win |
| --- | --- | --- | --- |
| pattikonda tomato price today | పత్తికొండ టమాటా ధర | `/market-prices` | Updated daily; the price itself is in the Google snippet |
| tomato price kurnool / pattikonda market | టమాటా ధర ఈరోజు | `/market-prices` | Same |
| temples near pattikonda, places to visit near pattikonda | పత్తికొండ దగ్గర దేవాలయాలు | `/visit`, `/temples` | Timings, distances, trips in one place |
| mantralayam / yaganti / mahanandi darshan timings | మంత్రాలయం దర్శన సమయాలు | `/visit/...` | Sourced timings, structured data |
| pattikonda doctors, OPD timings | పత్తికొండ డాక్టర్లు | `/doctors` | No one else lists these |
| pattikonda bus timings / pattikonda to hyderabad bus | పత్తికొండ బస్సులు | `/buses/...` | Once routes are confirmed |
| pattikonda weather, rain | పత్తికొండ వాతావరణం | `/weather` | Fresh daily |
| pattikonda power cut today | పత్తికొండ కరెంట్ కోత | `/notices` | Only if editors post notices promptly |
| jonnagiri diamonds, jonnagiri gold mine, rajula mandagiri edict | జొన్నగిరి వజ్రాలు | `/stories` | Sourced long-form content |
| pattikonda history | పత్తికొండ చరిత్ర | `/about` | Sourced timeline |

## 2. Done in the code (24–25 Nov 2026)

- **Real content in the HTML.** The server sends each page's heading, text and links before
  JavaScript runs (prices, places, history, stories, guides), so Google and Bing index the content
  immediately. It's the same content visitors see.
- **Telugu pages Google can find.** Every page also exists as `?lang=te`, with a Telugu title,
  description, content and `<html lang="te">`. `hreflang` links (en-IN, te-IN, x-default) connect
  the pair, and the sitemap lists both.
- **Titles written for searches,** for example "Tomato price today at Pattikonda market (₹ per kg)"
  and "పత్తికొండ దేవాలయాలు: దర్శన సమయాలు, పండుగలు". The latest tomato price appears in the
  description, so it can show in Google's results.
- **Structured data:** website and search box, the town (City with location), breadcrumbs on every
  page, places (HinduTemple, Store, School…) with hours, phone and location, and guides (Article).
- **No soft 404s:** unknown addresses return a real 404. Search results, forms and the fictional
  demo shop are marked `noindex`. robots.txt blocks admin, search and form pages, and the private parts of the API (admin, owner, push, ad clicks). The rest of the API stays open so Google can load each page's content when it renders it, as a visitor's phone does; every JSON reply carries `X-Robots-Tag: noindex`, so the data itself never appears in search results.
- **Speed:** the editor tools and the map now load only when needed; the main JavaScript file is
  43% smaller (694 KB to 394 KB, 121 KB compressed). Photos are resized and lazy-loaded.
- Already in place: canonical URLs, share previews (WhatsApp, Facebook), sitemap, mobile-first
  layout, HTTPS-ready, works offline.

## 3. Off-site: what you need to do (this decides the ranking)

### Launch day
- [ ] **Own domain** (e.g. `pattikonda.in`) and set `SITE_URL` to it. Don't launch on a `*.onrender.com` address.
- [ ] **Google Search Console:** verify the domain, submit `https://<domain>/sitemap.xml`, then use
  "URL inspection → Request indexing" for Home, `/market-prices`, `/visit`, `/temples`, `/stories`.
- [ ] **Bing Webmaster Tools:** import from Search Console (also covers Yahoo and DuckDuckGo).
- [ ] Check **PageSpeed Insights** (pagespeed.web.dev) for Home and `/market-prices` on mobile.

### First month: links and mentions (the biggest factor for a new site)
- [ ] Share pages in local **WhatsApp groups**: the daily tomato price, temple timings and stories.
  Shares bring visits, and visits bring links.
- [ ] Ask **schools, colleges, temples, the market committee and local businesses** listed on the
  site to link to their page from their own site or Facebook page.
- [ ] Pitch the **Jonnagiri / Rajula Mandagiri stories** to Telugu news sites and local YouTube
  channels. A single news link helps more than anything else.
- [ ] **Facebook page and Instagram** for "Pattikonda" linking to the site; post the daily price.
- [ ] **Wikipedia:** don't add links to your own site yourself (it's against Wikipedia's rules and
  gets removed). If a neutral editor adds it as a source later, that's fine.

### Every day / week (freshness)
- [ ] **Enter the tomato price every day before 10 am.** This is the page most likely to rank and
  bring people back.
- [ ] Post **notices** (power cuts, water) as soon as they're announced.
- [ ] Add **events and festivals** a week ahead.
- [ ] Add real **shop, doctor and bus** listings. Every listing is a new page Google can rank.
- [ ] Add **Telugu text** wherever it's missing (place descriptions, guides). Telugu searches have far less competition.

### Measure (monthly)
- Search Console → Performance: which searches show the site, position, clicks. Improve the titles
  of pages that appear on page 2 (positions 11–20).
- Watch for "Page with redirect", "Not found" and "Duplicate" warnings under Indexing → Pages.

## 4. Later (code)
- Prices from nearby markets (Adoni, Kurnool) and price alerts.
- FAQ sections (for example "When does Mantralayam open?") with FAQ structured data.
- Event structured data for festivals and jataras, so they can appear in Google's event listings.
- A Google Business Profile only if the site becomes a registered organisation with a contact
  address; Google doesn't allow profiles for websites alone.
