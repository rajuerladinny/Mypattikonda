import { PlacePage } from "./visit/PlacePage";
import { TownVisit } from "./visit/TownVisit";
import { useLowData } from "../components/lowData";
import { Suspense, lazy, useEffect } from "react";
import { Link } from "react-router-dom";
import { type PlaceCard as Place, type PlaceDetail, type Trip } from "../api";
import { OpenBadge } from "../components/OpenBadge";
import { Picture } from "../components/Picture";
import { useLang } from "../i18n";
import { LIGHTS } from "../components/lightsTowns";
import { useOoru } from "../ooru";

const LightsVisit = lazy(() => import("../components/LightsVisit"));
const LightsPlace = lazy(() => import("./visit/LightsPlace"));
const TOWN = { lat: 15.39542, lng: 77.5014 };
export const roundKm = (k: number) => (k < 9.5 ? Math.max(1, Math.round(k)) : Math.round(k / 5) * 5); // inside a city every kilometre counts

export function DistanceLabel({ place, long = false }: { place: Place | PlaceDetail; long?: boolean }) {
  const { t } = useLang();
  const road = place.road_km ?? (place as PlaceDetail).travel?.road_km;
  if (road) return <span>{t("visit.road", { k: road })}</span>;
  if (place.town_km == null) return null;
  return <span>{t(long ? "visit.straight" : "visit.about", { k: roundKm(place.town_km) })}</span>;
}

export function VisitCard({ place }: { place: Place }) {
  const { pick, lang } = useLang();
  const name = pick(place.name_en, place.name_te);
  const other = lang === "te" ? place.name_en : place.name_te;
  return (
    <article className={`card visit-card${place.cover ? "" : " card-compact"}`}>
      {place.cover && <div className="card-media"><Picture photo={place.cover} sizes="(min-width: 1024px) 380px, (min-width: 600px) 50vw, 100vw" alt="" /></div>}
      <div className="card-body">
        <h3><Link to={`/visit/${place.slug}`}>{name}</Link></h3>
        {other && other !== name && <p className="te" lang={lang === "te" ? "en" : "te"}>{other}</p>}
        {place.summary && <p className="small" style={{ margin: "4px 0 0" }}>{pick(place.summary, place.summary_te)}</p>}
        <OpenBadge status={place.open_status} compact />
        {(place.road_km ?? place.town_km) != null && <div className="meta"><span className="visit-km">🧭 <DistanceLabel place={place} /></span></div>}
      </div>
    </article>
  );
}

export function TripCard({ trip }: { trip: Trip }) {
  const { t, pick } = useLang();
  return (
    <article className="card">
      <div className="card-body" style={{ gap: 8 }}>
        <p className="topic">{trip.days === 1 ? t("visit.days", { n: 1 }) : t("visit.daysN", { n: trip.days })} · {(trip.stops.length === 1 ? t("visit.stop1") : t("visit.stops", { n: trip.stops.length }))}</p>
        <h3 style={{ margin: 0 }}><Link to={`/visit/trips/${trip.slug}`} className="card-link">{pick(trip.title_en, trip.title_te)}</Link></h3>
        <p className="small muted" style={{ margin: 0 }}>{pick(trip.summary_en, trip.summary_te)}</p>
        <ol className="trip-mini">{trip.stops.map((s) => <li key={s.place.slug}>{pick(s.place.name_en, s.place.name_te)}</li>)}</ol>
      </div>
    </article>
  );
}

// Bilingual cards need the local script even when the interface is English.
function useGuideFont() {
  const { town } = useOoru();
  const saving = useLowData();
  useEffect(() => {
    if (saving || !town.second_lang || town.second_lang === "hi") return;
    if (town.second_lang === "kn") void import("../fonts/kannada.css");
    else void import("../fonts/telugu.css");
  }, [saving, town.second_lang]);
}

export function Visit() {
  useGuideFont();
  const { town } = useOoru();
  return LIGHTS.has(town.slug) ? <Suspense fallback={<div className="min-h-[90svh] bg-[#04201a]" aria-busy="true" />}><LightsVisit /></Suspense> : <TownVisit />;
}

/** One place to visit: the town page's look everywhere, the night look in Gurugram. */
export function VisitPlace() {
  useGuideFont();
  const { town } = useOoru();
  return LIGHTS.has(town.slug) ? <Suspense fallback={<div className="min-h-[90svh]" aria-busy="true" />}><LightsPlace /></Suspense> : <PlacePage />;
}

export { TripPage } from "./trip/Plan";
export { TOWN };
