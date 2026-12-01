import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type Screening } from "../api";
import { useLang } from "../i18n";
import { formatShow, useTitle } from "../util";

export function Cinemas() {
  const { t, pick, locale } = useLang();
  useTitle(t("cin.title"));
  const theatres = useQuery({ queryKey: ["places", { group: "movies" }], queryFn: () => api.places({ group: "movies", limit: 50 }) });
  const shows = useQuery({ queryKey: ["screenings"], queryFn: () => api.screenings() });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.movies")}</nav>
      <h1>{t("cin.title")}</h1>
      <p className="muted">{t("cin.intro")}</p>
      {theatres.data?.items.length === 0 && <p>{t("cin.empty")}</p>}
      {theatres.data?.items.map((th) => {
        const byFilm = new Map<string, Screening[]>();
        (shows.data ?? []).filter((s) => s.theatre_slug === th.slug).forEach((s) => {
          const key = `${s.film_title} · ${s.language}`;
          byFilm.set(key, [...(byFilm.get(key) ?? []), s]);
        });
        return (
          <section key={th.slug} className="section" aria-labelledby={`t-${th.slug}`}>
            <div className="section-head">
              <h2 id={`t-${th.slug}`}>{pick(th.name_en, th.name_te)}</h2>
              <Link to={`/cinemas/${th.slug}`}>{t("cin.view")}</Link>
            </div>
            {byFilm.size === 0 ? <p className="muted">{t("cin.noShows")}</p> : (
              <div className="cards-grid">
                {[...byFilm.entries()].map(([film, ss]) => (
                  <div key={film} className="panel">
                    <h3>{film}</h3>
                    <ul className="show-list" style={{ margin: 0 }}>
                      {ss.map((s) => <li key={s.id}><time dateTime={s.starts_at}>{formatShow(s.starts_at, locale)}</time></li>)}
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
