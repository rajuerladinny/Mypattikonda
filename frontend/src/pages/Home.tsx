import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type Slide } from "../api";
import { AdSlot } from "../components/AdSlot";
import { Headlines } from "../components/Headlines";
import { NoticeItem } from "../components/NoticeList";
import { EventRow } from "./Events";
import { VisitCard } from "./Visit";
import { PlaceCard } from "../components/PlaceCard";
import { PriceCard } from "../components/PriceCard";
import { WeatherCard } from "../components/Weather";
import { SearchBox } from "../components/SearchBox";
import { HeroSlides } from "../components/HeroSlides";
import { useLang, type Key } from "../i18n";
import { formatShow, useTitle } from "../util";

const QUICK: { to: string; key: Key; icon: string }[] = [
  { to: "/schemes", key: "nav.schemes", icon: "📋" },
  { to: "/board", key: "nav.board", icon: "📌" },
  { to: "/blood", key: "nav.blood", icon: "🩸" },
  { to: "/exams", key: "nav.exams", icon: "📝" },
  { to: "/stories", key: "stories.title", icon: "📜" },
  { to: "/shops", key: "cat.shops", icon: "🛍️" },
  { to: "/temples", key: "nav.temples", icon: "🛕" },
  { to: "/visit", key: "visit.homeTitle", icon: "🧭" },
  { to: "/services", key: "cat.services", icon: "🏢" },
  { to: "/doctors", key: "doc.short", icon: "🩺" },
  { to: "/weather", key: "wx.short", icon: "🌦️" },
  { to: "/market-prices", key: "cat.prices", icon: "🍅" },
  { to: "/buses", key: "cat.buses", icon: "🚌" },
  { to: "/cinemas", key: "cat.movies", icon: "🎬" },
  { to: "/news/cricket", key: "news.cricket", icon: "🏏" },
  { to: "/news/cinema", key: "news.cinema", icon: "🎞️" },
  { to: "/events", key: "cat.events", icon: "🎉" },
  { to: "/jobs", key: "cat.jobs", icon: "💼" },
  { to: "/map", key: "cat.map", icon: "🗺️" },
  { to: "/education", key: "cat.education", icon: "🎓" },
  { to: "/learn", key: "nav.learn", icon: "💡" },
  { to: "/towns", key: "nav.towns", icon: "🏘️" },
];

export function Home() {
  const { t, pick, locale } = useLang();
  useTitle("");
  const slides = useQuery({ queryKey: ["slides"], queryFn: api.slides });
  const shops = useQuery({ queryKey: ["places", { group: "shops", limit: 6 }], queryFn: () => api.places({ group: "shops", limit: 6 }) });
  const shows = useQuery({ queryKey: ["screenings"], queryFn: () => api.screenings() });
  const routes = useQuery({ queryKey: ["bus-routes", ""], queryFn: () => api.busRoutes() });
  const cricket = useQuery({ queryKey: ["news", "cricket", undefined, 4], queryFn: () => api.news("cricket", undefined, 4) });
  const cinema = useQuery({ queryKey: ["news", "cinema", undefined, 4], queryFn: () => api.news("cinema", undefined, 4) });
  const learn = useQuery({ queryKey: ["articles"], queryFn: api.articles });
  const notices = useQuery({ queryKey: ["notices"], queryFn: api.notices, refetchInterval: 5 * 60_000 });
  const events = useQuery({ queryKey: ["events", 14], queryFn: () => api.events(14) });
  const visit = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const hasSlides = (slides.data?.length ?? 0) > 0;
  const hasNews = (cricket.data?.items.length ?? 0) + (cinema.data?.items.length ?? 0) > 0;

  return (
    <>
      <HomeHero slides={hasSlides ? slides.data! : []} />
      {notices.data && notices.data.current.length > 0 && (
        <div className="wrap" style={{ paddingTop: 16 }}>
          <section aria-labelledby="ntc-h">
            <h2 id="ntc-h" className="visually-hidden">{t("ntc.title")}</h2>
            <ul className="notice-list home-alerts">{notices.data.current.slice(0, 2).map((n) => <NoticeItem key={n.id} n={n} compact />)}</ul>
            <Link to="/notices" className="small">{t("ntc.all")}</Link>
          </section>
        </div>
      )}
      <AtAGlance />

      <section className="section wrap split" aria-label={`${t("price.title")}, ${t("wx.title")}`}>
        <PriceCard />
        <WeatherCard />
      </section>

      {hasNews && (
        <section className="section wrap" aria-labelledby="news-h">
          <div className="section-head">
            <h2 id="news-h">{t("news.latest")}</h2>
            <Link to="/news">{t("news.title")}</Link>
          </div>
          <div className="split">
            {([["cricket", cricket.data], ["cinema", cinema.data]] as const).map(([id, d]) => d && d.items.length > 0 && (
              <div key={id} className="panel">
                <h3 style={{ fontSize: "1.125rem" }}>{t(id === "cricket" ? "news.cricket" : "news.cinema")}</h3>
                <Headlines items={d.items} compact />
                <p style={{ margin: "12px 0 0" }}><Link to={`/news/${id}`}>{t("news.more", { s: t(id === "cricket" ? "news.cricket" : "news.cinema") })}</Link></p>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>{t("news.note")}</p>
        </section>
      )}

      <section className="section wrap" aria-labelledby="explore-h">
        <h2 id="explore-h">{t("home.explore")}</h2>
        <ul className="tiles">
          {QUICK.map((q) => (
            <li key={q.to}><Link className="tile" to={q.to}><span className="tile-icon" aria-hidden="true">{q.icon}</span><span>{t(q.key)}</span></Link></li>
          ))}
        </ul>
      </section>

      <div className="wrap"><AdSlot placement="home" /></div>

      <section className="section wrap" aria-labelledby="shops-h">
        <div className="section-head">
          <h2 id="shops-h">{t("home.localShops")}</h2>
          <Link to="/shops">{t("home.allShops")}</Link>
        </div>
        {shops.data && shops.data.items.length > 0 && (
          <ul className="grid grid-3">{shops.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
        )}
        {shops.data?.items.length === 0 && <p className="muted">{t("home.shopsEmpty")}</p>}
        <div className="merchant-cta" style={{ marginTop: 24 }}>
          <p><strong>{t("home.ownShop")}</strong> {t("home.ownShopText")}</p>
          <div className="btn-row">
            <Link className="btn" to="/list-your-shop">{t("home.listShop")}</Link>
            <Link className="btn btn-secondary" to="/shops/demo/">{t("home.demoShop")}</Link>
          </div>
        </div>
      </section>

      {visit.data && visit.data.items.length > 0 && (
        <section className="section wrap" aria-labelledby="visit-h">
          <div className="section-head">
            <h2 id="visit-h">{t("visit.homeTitle")}</h2>
            <Link to="/visit">{t("visit.all")}</Link>
          </div>
          <ul className="grid grid-3">{visit.data.items.slice(0, 3).map((p) => <li key={p.slug}><VisitCard place={p} /></li>)}</ul>
        </section>
      )}

      {events.data && events.data.length > 0 && (
        <section className="section wrap" aria-labelledby="evt-h">
          <div className="section-head">
            <h2 id="evt-h">{t("evt.upcoming")}</h2>
            <Link to="/events">{t("evt.title")}</Link>
          </div>
          <ul className="event-list" style={{ maxWidth: 820 }}>{events.data.slice(0, 4).map((e) => <EventRow key={`${e.id}-${e.starts_at}`} e={e} />)}</ul>
        </section>
      )}

      {learn.data && learn.data.length > 0 && (
        <section className="section wrap" aria-labelledby="learn-h">
          <div className="section-head">
            <h2 id="learn-h">{t("learn.title")}</h2>
            <Link to="/learn">{t("learn.all")}</Link>
          </div>
          <ul className="grid grid-3">
            {learn.data.slice(0, 3).map((a) => (
              <li key={a.slug}>
                <article className="card"><div className="card-body" style={{ gap: 8 }}>
                  {a.topic && <span className="topic">{a.topic}</span>}
                  <h3 style={{ margin: 0 }}><Link to={`/learn/${a.slug}`} className="card-link">{pick(a.title_en, a.title_te)}</Link></h3>
                  <p className="muted small" style={{ margin: 0 }}>{t("learn.minutes", { n: a.reading_minutes })}</p>
                </div></article>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section wrap split" aria-label={`${t("home.movies")}, ${t("home.buses")}`}>
        <div className="panel">
          <h2>{t("home.movies")}</h2>
          {shows.data && shows.data.length > 0 ? (
            <>
              <ul className="show-list">
                {shows.data.slice(0, 3).map((s) => (
                  <li key={s.id}>
                    <span>
                      <strong>{s.film_title}</strong> <span className="muted small">· {s.language}</span><br />
                      <Link to={`/cinemas/${s.theatre_slug}`} className="small">{pick(s.theatre_name_en, s.theatre_name_te)}</Link>
                    </span>
                    <time dateTime={s.starts_at}>{formatShow(s.starts_at, locale)}</time>
                  </li>
                ))}
              </ul>
              <Link to="/cinemas">{t("home.allShows")}</Link>
            </>
          ) : (
            <p>{t("home.noShows")} <Link to="/cinemas">{t("home.theatreDir")}</Link>.</p>
          )}
        </div>
        <div className="panel">
          <h2>{t("home.buses")}</h2>
          {routes.data && routes.data.length > 0 ? (
            <ul className="route-list">
              {routes.data.slice(0, 4).map((r) => (
                <li key={r.slug}>
                  <Link to={`/buses/${r.slug}`}>
                    <span>{pick(r.origin, r.origin_te)} → <strong>{pick(r.destination, r.destination_te)}</strong></span>
                    <span className="small muted">{r.operator}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="muted">{t("home.busesEmpty")}</p>}
          <p className="small muted" style={{ marginTop: 16 }}>{t("home.busNote")}</p>
        </div>
      </section>
    </>
  );
}

const HERO_LINKS: { to: string; key: Key; icon: string; urgent?: boolean }[] = [
  { to: "/emergency", key: "nav.emergency", icon: "🆘", urgent: true },
  { to: "/market-prices", key: "cat.prices", icon: "🍅" },
  { to: "/buses", key: "cat.buses", icon: "🚌" },
  { to: "/doctors", key: "doc.short", icon: "🩺" },
  { to: "/weather", key: "wx.short", icon: "🌦️" },
];

/** First thing on the page: the town's name, what it is, and search. */
function HomeHero({ slides }: { slides: Slide[] }) {
  const { t, lang } = useLang();
  return (
    <section className={`home-hero${slides.length ? " has-photos" : ""}`} aria-labelledby="hero-h">
      <HeroSlides slides={slides} />
      <div className="wrap home-hero-inner">
        <p className="hero-eyebrow">{t("town.where")}</p>
        <h1 id="hero-h">
          {lang === "te" ? "పత్తికొండ" : "Pattikonda"}{" "}
          <span className="hero-alt" lang={lang === "te" ? "en" : "te"}>{lang === "te" ? "Pattikonda" : "పత్తికొండ"}</span>
        </h1>
        <p className="hero-tagline">{t("site.tagline")}</p>
        <p className="hero-lead">{t("town.lead")}</p>
        <SearchBox variant="hero" />
        <ul className="hero-links" aria-label={t("home.browse")}>
          {HERO_LINKS.map((l) => (
            <li key={l.to}><Link className={`hero-link${l.urgent ? " urgent" : ""}`} to={l.to}><span aria-hidden="true">{l.icon}</span> {t(l.key)}</Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Short introduction and key facts. Every fact matches a sourced entry on About Us or Stories. */
function AtAGlance() {
  const { t } = useLang();
  const facts: [string, string][] = [
    ["🏛️", t("town.fact1")],
    ["👥", t("town.fact2")],
    ["🍅", t("town.fact3")],
    ["📜", t("town.fact4")],
    ["💎", t("town.fact5")],
  ];
  return (
    <section className="wrap glance" aria-labelledby="town-h">
      <div className="glance-intro">
        <h2 id="town-h">{t("town.title")}</h2>
        <p>{t("town.intro")}</p>
        <div className="btn-row">
          <Link className="btn" to="/about">{t("town.history")}</Link>
          <Link className="btn btn-quiet" to="/stories">{t("stories.title")}</Link>
        </div>
      </div>
      <ul className="glance-facts" aria-label={t("town.factsLabel")}>
        {facts.map(([icon, text]) => <li key={text}><span className="glance-icon" aria-hidden="true">{icon}</span><span>{text}</span></li>)}
      </ul>
    </section>
  );
}
