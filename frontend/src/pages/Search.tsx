import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { SearchBox } from "../components/SearchBox";
import { KodigehalliHits } from "../components/KodigehalliHits";
import { useSmartSearch } from "../components/smartSearch";
import { useSections } from "../sections";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

const CitySearch = lazy(() => import("../components/CitySearch"));

export function Search() {
  const { t, pick, lang } = useLang();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const { town } = useOoru();
  const city = town.kind === "city" && town.status !== "draft" && q.trim().length >= 2 && q.trim().length <= 120;
  const key = JSON.stringify([town.slug, lang, q]);
  useTitle(q ? `${t("search.button")}: ${q}` : t("search.button"));
  const places = useQuery({ queryKey: ["places", town.slug, { q }], queryFn: () => api.places({ q, limit: 48 }), enabled: !!q });
  const routes = useQuery({ queryKey: ["bus-routes", town.slug, q], queryFn: () => api.busRoutes(q), enabled: !!q });
  // Bengaluru: matches from the Kodigehalli reference lists count as results too.
  const [localIds, setLocal] = useState<string[]>([]);
  const local = town.slug === "bengaluru" ? localIds.length : 0;
  const [emptyKey, setEmptyKey] = useState<string | null>(null);
  const checked = !city || emptyKey === key;
  const none = places.data?.total === 0 && routes.data?.length === 0 && local === 0 && checked;
  // Nothing spelled exactly like that: close matches, worked out on the phone (spelling, Telugu/English letters).
  const { has } = useSections();
  const smart = useSmartSearch(none, has, lang);
  const close = none ? smart.suggest(q, 8) : [];

  return (
    <div className="wrap">
      <SearchBox initial={q} />
      <div aria-live="polite" style={{ marginTop: 32 }}>
        {q && places.data && (places.data.total > 0 || (local === 0 && checked)) && <h1 style={{ fontSize: "1.5rem" }}>{t("search.places", { n: places.data.total, q })}</h1>}
      </div>
      {places.data && places.data.items.length > 0 && (
        <ul className="cards-grid grid-3">{places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
      )}
      {q && <KodigehalliHits q={q} onCount={setLocal} />}
      {city && <Suspense fallback={<div className="skeleton h-20" aria-busy="true" />}>
        <CitySearch key={key} queryKey={key} q={q.trim()} localIds={localIds} onEmpty={setEmptyKey} />
      </Suspense>}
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
