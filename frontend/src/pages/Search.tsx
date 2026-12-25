import { IN_APP } from "../inApp";
import { withArea } from "../components/areaStore";
import { LoadingPanel } from "../components/LoadingPanel";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { SearchBox } from "../components/SearchBox";
import { KodigehalliHits } from "../components/KodigehalliHits";
import { useSmartSearch } from "../components/smartSearch";
import { directoryPoints, type SearchPoint } from "../components/searchPlaces";
import { useSections } from "../sections";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

const CitySearch = lazy(withArea(() => import("../components/CitySearch")));

// Searches that find something in every city, for when a search finds nothing. [icon, English, Telugu, Kannada]
const COMMON_ALL = [["💊", "Medical shop", "మందుల షాపు", "ಔಷಧಿ"], ["🏥", "Hospital", "ఆసుపత్రి", "ಆಸ್ಪತ್ರೆ"], ["🛒", "Grocery", "కిరాణా", "ದಿನಸಿ"],
  ["🍽️", "Restaurant", "హోటల్", "ಹೋಟೆಲ್"], ["🏫", "School", "స్కూల్", "ಶಾಲೆ"], ["🛕", "Temple", "గుడి", "ದೇವಸ್ಥಾನ"]] as const;
const COMMON = IN_APP ? COMMON_ALL.slice(2) : COMMON_ALL; // the first two are health

const ManaAI = lazy(withArea(() => import("./ManaAI")));

export function Search() {
  const [params] = useSearchParams();
  return params.get("mode") === "mana" ? <Suspense fallback={<LoadingPanel />}><ManaAI /></Suspense> : <DirectorySearch />;
}

function DirectorySearch() {
  const { t, pick, lang } = useLang();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const { town } = useOoru();
  const city = !!town.city_list && town.status !== "draft" && q.trim().length >= 2 && q.trim().length <= 120;
  const [openOnly, setOpenOnly] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!q) return;
    const timer = window.setInterval(() => tick(n => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [q]);
  const searchKey = JSON.stringify([town.slug, lang, q]);
  const key = JSON.stringify([searchKey, openOnly]);
  useTitle(q ? `${t("search.button")}: ${q}` : t("search.button"));
  const filters = { q, limit: 48, open_now: openOnly ? "true" : undefined };
  const places = useQuery({ queryKey: ["places", town.slug, filters], queryFn: () => api.places(filters),
    enabled: !!q, refetchInterval: q && openOnly ? 60_000 : false });
  const directory = directoryPoints(places.data?.items ?? []);
  const routes = useQuery({ queryKey: ["bus-routes", town.slug, q], queryFn: () => api.busRoutes(q), enabled: !!q });
  // Bengaluru: matches from the Kodigehalli reference lists count as results too.
  const [localHits, setLocal] = useState<SearchPoint[]>([]);
  const local = town.slug === "bengaluru" ? localHits.length : 0;
  const [emptyKey, setEmptyKey] = useState<string | null>(null);
  const checked = !city || emptyKey === key;
  const none = !openOnly && places.data?.total === 0 && routes.data?.length === 0 && local === 0 && checked;
  // Nothing spelled exactly like that: close matches, worked out on the phone (spelling, Telugu/English letters).
  const { has } = useSections();
  const smart = useSmartSearch(none, has, lang);
  const close = none ? smart.suggest(q, 8) : [];

  return (
    <div className="wrap">
      <SearchBox initial={q} />
      {q && <div className="mt-4">
        <button type="button" aria-pressed={openOnly} className={openOnly ? "btn btn-primary" : "btn btn-secondary"}
          onClick={() => setOpenOnly(value => !value)}>{lang === "kn" ? "ಈಗ ತೆರೆದಿದೆ" : pick("Open now", "ఇప్పుడు తెరిచి ఉంది")}</button>
        {openOnly && <p className="small muted" role="status">
          {lang === "kn" ? "ಸಮಯ ತಿಳಿದಿರುವ ಸ್ಥಳಗಳು ಮಾತ್ರ. ಬಸ್ ಮಾರ್ಗಗಳು ಬದಲಾಗುವುದಿಲ್ಲ." :
            pick("Only places with known hours. Bus routes are unchanged.", "సమయాలు తెలిసిన ప్రదేశాలు మాత్రమే. బస్సు మార్గాలు మారవు.")}
        </p>}
      </div>}
      <div aria-live="polite" style={{ marginTop: 32 }}>
        {q && places.data && (places.data.total > 0 || (local === 0 && checked)) && <h1 style={{ fontSize: "1.5rem" }}>{t("search.places", { n: places.data.total, q })}</h1>}
      </div>
      {q && places.isLoading && <LoadingPanel />}
      {places.data && places.data.items.length > 0 && (
        <ul className="cards-grid grid-3">{places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
      )}
      {q && <KodigehalliHits q={q} openOnly={openOnly} directory={directory} onCount={setLocal} />}
      {city && <Suspense fallback={<LoadingPanel />}>
        <CitySearch key={searchKey} queryKey={key} q={q.trim()} openOnly={openOnly} shown={[...directory, ...localHits]} onEmpty={setEmptyKey} />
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
          {city && <>
            <p className="mb-1"><strong>{lang === "kn" ? "ಇವುಗಳನ್ನು ಹುಡುಕಿ ನೋಡಿ" : pick("Try one of these", "వీటిని వెతికి చూడండి")}</strong></p>
            <p className="m-0 mb-3 flex flex-wrap gap-2">{COMMON.map(([icon, en, te, kn]) => {
              const word = lang === "te" ? te : lang === "kn" ? kn : en;
              return <Link key={en} className="btn btn-secondary btn-small" to={`/search?q=${encodeURIComponent(word)}`}>{icon} {word}</Link>;
            })}</p>
          </>}
          <p className="m-0"><Link className="btn btn-secondary" to={`/add-place?name=${encodeURIComponent(q)}`}>➕ {lang === "kn" ? "ಈ ಅಂಗಡಿ ಅಥವಾ ಸೇವೆಯನ್ನು ಸೇರಿಸಿ" : pick("Add this shop or service", "ఈ దుకాణం లేదా సేవను చేర్చండి")}</Link></p>
          <p className="small muted" style={{ marginBottom: 0 }}><Link to="/contact?type=new_listing">{t("search.suggest")}</Link></p>
        </div>
      )}
    </div>
  );
}
