import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Headlines } from "../components/Headlines";
import { PlaceCard } from "../components/PlaceCard";
import { PriceCard } from "../components/PriceCard";
import { SearchBox } from "../components/SearchBox";
import { Slider } from "../components/Slider";
import { useLang, type Key } from "../i18n";
import { formatShow, useTitle } from "../util";

const QUICK: { to: string; key: Key }[] = [
  { to: "/news/cricket", key: "news.cricket" },
  { to: "/news/cinema", key: "news.cinema" },
  { to: "/learn", key: "nav.learn" },
  { to: "/shops", key: "cat.shops" },
  { to: "/education", key: "cat.education" },
  { to: "/cinemas", key: "cat.movies" },
  { to: "/buses", key: "cat.buses" },
  { to: "/market-prices", key: "cat.prices" },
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
  const hasSlides = (slides.data?.length ?? 0) > 0;
  const hasNews = (cricket.data?.items.length ?? 0) + (cinema.data?.items.length ?? 0) > 0;

  return (
    <>
      <div className="hero wrap">
        {slides.isLoading && <div className="skeleton" style={{ aspectRatio: "16 / 7" }} aria-hidden="true" />}
        {hasSlides ? <Slider slides={slides.data!} /> : !slides.isLoading && <h1>{t("home.fallbackTitle")}</h1>}
        <SearchBox />
        <ul className="chips" aria-label={t("home.browse")}>
          {QUICK.map((q) => <li key={q.to}><Link className="chip" to={q.to}>{t(q.key)}</Link></li>)}
        </ul>
      </div>

      <section className="section wrap" aria-label={t("price.title")}>
        <PriceCard />
      </section>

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
                    <span>{r.origin} → <strong>{pick(r.destination, r.destination_te)}</strong></span>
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
