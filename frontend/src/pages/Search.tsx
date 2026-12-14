import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { SearchBox } from "../components/SearchBox";
import { KodigehalliHits } from "../components/KodigehalliHits";
import { useSmartSearch } from "../components/smartSearch";
import { useSections } from "../sections";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function Search() {
  const { t, pick, lang } = useLang();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  useTitle(q ? `${t("search.button")}: ${q}` : t("search.button"));
  const places = useQuery({ queryKey: ["places", { q }], queryFn: () => api.places({ q, limit: 48 }), enabled: !!q });
  const routes = useQuery({ queryKey: ["bus-routes", q], queryFn: () => api.busRoutes(q), enabled: !!q });
  // Bengaluru: matches from the Kodigehalli reference lists count as results too.
  const [local, setLocal] = useState(0);
  const none = places.data?.total === 0 && routes.data?.length === 0 && local === 0;
  // Nothing spelled exactly like that: close matches, worked out on the phone (spelling, Telugu/English letters).
  const { has } = useSections();
  const smart = useSmartSearch(none, has, lang);
  const close = none ? smart.suggest(q, 8) : [];

  return (
    <div className="wrap">
      <SearchBox initial={q} />
      <div aria-live="polite" style={{ marginTop: 32 }}>
        {q && places.data && (places.data.total > 0 || local === 0) && <h1 style={{ fontSize: "1.5rem" }}>{t("search.places", { n: places.data.total, q })}</h1>}
      </div>
      {places.data && places.data.items.length > 0 && (
        <ul className="cards-grid grid-3">{places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
      )}
      {q && <KodigehalliHits q={q} onCount={setLocal} />}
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
          {close.length > 0 && (
            <>
              <p className="mb-1"><strong>{t("search.didYouMean")}</strong></p>
              <ul className="m-0 mb-3 grid list-none gap-1 p-0">
                {close.map((h) => <li key={h.url + h.name}><Link to={h.url}>{h.icon} {h.name}</Link>{h.sub && <span className="small muted"> · {h.sub}</span>}</li>)}
              </ul>
            </>)}
          <p className="m-0"><Link className="btn btn-secondary" to={`/add-place?name=${encodeURIComponent(q)}`}>➕ {lang === "kn" ? "ಈ ಅಂಗಡಿ ಅಥವಾ ಸೇವೆಯನ್ನು ಸೇರಿಸಿ" : pick("Add this shop or service", "ఈ దుకాణం లేదా సేవను చేర్చండి")}</Link></p>
          <p className="small muted" style={{ marginBottom: 0 }}><Link to="/contact?type=new_listing">{t("search.suggest")}</Link></p>
        </div>
      )}
    </div>
  );
}
