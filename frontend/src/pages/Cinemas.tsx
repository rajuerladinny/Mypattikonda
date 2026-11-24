import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { formatShow, useTitle } from "../util";

export function Cinemas() {
  useTitle("Movies");
  const theatres = useQuery({ queryKey: ["places", { group: "movies" }], queryFn: () => api.places({ group: "movies", limit: 50 }) });
  const shows = useQuery({ queryKey: ["screenings"], queryFn: () => api.screenings() });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / Movies</nav>
      <h1>Movies in Pattikonda</h1>
      <p className="muted">Confirmed shows only. Past shows disappear automatically.</p>
      {theatres.data?.items.length === 0 && <p>Theatre listings are being checked.</p>}
      {theatres.data?.items.map((t) => {
        const list = shows.data?.filter((s) => s.theatre_slug === t.slug) ?? [];
        const byFilm = new Map<string, typeof list>();
        list.forEach((s) => byFilm.set(`${s.film_title} · ${s.language}`, [...(byFilm.get(`${s.film_title} · ${s.language}`) ?? []), s]));
        return (
          <section key={t.slug} className="section" aria-labelledby={`t-${t.slug}`}>
            <div className="section-head">
              <h2 id={`t-${t.slug}`}>{t.name_en} {t.name_te && <span className="te" lang="te" style={{ fontSize: "1rem" }}>{t.name_te}</span>}</h2>
              <Link to={`/cinemas/${t.slug}`}>View theatre</Link>
            </div>
            {byFilm.size === 0 ? <p className="muted">No confirmed shows listed.</p> : (
              <div className="grid">
                {[...byFilm.entries()].map(([film, ss]) => (
                  <div key={film} className="panel">
                    <h3>{film}</h3>
                    <ul className="show-list" style={{ margin: 0 }}>
                      {ss.map((s) => <li key={s.id}><time dateTime={s.starts_at}>{formatShow(s.starts_at)}</time></li>)}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
