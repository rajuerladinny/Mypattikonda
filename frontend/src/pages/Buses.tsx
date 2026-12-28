import { TripsLink } from "../components/SeasonLink";
import { TownList, TownPlaces, useOnMap } from "../components/TownPlaces";
import { KodigehalliNearby } from "../components/KodigehalliNearby";
import { CityTrip } from "../components/CityTrip";
import { useOoru } from "../ooru";
import { sources } from "../components/cityGuide";
import { useSections } from "../sections";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useMemo, useState, type JSX } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, api, request } from "../api";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";
import { ShareButton } from "../components/Share";
import { ConfirmedByResidents, StillRight } from "../components/stillRight";
import { contestDevice } from "../components/contest";

/* Buses from Pattikonda: a "next buses" board with live countdowns, and a full timetable per
   destination. Times come from the bus station board and residents, checked by editors. */

export interface Departure {
  id: number; time: string; type: string; type_en: string; type_te: string; women_free: boolean | null;
  via: string | null; service_no: string | null; days: number[]; note: string | null;
}
interface RouteRow {
  slug: string; origin: string; origin_te: string | null; destination: string; destination_te: string | null;
  boarding_point: string; operator: string; last_checked: string | null; times_source?: string | null; travel_minutes: number | null; departures: Departure[];
}
interface Board { now: string; weekday: number; routes: RouteRow[] }

interface BusStatus { left: number; late: number; cancelled: number; crowded: number; late_minutes: number | null; reports: number; last_at: string }
type StatusMap = Record<string, BusStatus>;

const LIVE_TRACK = "https://www.apsrtclivetrack.com/";
const DAY_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_TE = ["సోమ", "మంగళ", "బుధ", "గురు", "శుక్ర", "శని", "ఆది"];

/** India time now, as minutes since midnight and weekday (Monday = 0). Ticks every 30 seconds. */
function useIndiaClock() {
  const read = () => {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return { minutes: Number(get("hour")) * 60 + Number(get("minute")), weekday: DAY_EN.indexOf(get("weekday")), hhmm: `${get("hour")}:${get("minute")}` };
  };
  const [now, setNow] = useState(read);
  useEffect(() => { const t = setInterval(() => setNow(read()), 30_000); return () => clearInterval(t); }, []);
  return now;
}

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const runsOn = (d: Departure, weekday: number) => d.days.length === 0 || d.days.includes(weekday);

function useBusText() {
  const { pick, lang } = useLang();
  return {
    pick,
    inMins: (m: number) => (m <= 1 ? pick("Leaving now", "ఇప్పుడే బయలుదేరుతుంది")
      : m < 60 ? pick(`in ${m} min`, `${m} ని.లో`)
        : pick(`in ${Math.floor(m / 60)} h ${m % 60} min`, `${Math.floor(m / 60)} గం. ${m % 60} ని.లో`)),
    days: (days: number[]) => {
      if (days.length === 0 || days.length === 7) return "";
      const names = lang === "te" ? DAY_TE : DAY_EN;
      const contiguous = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
      if (contiguous && days.length > 2) return `${names[days[0]]}–${names[days[days.length - 1]]}`;
      if (days.length === 6) return pick(`except ${DAY_EN[[0, 1, 2, 3, 4, 5, 6].find((x) => !days.includes(x))!]}`, `${DAY_TE[[0, 1, 2, 3, 4, 5, 6].find((x) => !days.includes(x))!]} తప్ప`);
      return days.map((d) => names[d]).join(", ");
    },
  };
}

function TypeBadge({ d }: { d: Departure }) {
  const { pick } = useLang();
  return (
    <span className="bus-badges">
      <span className={`bus-type t-${d.type}`}>{pick(d.type_en, d.type_te)}</span>
      {d.women_free && <span className="bus-free" title={pick("Free travel for women, girls and transgender persons (Stree Shakti)", "మహిళలు, బాలికలు, ట్రాన్స్‌జెండర్లకు ఉచిత ప్రయాణం (స్త్రీ శక్తి)")}>{pick("Free for women", "మహిళలకు ఉచితం")}</span>}
    </span>
  );
}

interface TipOptions { destinations: { key: string; name_en: string; name_te: string | null }[]; needed: number }

/** "Know a bus time?" When three different people report the same place and time, it goes on the timetable by itself. */
function BusTip() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const qc = useQueryClient();
  const opts = useQuery({ queryKey: ["bus-tips"], queryFn: () => request<TipOptions>("/buses/tips"), staleTime: 30 * 60_000 });
  const [dest, setDest] = useState("");
  const [time, setTime] = useState("");
  const m = useMutation({
    mutationFn: () => request<{ reported: number; needed: number; added: { route: string; time: string } | null }>("/buses/tips",
      { body: { device: contestDevice(), destination: dest, time } }),
    onSuccess: (r) => { setTime(""); if (r.added) qc.invalidateQueries({ queryKey: ["bus-board"] }); },
  });
  const list = opts.data?.destinations ?? [];
  if (!list.length) return null;
  const r = m.data;
  return (
    <section className="panel" style={{ marginTop: 32 }} aria-labelledby="tip-h">
      <h2 id="tip-h" style={{ marginTop: 0 }}>{say("Know a bus time? Add it", "బస్సు సమయం తెలుసా? చేర్చండి", "ಬಸ್ ಸಮಯ ಗೊತ್ತೇ? ಸೇರಿಸಿ")}</h2>
      <p className="small muted">{say(`When ${opts.data?.needed ?? 3} different people report the same bus, it goes on the timetable by itself, marked "reported by residents".`,
        `${opts.data?.needed ?? 3} మంది వేర్వేరుగా ఒకే బస్సు గురించి చెబితే, అది "నివాసితులు తెలిపినది" అని గుర్తుతో టైమ్‌టేబుల్‌లో తనంతట తానే చేరుతుంది.`,
        `${opts.data?.needed ?? 3} ಜನ ಬೇರೆ ಬೇರೆಯಾಗಿ ಒಂದೇ ಬಸ್ ಬಗ್ಗೆ ತಿಳಿಸಿದರೆ, ಅದು "ನಿವಾಸಿಗಳು ತಿಳಿಸಿದ್ದು" ಎಂಬ ಗುರುತಿನೊಂದಿಗೆ ವೇಳಾಪಟ್ಟಿಗೆ ತಾನಾಗಿಯೇ ಸೇರುತ್ತದೆ.`)}</p>
      <form className="bus-tip-form" onSubmit={(e) => { e.preventDefault(); if (dest && time) m.mutate(); }}>
        <div><label htmlFor="tip-d">{say("Bus to", "ఎక్కడికి", "ಎಲ್ಲಿಗೆ")}</label>
          <select id="tip-d" className="input" required value={dest} onChange={(e) => setDest(e.target.value)}>
            <option value="">{say("Choose a place", "స్థలం ఎంచుకోండి", "ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ")}</option>
            {list.map((d) => <option key={d.key} value={d.key}>{pick(d.name_en, d.name_te)}</option>)}
          </select></div>
        <div><label htmlFor="tip-t">{say("Leaves at", "బయలుదేరే సమయం", "ಹೊರಡುವ ಸಮಯ")}</label>
          <input id="tip-t" className="input" type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></div>
        <div><button className="btn" disabled={m.isPending}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button></div>
      </form>
      {r && (
        <p className="notice notice-info" role="status" style={{ marginTop: 12 }}>
          {r.added ? say(`Added to the timetable: ${r.added.time}. Thank you!`, `టైమ్‌టేబుల్‌లో చేరింది: ${r.added.time}. ధన్యవాదాలు!`, `ವೇಳಾಪಟ್ಟಿಗೆ ಸೇರಿದೆ: ${r.added.time}. ಧನ್ಯವಾದ!`)
            : say(`Thank you! ${r.reported} of ${r.reported + r.needed} reports so far.`, `ధన్యవాదాలు! ఇప్పటివరకు ${r.reported + r.needed}లో ${r.reported} మంది తెలిపారు.`, `ಧನ್ಯವಾದ! ಇದುವರೆಗೆ ${r.reported + r.needed}ರಲ್ಲಿ ${r.reported} ಜನ ತಿಳಿಸಿದ್ದಾರೆ.`)}
        </p>
      )}
      {m.isError && <p className="small" role="alert">{(m.error as Error).message}</p>}
    </section>
  );
}

const StationToBusStand = lazy(() => import("./distance/List").then((m) => ({ default: m.StationToBusStand })));
const MetroFares = lazy(() => import("../components/MetroFares"));

export function Buses() {
  const { town } = useOoru();
  const [params] = useSearchParams();
  if (town.slug === "bengaluru" && params.get("mode") === "metro") return <Suspense fallback={<div className="wrap skeleton min-h-96" aria-busy="true" />}><MetroFares /></Suspense>;
  return <BusBoard />;
}

function BusBoard() {
  const { t, lang } = useLang();
  const { town } = useOoru();
  const { has, data: counts } = useSections();
  const onMap = useOnMap(); // the stands and stations on the town's map
  const noTimes = onMap && counts?.bus_times === 0;
  const city = town.slug === "bengaluru";
  const kn = lang === "kn";
  const { pick, inMins } = useBusText();
  const title = noTimes ? pick("Bus stands and railway stations in {town}", "{townTe}: బస్టాండ్లు, రైల్వే స్టేషన్లు") : t("bus.title");
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const to = sp.get("to");
  const [showAll, setShowAll] = useState(false);
  const clock = useIndiaClock();
  const q = useQuery({ queryKey: ["bus-board"], queryFn: () => request<Board>("/buses/board"), refetchInterval: 10 * 60_000 });
  const routes = q.data?.routes ?? [];

  const upcoming = useMemo(() => routes
    .filter((r) => !to || r.slug === to)
    .flatMap((r) => r.departures.filter((d) => runsOn(d, clock.weekday) && mins(d.time) >= clock.minutes - 60).map((d) => ({ r, d })))
    .sort((a, b) => mins(a.d.time) - mins(b.d.time)), [routes, to, clock]);
  const status = useBusStatus();
  const justLeft = upcoming.filter(({ d }) => mins(d.time) < clock.minutes - 1);
  const ahead = upcoming.filter(({ d }) => mins(d.time) >= clock.minutes - 1);
  const firstTomorrow = useMemo(() => {
    const tomorrow = (clock.weekday + 1) % 7;
    return routes.filter((r) => !to || r.slug === to)
      .flatMap((r) => r.departures.filter((d) => runsOn(d, tomorrow)).map((d) => ({ r, d })))
      .sort((a, b) => mins(a.d.time) - mins(b.d.time))[0];
  }, [routes, to, clock]);
  const telling = sp.has("tell"); // from the notice at the bus stand: the form comes first
  const hasTimes = routes.some((r) => r.departures.length > 0);
  const shown = showAll ? ahead : ahead.slice(0, 10);
  const selected = routes.find((r) => r.slug === to);

  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.buses")}</nav>
      <div className="section-head" style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>🚌 {title}</h1>
        <span className="bus-clock" aria-label={pick("Time now", "ఇప్పటి సమయం")}>🕒 {clock.hhmm}</span>
      </div>
      {telling && <div style={{ marginBottom: 24 }}><BusTip /></div>}
      {city && <><Link className="btn btn-secondary mb-3" to="/buses?mode=metro">🚇 {kn ? "ಮೆಟ್ರೋ ದರಗಳು" : "Metro fares"} →</Link><CityTrip /></>}
      {city ? <section className="panel panel-mist mb-4">
        <h2>{kn ? "ನಗರ ಮತ್ತು ವಿಮಾನ ನಿಲ್ದಾಣದ ಬಸ್ಸುಗಳು" : "City and airport buses"}</h2>
        <p>{kn ? "ಮಾರ್ಗ ಮತ್ತು ಸಮಯವನ್ನು ಪ್ರಯಾಣಕ್ಕೂ ಮೊದಲು ಬಿಎಂಟಿಸಿ ಆ್ಯಪ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ." : "Check routes and timings with BMTC before you travel. This board shows community timetables. For live updates, open Namma BMTC."}</p>
        <div className="btn-row">
          <a className="btn" href={sources.bus}>Namma BMTC ↗</a>
          {has("/metro") ? <Link className="btn btn-secondary" to="/metro">{t("nav.metro")}</Link>
            : <a className="btn btn-secondary" href={sources.metro}>BMRCL ↗</a>}
          <Link to="/notices?kind=road">{kn ? "ಸಂಚಾರ ಸೂಚನೆಗಳು" : "Traffic notices"}</Link>
        </div>
      </section> : noTimes ? <p className="muted" style={{ marginTop: 0 }}>{pick("Bus times from {town} are not added yet. These are the stands, stops and stations on the map.",
        "{townTe} నుండి బస్సు సమయాలు ఇంకా చేర్చలేదు. మ్యాప్‌లో ఉన్న బస్టాండ్లు, స్టాపులు, స్టేషన్లు ఇవి.")}</p> : <>
      <p className="muted" style={{ marginTop: 0 }}>{pick("Departures from {town} bus station. Pick where you're going.", "{townTe} బస్ స్టేషన్ నుండి బయలుదేరే బస్సులు. ఎక్కడికి వెళ్తున్నారో ఎంచుకోండి.")}</p>
      <p><Link to="/journey" className="btn btn-secondary">🧭 {pick("Plan a journey with changes (bus and train)", "మార్పులతో ప్రయాణం ప్లాన్ (బస్సు, రైలు)")}</Link></p>

      </>}

      {routes.length > 0 && !noTimes && (
        <div className="seg bus-dest" role="group" aria-label={t("bus.where")}>
          <button type="button" aria-pressed={!to} onClick={() => { setSp({}); setShowAll(false); }}>{pick("All", "అన్నీ")}</button>
          {routes.map((r) => (
            <button key={r.slug} type="button" aria-pressed={to === r.slug} onClick={() => { setSp({ to: r.slug }); setShowAll(false); }}>{pick(r.destination, r.destination_te)}</button>
          ))}
        </div>
      )}

      {q.isLoading && !noTimes && <div className="skeleton" style={{ height: 280, marginTop: 16 }} aria-hidden="true" />}

      {q.data && !noTimes && (!city || routes.length > 0) && (
        <section className="panel bus-board" aria-labelledby="next-h">
          <div className="live-head">
            <h2 id="next-h">{selected ? pick(`Next buses to ${selected.destination}`, `${selected.destination_te ?? selected.destination}కు తదుపరి బస్సులు`) : pick("Next buses", "తదుపరి బస్సులు")}</h2>
            {selected && <Link to={`/buses/${selected.slug}`} className="small">{pick("Full timetable", "పూర్తి టైమ్‌టేబుల్")} →</Link>}
          </div>
          {justLeft.length > 0 && (
            <details className="bus-recent">
              <summary>{pick(`Left in the last hour (${justLeft.length}) — on the bus? Tell others`, `గత గంటలో వెళ్లినవి (${justLeft.length}) — బస్సులో ఉన్నారా? ఇతరులకు చెప్పండి`)}</summary>
              <ol className="bus-list">
                {justLeft.map(({ r, d }) => (
                  <li key={`${r.slug}-${d.id}`} className="gone">
                    <span className="bus-time">{d.time}</span>
                    <span className="bus-main">
                      <Link to={`/buses/${r.slug}`} className="bus-dest-name">{pick(r.destination, r.destination_te)}</Link>
                      <BusLive d={d} status={status.data?.[String(d.id)]} clock={clock.minutes} travel={r.travel_minutes} />
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          )}
          {ahead.length > 0 ? (
            <ol className="bus-list">
              {shown.map(({ r, d }, i) => {
                const left = mins(d.time) - clock.minutes;
                return (
                  <li key={`${r.slug}-${d.id}-${i}`} className={i === 0 ? "is-next" : undefined}>
                    <span className="bus-time">{d.time}</span>
                    <span className="bus-main">
                      <Link to={`/buses/${r.slug}`} className="bus-dest-name">{pick(r.destination, r.destination_te)}</Link>
                      {d.via && <span className="small muted"> · {pick("via", "మీదుగా")} {d.via}</span>}
                      <TypeBadge d={d} />
                    </span>
                    <span className={`bus-left${left <= 15 ? " soon" : ""}`}>{inMins(left)}</span>
                    <BusLive d={d} status={status.data?.[String(d.id)]} clock={clock.minutes} travel={r.travel_minutes} />
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="bus-empty">
              {hasTimes && firstTomorrow ? (
                <p>{pick("No more buses today.", "ఈరోజు ఇక బస్సులు లేవు.")} <strong>{pick("First tomorrow", "రేపు మొదటిది")}: {firstTomorrow.d.time}</strong> {pick("to", "→")} {pick(firstTomorrow.r.destination, firstTomorrow.r.destination_te)}</p>
              ) : (
                <p>{pick("We're still collecting the timings for this route. If you know a departure time, please tell us — it helps everyone.",
                  "ఈ మార్గం సమయాలను ఇంకా సేకరిస్తున్నాం. మీకు ఏదైనా బస్సు సమయం తెలిస్తే చెప్పండి — అందరికీ ఉపయోగం.")}</p>
              )}
              {selected && <Link className="btn btn-secondary" to={`/buses/${selected.slug}#report`}>{pick("Report a bus time", "బస్సు సమయం తెలపండి")}</Link>}
            </div>
          )}
          {ahead.length > shown.length && (
            <button type="button" className="btn btn-quiet live-more" onClick={() => setShowAll(true)}>{pick(`Show all ${ahead.length} today`, `ఈరోజు మొత్తం ${ahead.length} చూపించు`)}</button>
          )}
        </section>
      )}

      {(noTimes || !q.isLoading) && <div className="my-5 max-w-md"><TripsLink on="buses" /></div>}
      {onMap && (noTimes || !q.isLoading) && <TownPlaces more={false}>{(start) => <TownList start={start} category="transport-stops" />}</TownPlaces>}

      {routes.length > 0 && !to && (
        <section style={{ marginTop: 32 }} aria-labelledby="dest-h">
          <h2 id="dest-h">{pick("Destinations", "గమ్యస్థానాలు")}</h2>
          <ul className="cards-grid grid-3 bus-cards">
            {routes.map((r) => {
              const today = r.departures.filter((d) => runsOn(d, clock.weekday));
              const next = today.find((d) => mins(d.time) >= clock.minutes - 1);
              return (
                <li key={r.slug}>
                  <Link to={`/buses/${r.slug}`} className="panel bus-card">
                    <strong className="bus-card-dest">{pick(r.destination, r.destination_te)}</strong>
                    {r.departures.length === 0 ? <span className="small muted">{pick("Timings being collected", "సమయాలు సేకరిస్తున్నాం")}</span>
                      : next ? <span>{pick("Next", "తదుపరి")} <strong>{next.time}</strong> · <span className="small muted">{pick(`${today.length} buses today`, `ఈరోజు ${today.length} బస్సులు`)}</span></span>
                        : <span className="small muted">{pick("No more today", "ఈరోజు ఇక లేవు")}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* After the timetable has loaded, so it doesn't push these down when it arrives. */}
      {!q.isLoading && <><Suspense fallback={null}><StationToBusStand /></Suspense>{!telling && <BusTip />}<BusNotes /></>}
      {q.data && routes.length === 0 && !onMap && <p className="muted">{t("bus.none")}</p>}
      <KodigehalliNearby category="transport-stops" en="Bus stops and Metro stations near Kodigehalli" kn="ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಬಸ್ ನಿಲ್ದಾಣಗಳು, ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು"
        note={["Stops only; BMTC route numbers and timings are not added yet.", "ನಿಲ್ದಾಣಗಳು ಮಾತ್ರ; BMTC ಮಾರ್ಗ ಸಂಖ್ಯೆ ಮತ್ತು ಸಮಯ ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ."]} />
    </div>
  );
}

/** Today's passenger reports, refreshed every minute. */
function useBusStatus() {
  return useQuery({ queryKey: ["bus-status"], queryFn: () => request<StatusMap>("/buses/status"), refetchInterval: 60_000 });
}

const hm = (m: number) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, "0")}:${String(((m % 60) + 60) % 60).padStart(2, "0")}`;
const REPORTED_KEY = "ptk-bus-reported";

/** What passengers say about this bus today, its likely arrival, and one-tap buttons to tell others.
 *  Buttons show from 45 minutes before it leaves until 6 hours after (the same window the server accepts). */
export function BusLive({ d, status, clock, travel }: { d: Departure; status?: BusStatus; clock: number; travel?: number | null }) {
  const { pick } = useLang();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<string | null>(() => {
    try { return (JSON.parse(localStorage.getItem(REPORTED_KEY) ?? "{}") as Record<string, string>)[`${new Date().toDateString()}:${d.id}`] ?? null; } catch { return null; }
  });
  const m = useMutation({
    mutationFn: (b: { status: string; late_minutes?: number }) => request<StatusMap>("/buses/status", { body: { departure_id: d.id, ...b } }),
    onSuccess: (data, b) => {
      qc.setQueryData(["bus-status"], data);
      setOpen(false);
      const label = b.status === "late" ? `late:${b.late_minutes}` : b.status;
      setMine(label);
      try {
        const all = JSON.parse(localStorage.getItem(REPORTED_KEY) ?? "{}") as Record<string, string>;
        const today = new Date().toDateString();
        const kept = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(today)));
        localStorage.setItem(REPORTED_KEY, JSON.stringify({ ...kept, [`${today}:${d.id}`]: label }));
      } catch { /* private mode */ }
    },
  });
  const delta = clock - mins(d.time);
  const reportable = delta >= -45 && delta <= 360;
  const s = status;
  const delay = s && s.late >= 1 ? s.late_minutes ?? 0 : 0;
  const cancelled = !!s && s.cancelled > 0 && s.cancelled >= s.left;
  const arrive = travel && !cancelled ? hm(mins(d.time) + delay + travel) : null;

  const chips: JSX.Element[] = [];
  if (s) {
    if (cancelled) chips.push(<span key="c" className="bus-chip bad">⛔ {pick(`May be cancelled (${s.cancelled})`, `రద్దు కావచ్చు (${s.cancelled})`)}</span>);
    else if (s.late > 0) chips.push(<span key="l" className="bus-chip warn">⏱ {s.late_minutes ? pick(`~${s.late_minutes} min late`, `~${s.late_minutes} ని. ఆలస్యం`) : pick("Running late", "ఆలస్యం")} ({s.late})</span>);
    if (!cancelled && s.left > 0) chips.push(<span key="g" className="bus-chip ok">✅ {pick(`Left (${s.left})`, `బయలుదేరింది (${s.left})`)}</span>);
    if (s.crowded > 0) chips.push(<span key="r" className="bus-chip">👥 {pick("Crowded", "రద్దీ")}</span>);
  }
  if (!reportable && chips.length === 0 && !arrive) return null;
  const opts: [string, string, string, { status: string; late_minutes?: number }][] = [
    ["left", "✅ Left on time", "✅ సమయానికి బయలుదేరింది", { status: "left" }],
    ["late:10", "⏱ 10 min late", "⏱ 10 ని. ఆలస్యం", { status: "late", late_minutes: 10 }],
    ["late:20", "⏱ 20 min late", "⏱ 20 ని. ఆలస్యం", { status: "late", late_minutes: 20 }],
    ["late:30", "⏱ 30+ min late", "⏱ 30+ ని. ఆలస్యం", { status: "late", late_minutes: 30 }],
    ["cancelled", "⛔ Didn't come", "⛔ రాలేదు", { status: "cancelled" }],
    ["crowded", "👥 Crowded", "👥 రద్దీగా ఉంది", { status: "crowded" }],
  ];
  return (
    <span className="bus-live">
      {chips}
      {arrive && <span className="bus-chip soft">🏁 {pick(`Reaches ~${arrive}`, `~${arrive}కు చేరుతుంది`)}</span>}
      {reportable && (mine
        ? <span className="small muted">{pick("Thanks for telling others", "ఇతరులకు చెప్పినందుకు ధన్యవాదాలు")} · <button type="button" className="linkish" onClick={() => setOpen(!open)}>{pick("change", "మార్చు")}</button></span>
        : <button type="button" className="bus-tell" aria-expanded={open} onClick={() => setOpen(!open)}>📣 {pick("At the stop? Tell others", "స్టాప్‌లో ఉన్నారా? చెప్పండి")}</button>)}
      {open && (
        <span className="bus-tell-opts" role="group" aria-label={pick("What's happening with this bus?", "ఈ బస్సు పరిస్థితి ఏమిటి?")}>
          {opts.map(([k, en, te, b]) => (
            <button key={k} type="button" aria-pressed={mine === k} disabled={m.isPending} onClick={() => m.mutate(b)}>{pick(en, te)}</button>
          ))}
          {m.isError && <span className="error small" role="alert">{m.error.message}</span>}
        </span>
      )}
    </span>
  );
}

/** Where the times were read. Nothing when it was not recorded. */
function TimesFrom({ source }: { source?: string | null }) {
  const { pick, lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const text = source === "board" ? say("From the timetable board at the bus stand", "బస్టాండ్‌లోని టైమ్‌టేబుల్ బోర్డు నుండి", "ಬಸ್ ನಿಲ್ದಾಣದ ವೇಳಾಪಟ್ಟಿ ಫಲಕದಿಂದ")
    : source === "counter" ? say("From the enquiry counter at the bus stand", "బస్టాండ్ విచారణ కౌంటర్ నుండి", "ಬಸ್ ನಿಲ್ದಾಣದ ವಿಚಾರಣಾ ಕೌಂಟರ್‌ನಿಂದ")
      : source === "operator" ? say("From the bus operator", "బస్సు సంస్థ నుండి", "ಬಸ್ ಸಂಸ್ಥೆಯಿಂದ") : null;
  return text ? <p className="small muted" data-testid="times-from" style={{ marginTop: 0 }}>{text}</p> : null;
}

function BusNotes() {
  const { pick, lang } = useLang();
  const { town, ready } = useOoru();
  if (!ready) return null;
  if (town.state !== "Andhra Pradesh") return <p className="small muted">
    {lang === "kn" ? "ಪ್ರಯಾಣಕ್ಕೂ ಮೊದಲು ಬಸ್ ಸಮಯವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ." : "Confirm timings with the operator before travelling."}
  </p>;
  return (
    <div className="panel panel-mist small" style={{ marginTop: 24 }}>
      <p style={{ marginTop: 0 }}>ℹ️ {pick("Timings come from the bus station timetable and from residents (three people must report the same bus before it is added). Buses can run late or be cancelled — when in doubt, ask at the enquiry counter.",
        "సమయాలు బస్ స్టేషన్ టైమ్‌టేబుల్ నుండి, ప్రజల నుండి వచ్చినవి (ఒకే బస్సు గురించి ముగ్గురు చెప్పిన తర్వాతే చేరుస్తాం). బస్సులు ఆలస్యం కావచ్చు, రద్దు కావచ్చు — సందేహం ఉంటే ఎంక్వైరీ కౌంటర్‌లో అడగండి.")}</p>
      <p>👩 {pick("Free for women: Palle Velugu, Ultra Palle Velugu and Express buses are free for girls, women and transgender persons living in Andhra Pradesh (Stree Shakti). Show a photo ID.",
        "మహిళలకు ఉచితం: పల్లె వెలుగు, అల్ట్రా పల్లె వెలుగు, ఎక్స్‌ప్రెస్ బస్సుల్లో ఆంధ్రప్రదేశ్ బాలికలు, మహిళలు, ట్రాన్స్‌జెండర్లకు ఉచితం (స్త్రీ శక్తి). ఫోటో గుర్తింపు కార్డు చూపించండి.")} <Link to="/schemes/stree-shakti-free-bus">{pick("Details", "వివరాలు")}</Link></p>
      <p style={{ marginBottom: 0 }}>📍 {pick("Where is my bus? Use APSRTC's official Live Track with the bus service number.", "నా బస్సు ఎక్కడుంది? సర్వీస్ నంబర్‌తో APSRTC అధికారిక లైవ్ ట్రాక్ వాడండి.")} <a href={LIVE_TRACK} target="_blank" rel="noopener noreferrer">APSRTC Live Track ↗</a></p>
    </div>
  );
}

const PERIODS: [number, number, string, string][] = [
  [0, 360, "Early morning", "తెల్లవారుజాము"], [360, 720, "Morning", "ఉదయం"], [720, 1020, "Afternoon", "మధ్యాహ్నం"],
  [1020, 1260, "Evening", "సాయంత్రం"], [1260, 1440, "Night", "రాత్రి"],
];

export function BusRoutePage() {
  const { slug } = useParams();
  const { t, lang, locale } = useLang();
  const { pick, inMins, days } = useBusText();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const clock = useIndiaClock();
  const r = useQuery({ queryKey: ["bus-route", slug], queryFn: () => api.busRoute(slug!), retry: unlessMissing });
  const status = useBusStatus();
  const dest = r.data ? pick(r.data.destination, r.data.destination_te) : "";
  const origin = r.data ? pick(r.data.origin, r.data.origin_te) : "";
  useTitle(r.data ? t("bus.to", { a: origin, b: dest }) : t("cat.buses"));
  if (r.error instanceof ApiError && r.error.status === 404) return <NotFound />;
  if (r.isError && !r.data) return <LoadFailed again={() => void r.refetch()} />;
  if (!r.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 240, marginTop: 48 }} /></div>;
  const route = r.data;
  const deps = (route.departures ?? []) as Departure[];
  const next = deps.find((d) => runsOn(d, clock.weekday) && mins(d.time) >= clock.minutes - 1);
  const travel = (route as { travel_minutes?: number | null }).travel_minutes ?? null;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/buses">{t("cat.buses")}</Link> / {dest}</nav>
      <h1>{t("bus.to", { a: origin, b: dest })}</h1>
      {lang === "en" && route.destination_te && <p className="te" lang="te" style={{ fontSize: "1.25rem", marginTop: -8 }}>{route.destination_te}</p>}

      {next && (
        <div className="bus-next-hero">
          <span className="small">{pick("Next bus", "తదుపరి బస్సు")}</span>
          <span className="bus-next-time">{next.time}</span>
          <span className="bus-left soon">{inMins(mins(next.time) - clock.minutes)}</span>
          <TypeBadge d={next} />
          {next.via && <span className="small">{pick("via", "మీదుగా")} {next.via}</span>}
          {travel ? <span className="small">🏁 {pick(`Reaches ${dest} ~${hm(mins(next.time) + travel)}`, `${dest}కు ~${hm(mins(next.time) + travel)}కు`)}</span> : null}
        </div>
      )}

      <section className="panel" aria-labelledby="tt-h">
        <div className="live-head">
          <h2 id="tt-h">{pick("Timetable", "టైమ్‌టేబుల్")}</h2>
          {route.last_checked && <span className="small muted">{t("bus.lastChecked", { d: formatDate(route.last_checked, locale) })}
            {route.confirmed_by_residents && <> · <ConfirmedByResidents /></>}</span>}
        </div>
        {deps.length > 0 && <TimesFrom source={(route as { times_source?: string | null }).times_source} />}
        {deps.length === 0 ? (
          <p>{pick("We're still collecting the timings for this route. If you take this bus, tell us the time below — it helps everyone.",
            "ఈ మార్గం సమయాలను ఇంకా సేకరిస్తున్నాం. మీరు ఈ బస్సు ఎక్కుతుంటే, క్రింద సమయం చెప్పండి — అందరికీ ఉపయోగం.")}</p>
        ) : PERIODS.map(([from, to, en, te]) => {
          const rows = deps.filter((d) => mins(d.time) >= from && mins(d.time) < to);
          if (rows.length === 0) return null;
          return (
            <div key={en} className="tt-group">
              <h3>{pick(en, te)}</h3>
              <ul className="tt-list">
                {rows.map((d, i) => {
                  const today = runsOn(d, clock.weekday);
                  const gone = today && mins(d.time) < clock.minutes - 1;
                  return (
                    <li key={`${d.time}-${i}`} className={`${!today ? "not-today" : ""}${gone ? " gone" : ""}${d === next ? " is-next" : ""}`}>
                      <span className="bus-time">{d.time}</span>
                      <span className="bus-main">
                        <TypeBadge d={d} />
                        {d.via && <span className="small">{pick("via", "మీదుగా")} {d.via}</span>}
                        {days(d.days) && <span className="small muted">{days(d.days)}{!today && ` · ${pick("not today", "ఈరోజు లేదు")}`}</span>}
                        {d.note && <span className="small muted">{d.note}</span>}
                        {today && <BusLive d={d} status={status.data?.[String(d.id)]} clock={clock.minutes} travel={travel} />}
                      </span>
                      {d.service_no && <span className="small muted bus-svc">#{d.service_no}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      <div className="panel" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.125rem" }}>{t("bus.board")}</h2>
        <p style={{ margin: 0 }}><strong>{route.boarding_point}</strong></p>
        {route.boarding_notes && <p style={{ margin: "8px 0 0" }}>{route.boarding_notes}</p>}
        <p className="muted small" style={{ margin: "8px 0 0" }}>{t("bus.operator")}: {route.operator}</p>
        {route.booking_url && <p style={{ margin: "12px 0 0" }}><a className="btn btn-secondary" href={route.booking_url} target="_blank" rel="noopener noreferrer">{pick("Book a reserved seat (express and long-distance)", "రిజర్వ్ సీటు బుక్ చేయండి (ఎక్స్‌ప్రెస్, దూర ప్రయాణాలు)")} ↗</a></p>}
      </div>

      <div className="btn-row" style={{ marginTop: 16 }}>
        <ShareButton small={false} card="bus" text={pick(`🚌 {town} → ${route.destination} bus timings`, `🚌 {townTe} → ${route.destination_te ?? route.destination} బస్సు సమయాలు`)} />
      </div>
      {deps.length > 0 && (
        <StillRight path={`/buses/${encodeURIComponent(route.slug)}/confirm`} storeKey={`bus:${route.slug}`} show={!!route.ask_confirm}
          question={say("Are these bus times still right?", "ఈ బస్సు సమయాలు ఇంకా సరైనవేనా?", "ಈ ಬಸ್ ಸಮಯಗಳು ಇನ್ನೂ ಸರಿಯೇ?")}
          hint={say("If you took this bus recently, tell your neighbours.", "ఈమధ్య ఈ బస్సు ఎక్కితే, పొరుగువారికి చెప్పండి.", "ಇತ್ತೀಚೆಗೆ ಈ ಬಸ್ ಹತ್ತಿದ್ದರೆ, ನೆರೆಹೊರೆಯವರಿಗೆ ತಿಳಿಸಿ.")}
          wrong={<a className="btn btn-quiet" href="#report">✏️ {say("A time changed", "ఒక సమయం మారింది", "ಒಂದು ಸಮಯ ಬದಲಾಗಿದೆ")}</a>} />
      )}
      <ReportTiming slug={route.slug} />
      <BusNotes />
    </div>
  );
}

function ReportTiming({ slug }: { slug: string }) {
  const { pick } = useLang();
  const [f, setF] = useState({ time: "", message: "", contact: "", website: "" });
  const m = useMutation({ mutationFn: () => request<{ reference: string }>(`/buses/${slug}/report`, { body: { ...f, time: f.time || null, contact: f.contact || null, website: f.website || null } }) });
  return (
    <section className="panel" id="report" style={{ marginTop: 16 }} aria-labelledby="rep-h">
      <h2 id="rep-h" style={{ fontSize: "1.125rem" }}>🕑 {pick("Know a bus time? Tell us", "బస్సు సమయం తెలుసా? మాకు చెప్పండి")}</h2>
      {m.isSuccess ? <p className="success" role="status">{pick("Thank you! An editor will check and update the timetable.", "ధన్యవాదాలు! ఎడిటర్ పరిశీలించి టైమ్‌టేబుల్ మారుస్తారు.")}</p> : (
        <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <div className="field"><label htmlFor="rt-time">{pick("Time", "సమయం")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
            <input id="rt-time" className="input" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} style={{ maxWidth: 200 }} /></div>
          <div className="field"><label htmlFor="rt-msg">{pick("What should we know?", "మాకు ఏమి తెలియాలి?")}</label>
            <textarea id="rt-msg" required minLength={5} maxLength={600} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}
              placeholder={pick("e.g. Palle Velugu to Gooty leaves at 7:15 every day, via Tuggali", "ఉదా: గుత్తికి పల్లె వెలుగు రోజూ 7:15కు, తుగ్గలి మీదుగా")} /></div>
          <div className="field"><label htmlFor="rt-c">{pick("Your phone (only if we may call to check)", "మీ ఫోన్ (నిర్ధారణకు ఫోన్ చేయవచ్చంటేనే)")}</label>
            <input id="rt-c" className="input" type="tel" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></div>
          <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
          {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
          <div><button className="btn" disabled={m.isPending}>{pick("Send", "పంపండి")}</button></div>
        </form>
      )}
    </section>
  );
}
