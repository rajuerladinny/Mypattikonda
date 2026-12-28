import { trackTap } from "../components/shareCount";
import { CityDayPlan } from "./CityDayPlan";
import { useLowData } from "../components/lowData";
import { Suspense, lazy, useEffect, useRef } from "react";
import { ReadAloud } from "../components/ReadAloud";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ApiError, api, type PlaceCard as Place, type PlaceDetail, type Trip } from "../api";
import { AdSlot } from "../components/AdSlot";
import { HoursList, TimingsSource } from "../components/HoursList";
import { OpenBadge } from "../components/OpenBadge";
import { Picture } from "../components/Picture";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";
import { useOoru, type Ooru } from "../ooru";
import { dayLabel, weatherLook } from "../components/Weather";
import { trackShare } from "../components/shareCount";
import { thisPageLink } from "../components/shareLink";

const RoadDistances = lazy(() => import("./distance/List"));
const TOWN = { lat: 15.39542, lng: 77.5014 };
const roundKm = (k: number) => Math.max(5, Math.round(k / 5) * 5);

function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function directionsUrl(p: PlaceDetail, origin: Ooru) {
  // Coordinates when known; otherwise let Google Maps find the place by name.
  const dest = p.latitude != null && p.longitude != null ? `${p.latitude},${p.longitude}`
    : [p.name_en, p.locality, p.travel?.district, p.travel?.state || origin.state].filter(Boolean).join(", ");
  const q = new URLSearchParams({ api: "1", origin: `${origin.name_en}, ${origin.state}`, destination: dest, travelmode: "driving" });
  return `https://www.google.com/maps/dir/?${q}`;
}

export function DistanceLabel({ place, long = false }: { place: Place | PlaceDetail; long?: boolean }) {
  const { t } = useLang();
  const road = (place as PlaceDetail).travel?.road_km;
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
        {place.summary && <p className="small" style={{ margin: "4px 0 0" }}>{place.summary}</p>}
        <OpenBadge status={place.open_status} compact />
        {place.town_km != null && <div className="meta"><span className="visit-km">🧭 <DistanceLabel place={place} /></span></div>}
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
    if (saving || !town.second_lang) return;
    if (town.second_lang === "kn") void import("../fonts/kannada.css");
    else void import("../fonts/telugu.css");
  }, [saving, town.second_lang]);
}

export function Visit() {
  useGuideFont();
  const { town } = useOoru();
  const { t, pick } = useLang();
  useTitle(t("visit.title"));
  const places = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.visit")}</nav>
      <h1>{t("visit.title")}</h1>
      <p style={{ fontSize: "1.0625rem", maxWidth: 760 }}>{town.slug === "hyderabad"
        ? <Link to="/journey/hyderabad">{pick("Plan four days in Hyderabad →", "హైదరాబాద్‌లో నాలుగు రోజుల పర్యటన ప్లాన్ చేయండి →")}</Link>
        : town.slug === "visakhapatnam"
          ? <Link to="/journey/visakhapatnam">{pick("Plan four days in Visakhapatnam and Araku →", "విశాఖపట్నం, అరకులో నాలుగు రోజుల పర్యటన ప్లాన్ చేయండి →")}</Link>
          : town.slug === "bengaluru"
            ? <Link to="/journey/bengaluru">{pick("Plan four days in Bengaluru and Mysuru →", "ಬೆಂಗಳೂರು, ಮೈಸೂರಿನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳ ಪ್ರವಾಸ ಯೋಜಿಸಿ →")}</Link>
            : town.slug === "vijayawada"
              ? <Link to="/journey/vijayawada">{pick("Plan three days in Vijayawada and Amaravati →", "విజయవాడ, అమరావతిలో మూడు రోజుల పర్యటన ప్లాన్ చేయండి →")}</Link>
              : t("visit.intro")}</p>
      <p><Link to="/trips">🧳 {t("nav.trips")} →</Link></p>
      {places.data?.items.length && ["hyderabad", "visakhapatnam", "vijayawada"].includes(town.slug)
        ? <CityDayPlan key={town.slug} places={places.data.items} /> : null}
      {places.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      <ul className="cards-grid grid-3" style={{ marginTop: 16 }}>
        {places.data?.items.map((p) => <li key={p.slug}><VisitCard place={p} /></li>)}
      </ul>
      {trips.data && trips.data.length > 0 && (
        <section className="section" aria-labelledby="trips-h">
          <h2 id="trips-h">{t("visit.trips")}</h2>
          <ul className="cards-grid grid-3">{trips.data.map((tr) => <li key={tr.slug}><TripCard trip={tr} /></li>)}</ul>
        </section>
      )}
      <Suspense fallback={null}><RoadDistances /></Suspense>
      <AdSlot placement="visit" />
      <p className="small muted">{t("visit.timingsNote")} <Link to="/map?group=visit">{t("cat.map")}</Link> · <Link to="/events">{t("visit.events")}</Link></p>
    </div>
  );
}

export function VisitPlace() {
  useGuideFont();
  const readRef = useRef<HTMLDivElement>(null);
  const { slug } = useParams();
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["place", slug], queryFn: () => api.place(slug!), retry: unlessMissing });
  const others = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips });
  const p = q.data;
  useTitle(p ? pick(p.name_en, p.name_te) : t("nav.visit"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!p) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  const tr = p.travel ?? {};
  const isTemple = p.category.slug === "temples";
  const name = pick(p.name_en, p.name_te);
  const other = lang === "te" ? p.name_en : p.name_te;
  const highlights = lang === "te" && tr.highlights_te?.length ? tr.highlights_te : tr.highlights_en ?? [];
  const tips = lang === "te" && tr.tips_te?.length ? tr.tips_te : tr.tips_en ?? [];
  const rituals = lang === "te" && tr.rituals_te?.length ? tr.rituals_te : tr.rituals_en ?? [];
  const dir = directionsUrl(p, town);
  const here = p.latitude != null && p.longitude != null ? { lat: p.latitude, lng: p.longitude } : null;
  const nearby = (others.data?.items ?? []).filter((o) => o.slug !== p.slug && o.latitude != null && here)
    .map((o) => ({ o, km: kmBetween(here!, { lat: o.latitude!, lng: o.longitude! }) })).sort((a, b) => a.km - b.km).slice(0, 3);
  const inTrips = (trips.data ?? []).filter((x) => x.stops.some((s) => s.place.slug === p.slug));
  const share = [name, tr.deity_en && pick(tr.deity_en, tr.deity_te), dir && `${t("visit.directions")}: ${dir}`,
    thisPageLink(lang)].filter(Boolean).join("\n");
  const main = p.photos[0];

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/visit">{t("nav.visit")}</Link> / {name}</nav>
      <header className="place-head">
        <p className="eyebrow">{pick(p.category.name_en, p.category.name_te)}</p>
        <h1 lang={lang === "te" && p.name_te ? "te" : undefined}>{name}</h1>
        {other && other !== name && <p className="te" lang={lang === "te" ? "en" : "te"}>{other}</p>}
        {p.summary && <p style={{ fontSize: "1.125rem", maxWidth: 760, margin: 0 }}>{p.summary}</p>}
        <div style={{ marginTop: 12 }}><ReadAloud target={readRef} intro={[name, p.summary]} /></div>
      </header>

      <div className="place-layout">
        <div ref={readRef}>
          {main && (
            <figure style={{ margin: "0 0 24px" }} data-noread>
              <div className="gallery-main"><Picture photo={main} priority sizes="(min-width: 1024px) 760px, 100vw" /></div>
              <figcaption className="credit" style={{ marginTop: 8 }}>{main.caption && <>{main.caption} · </>}{t("place.photo")}: {main.credit} {main.source_url && <>· <a href={main.source_url} target="_blank" rel="noopener noreferrer">{t("place.photoSource")}</a></>}</figcaption>
            </figure>
          )}
          {p.description && <p style={{ fontSize: "1.0625rem" }}>{p.description}</p>}
          {highlights.length > 0 && (
            <section aria-labelledby="hl-h"><h2 id="hl-h">{t("visit.highlights")}</h2><ul className="visit-list">{highlights.map((h) => <li key={h}>{h}</li>)}</ul></section>
          )}
          {rituals.length > 0 && (
            <section aria-labelledby="rt-h" style={{ marginTop: 24 }}><h2 id="rt-h">{t("tmp.rituals")}</h2><ul className="visit-list">{rituals.map((x) => <li key={x}>{x}</li>)}</ul></section>
          )}
          {tr.festivals && tr.festivals.length > 0 && (
            <section aria-labelledby="fe-h" style={{ marginTop: 24 }}>
              <h2 id="fe-h">{t("visit.festivals")}</h2>
              <ul className="visit-list">{tr.festivals.map((f) => <li key={f.name_en}><strong>{pick(f.name_en, f.name_te)}</strong>{f.when && <span className="muted"> · {f.when}</span>}</li>)}</ul>
              <Link to="/events" className="small">{t("visit.events")}</Link>
            </section>
          )}
          {tips.length > 0 && (
            <section aria-labelledby="tip-h" style={{ marginTop: 24 }}>
              <h2 id="tip-h">{t("visit.tips")}</h2><ul className="visit-list">{tips.map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          )}
          {nearby.length > 0 && (
            <section aria-labelledby="nb-h" className="section" data-noread>
              <h2 id="nb-h">{t("visit.nearby")}</h2>
              <ul className="route-list">{nearby.map(({ o, km }) => (
                <li key={o.slug}><Link to={`/visit/${o.slug}`}><span><strong>{pick(o.name_en, o.name_te)}</strong></span><span className="small muted">{t("visit.fromHere", { k: roundKm(km) })}</span></Link></li>
              ))}</ul>
            </section>
          )}
          <Suspense fallback={null}><RoadDistances places={[p.slug]} /></Suspense>
          {inTrips.length > 0 && (
            <section aria-labelledby="it-h" className="section" data-noread>
              <h2 id="it-h">{t("visit.inTrip")}</h2>
              <ul className="route-list">{inTrips.map((x) => <li key={x.slug}><Link to={`/visit/trips/${x.slug}`}><span>{pick(x.title_en, x.title_te)}</span><span className="small muted">{x.days === 1 ? t("visit.days", { n: 1 }) : t("visit.daysN", { n: x.days })}</span></Link></li>)}</ul>
            </section>
          )}
        </div>
        <aside className="visit" aria-labelledby="pv-h">
          <h2 id="pv-h" style={{ fontSize: "1.25rem" }}>{t("place.visit")}</h2>
          <dl>
            {tr.deity_en && <div><dt>{t("visit.deity")}</dt><dd>{pick(tr.deity_en, tr.deity_te)}</dd></div>}
            {tr.district && <div><dt>{t("visit.district")}</dt><dd>{t("visit.state", { d: tr.district, s: tr.state ?? "" })}</dd></div>}
            <div>
              <dt>{t(isTemple ? "hours.title" : "hours.titleGeneral")}</dt>
              <dd>
                {p.hours.length > 0 ? (
                  <><OpenBadge status={p.open_status} /><div style={{ marginTop: 4 }}><HoursList rows={p.hours} /></div><TimingsSource travel={tr} temple={isTemple} /></>
                ) : <span className="small">{t("hours.unknown")} <Link to={`/contact?type=correction&place=${p.slug}`}>{t("footer.report")}</Link></span>}
              </dd>
            </div>
            <div><dt>{t("visit.directions")}</dt><dd>{p.town_km == null && !tr.road_km ? t("visit.noLocation") : <DistanceLabel place={p} long />}</dd></div>
          </dl>
          <div className="btn-row">
            {dir && <a className="btn" href={dir} target="_blank" rel="noopener noreferrer">{t("place.directions")}</a>}
            <Link className="btn btn-secondary" to={`/buses`}>{t("visit.buses")}</Link>
          </div>
          <Link className="btn btn-secondary add-trip" style={{ width: "100%", marginTop: 12 }} to={`/trips/my?add=${p.slug}`} onClick={() => trackTap("place-add-trip")}>🧳 {lang === "kn" ? "ನನ್ನ ಪ್ರವಾಸಕ್ಕೆ ಸೇರಿಸಿ" : pick("Add to my trip", "నా యాత్రకు చేర్చండి")}</Link>
          {tr.official_url && <p style={{ marginTop: 12 }}><a href={tr.official_url} target="_blank" rel="noopener noreferrer">{t("visit.official")}</a></p>}
          <div style={{ marginTop: 16 }}>
            <a className="btn btn-quiet" style={{ width: "100%" }} href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer">{t("visit.share")}</a>
          </div>
        </aside>
      </div>

      <AdSlot placement="visit" />
      <section className="section small" aria-labelledby="src-h" style={{ maxWidth: 760 }}>
        <h2 id="src-h" style={{ fontSize: "1rem" }}>{t("visit.sources")}</h2>
        <ul>{(tr.sources ?? []).map((s) => <li key={s.title}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</li>)}</ul>
        <p className="muted">{t("visit.notChecked")} <Link to={`/contact?type=correction&place=${p.slug}`}>{t("footer.report")}</Link></p>
      </section>
    </div>
  );
}

/** MET Norway's forecast at each stop of the trip for the next 3 days, with heat and heavy-rain flags. */
function TripWeather({ slug }: { slug: string }) {
  const { lang, locale, pick, t } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const q = useQuery({ queryKey: ["trip-weather", slug], queryFn: () => api.tripWeather(slug), staleTime: 15 * 60_000, retry: false });
  const stops = q.data?.stops.filter((x) => x.days.length > 0) ?? [];
  if (!stops.length) return null;
  const L = (x: { en: string; te: string; kn: string }) => x[lang] || x.en;
  return (
    <section className="section" aria-labelledby="tw-h" style={{ marginTop: 24 }}>
      <h2 id="tw-h">{say("Weather on the way, next 3 days", "దారిలో వాతావరణం, రాబోయే 3 రోజులు", "ದಾರಿಯಲ್ಲಿ ಹವಾಮಾನ, ಮುಂದಿನ 3 ದಿನ")}</h2>
      <div className="trip-weather">
        {stops.map((st) => (
          <div key={st.slug} className="panel">
            <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>{pick(st.name_en, st.name_te)}</h3>
            <ul className="tw-days">
              {st.days.map((d) => {
                const look = weatherLook(d.symbol);
                return (
                  <li key={d.date}>
                    <span className="small muted">{dayLabel(d.date, locale, t("wx.today"))}</span>
                    <span aria-hidden="true" style={{ fontSize: "1.5rem" }}>{look.icon}</span>
                    <strong>{d.max_c}°</strong> <span className="small muted">{d.min_c}°</span>
                    {d.rain_mm > 0 && <span className="small">{d.rain_mm} mm</span>}
                    <span className="sr-only">{t(look.key)}</span>
                  </li>
                );
              })}
            </ul>
            {st.warnings.map((w) => (
              <p key={w.date + w.kind} role="note" className="notice small" style={{ margin: "8px 0 0" }}>
                {w.kind === "heavy_rain" ? "🌧️" : "🥵"} {dayLabel(w.date, locale, t("wx.today"))}: {L(w.title)}. {L(w.tips)}
              </p>
            ))}
          </div>
        ))}
      </div>
      <p className="small muted">{say("A forecast, which can change.", "వాతావరణ అంచనా, మారవచ్చు.", "ಮುನ್ಸೂಚನೆ, ಬದಲಾಗಬಹುದು.")} {q.data?.attribution}</p>
    </section>
  );
}

export function TripPage() {
  const { slug } = useParams();
  const { t, pick, lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["trip", slug], queryFn: () => api.trip(slug!), retry: unlessMissing });
  const trip = q.data;
  useTitle(trip ? pick(trip.title_en, trip.title_te) : t("visit.trips"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!trip) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  const title = pick(trip.title_en, trip.title_te);
  const share = [title, trip.stops.map((s, i) => `${i + 1}. ${pick(s.place.name_en, s.place.name_te)}`).join("\n"),
    trip.maps_url ?? "", thisPageLink(lang)].filter(Boolean).join("\n");
  const notes = pick(trip.notes_en ?? "", trip.notes_te);
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/visit">{t("nav.visit")}</Link> / {title}</nav>
      <p className="topic">{trip.days === 1 ? t("visit.days", { n: 1 }) : t("visit.daysN", { n: trip.days })} · {(trip.stops.length === 1 ? t("visit.stop1") : t("visit.stops", { n: trip.stops.length }))}</p>
      <h1>{title}</h1>
      <p style={{ fontSize: "1.0625rem" }}>{pick(trip.summary_en, trip.summary_te)}</p>
      <div className="btn-row" style={{ margin: "16px 0 24px" }}>
        {trip.maps_url && <a className="btn" href={trip.maps_url} target="_blank" rel="noopener noreferrer">🗺️ {t("visit.route")}</a>}
        <a className="btn btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("trip")}>{t("visit.shareTrip")}</a>
      </div>
      <ol className="trip-steps">
        <li className="trip-start"><strong>{town.name_en}</strong> <span className="te" lang="te">{town.name_te}</span></li>
        {trip.stops.map((s, i) => (
          <li key={s.place.slug}>
            {s.km_from_previous != null && <p className="trip-leg">{t(i === 0 ? "visit.legFirst" : "visit.leg", { k: roundKm(s.km_from_previous) })}</p>}
            <div className="panel">
              <h2 style={{ fontSize: "1.1875rem", margin: 0 }}><Link to={`/visit/${s.place.slug}`}>{pick(s.place.name_en, s.place.name_te)}</Link></h2>
              {s.place.summary && <p style={{ margin: "6px 0 0" }}>{s.place.summary}</p>}
              {(s.buses ?? []).map((b) => (
                <p key={b.slug} className="small" style={{ margin: "8px 0 0" }}>
                  🚌 <Link to={`/buses/${b.slug}`}>{say(`Bus to ${b.destination}`, `${b.destination_te ?? b.destination} బస్సు`, `${b.destination_te ?? b.destination} ಬಸ್`)}</Link>
                  {b.km_to_stop != null && <span className="muted"> · {say(`then about ${roundKm(b.km_to_stop)} km to get there`, `తర్వాత అక్కడికి సుమారు ${roundKm(b.km_to_stop)} కి.మీ`, `ನಂತರ ಅಲ್ಲಿಗೆ ಸುಮಾರು ${roundKm(b.km_to_stop)} ಕಿ.ಮೀ`)}</span>}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {notes && <p className="notice notice-info">{notes}</p>}
      <Suspense fallback={null}><RoadDistances places={trip.stops.map((x) => x.place.slug)} /></Suspense>
      <TripWeather slug={trip.slug} />
      {trip.total_km != null && <p className="small muted">{t("visit.totalKm", { k: roundKm(trip.total_km) })}</p>}
      <p className="small muted">{t("visit.timingsNote")}</p>
      <AdSlot placement="visit" />
      <p><Link to="/visit">← {t("visit.all")}</Link></p>
    </div>
  );
}

export { TOWN };
