import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { SearchBox } from "../components/SearchBox";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function Search() {
  const { t, pick } = useLang();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  useTitle(q ? `${t("search.button")}: ${q}` : t("search.button"));
  const places = useQuery({ queryKey: ["places", { q }], queryFn: () => api.places({ q, limit: 48 }), enabled: !!q });
  const routes = useQuery({ queryKey: ["bus-routes", q], queryFn: () => api.busRoutes(q), enabled: !!q });
  const none = places.data?.total === 0 && routes.data?.length === 0;

  return (
    <div className="wrap">
      <SearchBox initial={q} />
      <div aria-live="polite" style={{ marginTop: 32 }}>
        {q && places.data && <h1 style={{ fontSize: "1.5rem" }}>{t("search.places", { n: places.data.total, q })}</h1>}
      </div>
      {places.data && places.data.items.length > 0 && (
        <ul className="cards-grid grid-3">{places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
      )}
      {routes.data && routes.data.length > 0 && (
        <section className="section" aria-labelledby="routes-h">
          <h2 id="routes-h">{t("home.buses")}</h2>
          <ul className="route-list">
            {routes.data.map((r) => (
              <li key={r.slug}><Link to={`/buses/${r.slug}`}><span>{pick(r.origin, r.origin_te)} → <strong>{pick(r.destination, r.destination_te)}</strong></span><span className="small muted">{r.operator}</span></Link></li>
            ))}
          </ul>
        </section>
      )}
      {none && (
        <div className="panel panel-mist" style={{ marginTop: 16 }}>
          <p>{t("search.none")}</p>
          <Link to="/contact?type=new_listing">{t("search.suggest")}</Link>
        </div>
      )}
    </div>
  );
}
