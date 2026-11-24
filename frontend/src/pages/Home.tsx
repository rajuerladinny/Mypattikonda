import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { SearchBox } from "../components/SearchBox";
import { Slider } from "../components/Slider";
import { formatShow, useTitle } from "../util";

const QUICK = [
  { to: "/shops", en: "Shops", te: "దుకాణాలు" },
  { to: "/education", en: "Education", te: "విద్య" },
  { to: "/cinemas", en: "Movies", te: "సినిమాలు" },
  { to: "/buses", en: "Buses", te: "బస్సులు" },
];

export function Home() {
  useTitle("");
  const slides = useQuery({ queryKey: ["slides"], queryFn: api.slides });
  const shops = useQuery({ queryKey: ["places", { group: "shops", limit: 6 }], queryFn: () => api.places({ group: "shops", limit: 6 }) });
  const shows = useQuery({ queryKey: ["screenings"], queryFn: () => api.screenings() });
  const routes = useQuery({ queryKey: ["bus-routes", ""], queryFn: () => api.busRoutes() });
  const hasSlides = (slides.data?.length ?? 0) > 0;

  return (
    <>
      <div className="hero wrap">
        {slides.isLoading && <div className="skeleton" style={{ aspectRatio: "16 / 7" }} aria-hidden="true" />}
        {hasSlides ? (
          <Slider slides={slides.data!} />
        ) : (
          !slides.isLoading && <h1>Find shops, schools, films and buses in Pattikonda</h1>
        )}
        <SearchBox />
        <ul className="chips" aria-label="Browse by category">
          {QUICK.map((q) => (
            <li key={q.to}>
              <Link className="chip" to={q.to}>{q.en} <span className="te" lang="te">{q.te}</span></Link>
            </li>
          ))}
        </ul>
      </div>

      <section className="section wrap" aria-labelledby="shops-h">
        <div className="section-head">
          <h2 id="shops-h">Local shops</h2>
          <Link to="/shops">All shop listings</Link>
        </div>
        {shops.data && shops.data.items.length > 0 && (
          <ul className="grid grid-3">
            {shops.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}
          </ul>
        )}
        {shops.data?.items.length === 0 && <p className="muted">Shop listings are being checked. Check back soon.</p>}
        <div className="merchant-cta" style={{ marginTop: 24 }}>
          <p><strong>Own a shop in Pattikonda?</strong> Get a page you can share with customers.</p>
          <div className="btn-row">
            <Link className="btn" to="/list-your-shop">List your shop</Link>
            <Link className="btn btn-secondary" to="/shops/demo/">View demo shop</Link>
          </div>
        </div>
      </section>

      <section className="section wrap split" aria-label="Movies and buses">
        <div className="panel">
          <h2>Today’s movies</h2>
          {shows.data && shows.data.length > 0 ? (
            <>
              <ul className="show-list">
                {shows.data.slice(0, 3).map((s) => (
                  <li key={s.id}>
                    <span>
                      <strong>{s.film_title}</strong> <span className="muted small">· {s.language}</span><br />
                      <Link to={`/cinemas/${s.theatre_slug}`} className="small">{s.theatre_name_en}</Link>
                    </span>
                    <time dateTime={s.starts_at}>{formatShow(s.starts_at)}</time>
                  </li>
                ))}
              </ul>
              <Link to="/cinemas">All theatres and shows</Link>
            </>
          ) : (
            <p>No confirmed screenings right now. <Link to="/cinemas">See the theatre directory</Link>.</p>
          )}
        </div>
        <div className="panel">
          <h2>Bus routes</h2>
          {routes.data && routes.data.length > 0 ? (
            <ul className="route-list">
              {routes.data.slice(0, 4).map((r) => (
                <li key={r.slug}>
                  <Link to={`/buses/${r.slug}`}>
                    <span>{r.origin} → <strong>{r.destination}</strong>{r.destination_te && <span className="te" lang="te"> · {r.destination_te}</span>}</span>
                    <span className="small muted">{r.operator}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Routes are being checked.</p>
          )}
          <p className="small muted" style={{ marginTop: 16 }}>Departure dates, fares and seats are on the booking provider’s site.</p>
        </div>
      </section>
    </>
  );
}
