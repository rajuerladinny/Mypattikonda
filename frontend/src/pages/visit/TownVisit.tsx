import "./visit.css";
import { useQuery } from "@tanstack/react-query";
import { Suspense, lazy, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, request, type OpenStatus, type Photo } from "../../api";
import { AdSlot } from "../../components/AdSlot";
import { LoadFailed } from "../../components/LoadFailed";
import { OpenBadge } from "../../components/OpenBadge";
import { Picture } from "../../components/Picture";
import { TownPageTop } from "../../components/TownPageTop";
import { useT3, type T3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useTitle } from "../../util";
import { CityDayPlan } from "../CityDayPlan";
import { TRIP_LIST } from "../trip/list";
import { GOPURAM, drawing } from "./art";
import { kmBetween } from "./km";

/* A town's "Places to visit" page: the best known place, what is close by, the ready-made trips and the places farther
   away. The server puts it together from the town's own places, trips and measured roads (backend visit_list.py), so a
   new town gets the page by itself. */

const RoadDistances = lazy(() => import("../distance/List"));

export interface VisitRow { slug: string; name_en: string; name_te: string | null; kind: string; km: number | null; road_km: number | null; lat: number | null; lon: number | null;
  photo: Photo | null; summary?: string | null; summary_te?: string | null; open?: OpenStatus }
export interface VisitTrip { slug: string; title_en: string; title_te: string | null; days: number; km: number | null; stops: { name_en: string; name_te: string | null }[] }
interface VisitPage { places: VisitRow[]; lead: string | null; best: boolean; trips: VisitTrip[] }
type Spot = { lat: number; lng: number };

const DAY_PLAN = ["hyderabad", "visakhapatnam", "vijayawada"]; // cities whose sights fit in days that you can fill yourself
const LIMITS = [40, 60, 100]; // km: "close by" reaches farther where hardly anything is close
const COUNT = ["", "One", "Two", "Three", "Four", "Five"];
const straight = (km: number) => Math.max(1, Math.round(km));
const far = (p: VisitRow) => p.road_km ?? p.km;
const bare = (name: string) => name.split(" (")[0];
const plain = (s: string) => s.toLowerCase().normalize("NFC").replace(/[\s.,'’()-]+/g, "");

const KINDS: { slug: string; name: T3; beach?: T3 }[] = [
  { slug: "temples", name: ["Temples", "దేవాలయాలు", "ದೇವಸ್ಥಾನಗಳು"] },
  { slug: "forts-heritage", name: ["Forts and heritage", "కోటలు, వారసత్వం", "ಕೋಟೆಗಳು, ಪರಂಪರೆ"] },
  { slug: "sightseeing", name: ["Museums and parks", "మ్యూజియాలు, పార్కులు", "ಮ್ಯೂಸಿಯಂ, ಉದ್ಯಾನಗಳು"], beach: ["Beaches, museums, parks", "బీచ్‌లు, మ్యూజియాలు, పార్కులు", "ಬೀಚ್, ಮ್ಯೂಸಿಯಂ, ಉದ್ಯಾನಗಳು"] },
];

export function TownVisit() {
  const { town } = useOoru();
  const { t, pick } = useLang();
  const say = useT3();
  const [term, setTerm] = useState("");
  const [kind, setKind] = useState("");
  const [me, setMe] = useState<Spot | null>(null); // only for the order of this page: never kept or sent
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const page = useQuery({ queryKey: ["visit-page"], queryFn: () => request<VisitPage>("/visit/page"), staleTime: 60_000 });
  const cards = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], enabled: DAY_PLAN.includes(town.slug),
    queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const city = town.kind === "city";
  const all = page.data?.places ?? [];
  const inside = city && all.some((p) => (far(p) ?? 99) < 10); // a city can have its sights far outside (Anantapur)
  const title = say([`Places to visit ${inside ? "in and near" : "near"} ${town.name_en}`,
    inside ? `${town.name_te}${town.name_te.endsWith("్") ? "\u200c" : ""}లో, దగ్గరలో చూడదగిన ప్రదేశాలు` : `${town.name_te} దగ్గర చూడదగిన ప్రదేశాలు`, `${town.name_te}: ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು`]);
  useTitle(title);

  const locate = () => {
    if (me) { setMe(null); return; }
    if (!navigator.geolocation) { setFailed(true); return; }
    setBusy(true); setFailed(false);
    navigator.geolocation.getCurrentPosition(({ coords }) => { setBusy(false); setMe({ lat: coords.latitude, lng: coords.longitude }); },
      () => { setBusy(false); setFailed(true); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60_000 });
  };

  const name = (p: { name_en: string; name_te: string | null }) => pick(p.name_en, p.name_te);
  const fromMe = (p: VisitRow) => (me && p.lat !== null && p.lon !== null ? kmBetween(me, { lat: p.lat, lng: p.lon }) : null);
  const distance = (p: VisitRow) => {
    if (me) {
      const km = fromMe(p);
      return km === null ? say(["Distance not measured yet", "దూరం ఇంకా కొలవలేదు", "ದೂರ ಇನ್ನೂ ಅಳೆದಿಲ್ಲ"])
        : say([`${straight(km)} km from you, straight line`, `మీ నుంచి నేరుగా ${straight(km)} కి.మీ.`, `ನಿಮ್ಮಿಂದ ನೇರವಾಗಿ ${straight(km)} ಕಿ.ಮೀ.`]);
    }
    if (p.road_km) return say([`${p.road_km} km by road`, `రోడ్డు మార్గంలో ${p.road_km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ${p.road_km} ಕಿ.ಮೀ.`]);
    if (p.km !== null) return say([`${straight(p.km)} km, straight line`, `నేరుగా ${straight(p.km)} కి.మీ.`, `ನೇರವಾಗಿ ${straight(p.km)} ಕಿ.ಮೀ.`]);
    return say(["Distance not measured yet", "దూరం ఇంకా కొలవలేదు", "ದೂರ ಇನ್ನೂ ಅಳೆದಿಲ್ಲ"]);
  };

  const [radius, setRadius] = useState(0);
  const q = plain(term);
  const listed = !!(q || kind || me || radius);
  const found = all.filter((p) => {
    if (kind && p.kind !== kind) return false;
    if (q && !plain(p.name_en + (p.name_te ?? "")).includes(q)) return false;
    const km = me ? fromMe(p) : far(p);
    return !radius || (km !== null && km <= radius);
  });
  if (me) found.sort((a, b) => (fromMe(a) ?? 1e6) - (fromMe(b) ?? 1e6));
  const lead = all.find((p) => p.slug === page.data?.lead);
  const rest = all.filter((p) => p !== lead);
  const within = (km: number) => rest.filter((p) => { const d = far(p); return d !== null && d <= km; });
  const limit = LIMITS.find((km) => within(km).length > 1) ?? 0;
  const close = within(limit), away = rest.filter((p) => !close.includes(p));
  const plan = TRIP_LIST.find((x) => x.slug === town.slug);
  const credits = [...new Set(all.filter((p) => p.photo && p !== lead).map((p) => p.photo!.credit))];
  const beaches = all.some((p) => /beach/i.test(p.name_en));

  const pic = (p: VisitRow, sizes: string): ReactNode => <span className="visit-pic">{p.photo ? <Picture photo={p.photo} sizes={sizes} alt="" /> : drawing(p)}</span>;
  const grid = (rows: VisitRow[]) => (
    <ul className="visit-grid">{rows.map((p) => (
      <li key={p.slug}><Link to={`/visit/${p.slug}`}>{pic(p, "(min-width: 900px) 225px, (min-width: 620px) 33vw, 50vw")}
        <span><b>{bare(name(p))}</b><OpenBadge status={p.open} compact /><small>{distance(p)}</small></span></Link></li>))}</ul>
  );

  return (
    <div className="visit-top">
      <TownPageTop title={title} art={GOPURAM} line={all.length === 0 ? undefined : say([`${all.length} places and how far they are`, `${all.length} ప్రదేశాలు, వాటి దూరాలు`, `${all.length} ಸ್ಥಳಗಳು, ಅವುಗಳ ದೂರ`])}>
        <div className="visit-find" role="search">
          <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} aria-label={say(["Search a place", "ప్రదేశం వెతకండి", "ಸ್ಥಳ ಹುಡುಕಿ"])} placeholder={say(["Search a place", "ప్రదేశం వెతకండి", "ಸ್ಥಳ ಹುಡುಕಿ"])} />
          <button type="button" onClick={locate} disabled={busy} aria-pressed={!!me} data-testid="visit-near-me">📍 {busy ? say(["Finding…", "చూస్తున్నాం…", "ಹುಡುಕುತ್ತಿದೆ…"]) : say(["Near me", "నా దగ్గర", "ನನ್ನ ಹತ್ತಿರ"])}</button>
        </div>
        {failed && <p className="small" role="alert">{say(["Couldn't get your location. Allow it for this site and try again.", "లొకేషన్ రాలేదు. ఈ సైట్‌కు అనుమతి ఇచ్చి మళ్లీ ప్రయత్నించండి.", "ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ಈ ಸೈಟ್‌ಗೆ ಅನುಮತಿ ನೀಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."])}</p>}
      </TownPageTop>
      <div className="wrap page-body">
        {page.isLoading && <div className="skeleton" style={{ height: 420, marginTop: 16 }} aria-hidden="true" />}
        {page.isError && !page.data && <LoadFailed again={() => void page.refetch()} />}
        {all.length > 0 && (
          <div className="visit-chips" role="group" aria-label={say(["Kind of place", "ప్రదేశం రకం", "ಸ್ಥಳದ ಬಗೆ"])}>
            <button type="button" aria-pressed={!kind} onClick={() => setKind("")}>{say(["All", "అన్నీ", "ಎಲ್ಲ"])} {all.length}</button>
            {KINDS.map((k) => ({ ...k, n: all.filter((p) => p.kind === k.slug).length })).filter((k) => k.n > 0).map((k) => (
              <button key={k.slug} type="button" aria-pressed={kind === k.slug} onClick={() => setKind(kind === k.slug ? "" : k.slug)}>{say(beaches && k.beach ? k.beach : k.name)} {k.n}</button>))}
          </div>)}

        {town.slug === "guntakal" && all.length > 0 && (
          <div className="visit-chips visit-radius" role="group" aria-label={say(["Distance", "దూరం", "ದೂರ"])}>
            {[0, 25, 50, 100].map((km) => (
              <button key={km} type="button" aria-pressed={radius === km} onClick={() => setRadius(km)}>
                {km ? say([`Within ${km} km`, `${km} కి.మీ. లోపు`, `${km} ಕಿ.ಮೀ. ಒಳಗೆ`])
                  : say(["Any distance", "ఎంత దూరమైనా", "ಯಾವುದೇ ದೂರ"])}
              </button>
            ))}
          </div>
        )}
        {listed && page.data && <section className="page-part" aria-live="polite" data-testid="visit-found">
          {found.length > 0 ? grid(found) : radius ? (
            <button className="btn btn-quiet" type="button" onClick={() => setRadius(0)}>
              {say(["No matches here. Search all distances", "ఇక్కడ లేవు. అన్ని దూరాల్లో వెతకండి", "ಇಲ್ಲಿ ಇಲ್ಲ. ಎಲ್ಲ ದೂರಗಳಲ್ಲೂ ಹುಡುಕಿ"])}
            </button>
          ) : <p>{say(["No place by that name here. Try another spelling, or tap All.", "ఆ పేరుతో ఇక్కడ ప్రదేశం లేదు. వేరే స్పెల్లింగ్ ప్రయత్నించండి, లేదా “అన్నీ” నొక్కండి.", "ಆ ಹೆಸರಿನ ಸ್ಥಳ ಇಲ್ಲಿಲ್ಲ. ಬೇರೆ ಕಾಗುಣಿತ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ “ಎಲ್ಲ” ಒತ್ತಿ."])}</p>}
        </section>}

        {!listed && lead && (
          <Link className="visit-lead" to={`/visit/${lead.slug}`} data-testid="visit-lead">
            {lead.photo && <Picture photo={lead.photo} priority sizes="(min-width: 960px) 928px, 100vw" alt="" />}
            <span>
              {page.data?.best && <span className="visit-tag">{say(["Best known", "బాగా పేరున్నది", "ಹೆಸರುವಾಸಿ"])}</span>}
              <h2>{bare(name(lead))}</h2>
              {lead.summary && <span>{pick(lead.summary, lead.summary_te)}</span>}
              <OpenBadge status={lead.open} compact />
              <span className="visit-km">{distance(lead)}</span>
              {lead.photo && <small>{t("place.photo")}: {lead.photo.credit}</small>}
            </span>
          </Link>)}
        {!listed && plan && (
          <Link className="tell-card" to={`/journey/${plan.slug}`}><span aria-hidden="true">🧳</span>
            <span><b>{say([`${COUNT[plan.days]} days in ${plan.title[0].split(" days in ")[1]}`, plan.title[1], plan.title[2]])}</b>
              <small>{say(["Your days, stops and costs, ready to change", "రోజులు, ప్రదేశాలు, ఖర్చు: మీకు తగ్గట్టు మార్చుకోండి", "ದಿನ, ಸ್ಥಳ, ಖರ್ಚು: ನಿಮಗೆ ತಕ್ಕಂತೆ ಬದಲಿಸಿ"])}</small></span><span aria-hidden="true">→</span></Link>)}
        {DAY_PLAN.includes(town.slug) && !listed && cards.data?.items.length ? <CityDayPlan key={town.slug} places={cards.data.items} /> : null}
        {!listed && close.length > 0 && <section className="page-part" aria-labelledby="close-h">
          <h2 id="close-h">{inside && limit === LIMITS[0] ? say(["In the city and close by", "నగరంలో, దగ్గరలో", "ನಗರದಲ್ಲಿ, ಹತ್ತಿರದಲ್ಲಿ"]) : say([`Within ${limit} km`, `${limit} కి.మీ. లోపు`, `${limit} ಕಿ.ಮೀ. ಒಳಗೆ`])}</h2>
          {grid(close)}
        </section>}
        {!listed && page.data && page.data.trips.length > 0 && <section className="page-part" aria-labelledby="trips-h">
          <h2 id="trips-h">{say(["Ready-made trips", "సిద్ధంగా ఉన్న యాత్రలు", "ಸಿದ್ಧ ಪ್ರವಾಸಗಳು"])}</h2>
          <p className="muted">{say(["Tap one to see the order and the distances", "ఒకటి నొక్కితే వరుస, దూరాలు కనిపిస్తాయి", "ಒಂದನ್ನು ಒತ್ತಿದರೆ ಕ್ರಮ, ದೂರ ಕಾಣುತ್ತದೆ"])}</p>
          <ul className="visit-trips">{page.data.trips.map((x) => (
            <li key={x.slug}><Link to={`/visit/trips/${x.slug}`}>
              <span className="visit-tag">{x.days === 1 ? say(["1 day", "1 రోజు", "1 ದಿನ"]) : say([`${x.days} days`, `${x.days} రోజులు`, `${x.days} ದಿನ`])}</span>
              <b>{pick(x.title_en, x.title_te)}</b><small>{x.stops.map((s) => bare(name(s))).join(" → ")}</small>
              {x.km !== null && <strong>{say([`${x.km} km by road in all`, `రోడ్డు మార్గంలో మొత్తం ${x.km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ಒಟ್ಟು ${x.km} ಕಿ.ಮೀ.`])}</strong>}
            </Link></li>))}</ul>
        </section>}
        {!listed && away.length > 0 && <section className="page-part page-dark visit-far" aria-labelledby="far-h">
          <h2 id="far-h">{say(["Worth a longer trip", "కాస్త దూరమైనా చూడదగినవి", "ಸ್ವಲ್ಪ ದೂರವಾದರೂ ನೋಡಬೇಕಾದವು"])}</h2>
          <ul>{away.map((p) => <li key={p.slug}><Link to={`/visit/${p.slug}`}>{pic(p, "70px")}<span><b>{bare(name(p))}</b><small>{distance(p)}</small></span><span aria-hidden="true">→</span></Link></li>)}</ul>
        </section>}
        <p className="page-part"><Link to="/trips">🧳 {t("nav.trips")} →</Link></p>
        <Suspense fallback={null}><RoadDistances /></Suspense>
        <AdSlot placement="visit" />
        <p className="small muted">{t("visit.timingsNote")} <Link to="/map?group=visit">{t("cat.map")}</Link> · <Link to="/events">{t("visit.events")}</Link>
          {credits.length > 0 && <><br />{t("place.photo")}: {credits.join("; ")}</>}</p>
      </div>
    </div>
  );
}
