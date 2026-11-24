import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { SearchBox } from "../components/SearchBox";
import { useTitle } from "../util";

export function Search() {
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  useTitle(q ? `Search: ${q}` : "Search");
  const places = useQuery({ queryKey: ["places", { q }], queryFn: () => api.places({ q, limit: 48 }), enabled: !!q });
  const routes = useQuery({ queryKey: ["bus-routes", q], queryFn: () => api.busRoutes(q), enabled: !!q });
  const none = places.data?.total === 0 && routes.data?.length === 0;

  return (
    <div className="wrap">
      <SearchBox initial={q} />
      <div aria-live="polite" style={{ marginTop: 32 }}>
        {q && places.data && (
          <h1 className="h2" style={{ fontSize: "1.5rem" }}>
            {places.data.total} {places.data.total === 1 ? "place" : "places"} for “{q}”
          </h1>
        )}
      </div>
      {places.data && places.data.items.length > 0 && (
        <ul className="grid grid-3">
          {places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}
        </ul>
      )}
      {routes.data && routes.data.length > 0 && (
        <section className="section" aria-labelledby="routes-h">
          <h2 id="routes-h">Bus routes</h2>
          <ul className="route-list">
            {routes.data.map((r) => (
              <li key={r.slug}><Link to={`/buses/${r.slug}`}><span>{r.origin} → <strong>{r.destination}</strong></span><span className="small muted">{r.operator}</span></Link></li>
            ))}
          </ul>
        </section>
      )}
      {none && (
        <div className="panel panel-mist" style={{ marginTop: 16 }}>
          <p>Nothing matched. Try a nearby landmark, a different spelling, or the Telugu name.</p>
          <p>Know a place we’re missing? <Link to={`/contact?type=new_listing`}>Suggest a listing</Link>.</p>
        </div>
      )}
    </div>
  );
}
