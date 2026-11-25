import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, api, request } from "../api";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";
import { NotFound } from "./NotFound";
import { ShareButton } from "../components/Share";

/* Buses from Pattikonda: a "next buses" board with live countdowns, and a full timetable per
   destination. Times come from the bus station board and residents, checked by editors. */

export interface Departure {
  time: string; type: string; type_en: string; type_te: string; women_free: boolean | null;
  via: string | null; service_no: string | null; days: number[]; note: string | null;
}
interface RouteRow {
  slug: string; origin: string; origin_te: string | null; destination: string; destination_te: string | null;
  boarding_point: string; operator: string; last_checked: string | null; departures: Departure[];
}
interface Board { now: string; weekday: number; routes: RouteRow[] }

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

export function Buses() {
  const { t } = useLang();
  const { pick, inMins } = useBusText();
  useTitle(t("bus.title"));
  const [sp, setSp] = useSearchParams();
  const to = sp.get("to");
  const [showAll, setShowAll] = useState(false);
  const clock = useIndiaClock();
  const q = useQuery({ queryKey: ["bus-board"], queryFn: () => request<Board>("/buses/board"), refetchInterval: 10 * 60_000 });
  const routes = q.data?.routes ?? [];

  const upcoming = useMemo(() => routes
    .filter((r) => !to || r.slug === to)
    .flatMap((r) => r.departures.filter((d) => runsOn(d, clock.weekday) && mins(d.time) >= clock.minutes - 1).map((d) => ({ r, d })))
    .sort((a, b) => mins(a.d.time) - mins(b.d.time)), [routes, to, clock]);
  const firstTomorrow = useMemo(() => {
    const tomorrow = (clock.weekday + 1) % 7;
    return routes.filter((r) => !to || r.slug === to)
      .flatMap((r) => r.departures.filter((d) => runsOn(d, tomorrow)).map((d) => ({ r, d })))
      .sort((a, b) => mins(a.d.time) - mins(b.d.time))[0];
  }, [routes, to, clock]);
  const hasTimes = routes.some((r) => r.departures.length > 0);
  const shown = showAll ? upcoming : upcoming.slice(0, 10);
  const selected = routes.find((r) => r.slug === to);

  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.buses")}</nav>
      <div className="section-head" style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>🚌 {t("bus.title")}</h1>
        <span className="bus-clock" aria-label={pick("Time now", "ఇప్పటి సమయం")}>🕒 {clock.hhmm}</span>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>{pick("Departures from Pattikonda bus station. Pick where you're going.", "పత్తికొండ బస్ స్టేషన్ నుండి బయలుదేరే బస్సులు. ఎక్కడికి వెళ్తున్నారో ఎంచుకోండి.")}</p>

      {routes.length > 0 && (
        <div className="seg bus-dest" role="group" aria-label={t("bus.where")}>
          <button type="button" aria-pressed={!to} onClick={() => { setSp({}); setShowAll(false); }}>{pick("All", "అన్నీ")}</button>
          {routes.map((r) => (
            <button key={r.slug} type="button" aria-pressed={to === r.slug} onClick={() => { setSp({ to: r.slug }); setShowAll(false); }}>{pick(r.destination, r.destination_te)}</button>
          ))}
        </div>
      )}

      {q.isLoading && <div className="skeleton" style={{ height: 280, marginTop: 16 }} aria-hidden="true" />}

      {q.data && (
        <section className="panel bus-board" aria-labelledby="next-h">
          <div className="live-head">
            <h2 id="next-h">{selected ? pick(`Next buses to ${selected.destination}`, `${selected.destination_te ?? selected.destination}కు తదుపరి బస్సులు`) : pick("Next buses", "తదుపరి బస్సులు")}</h2>
            {selected && <Link to={`/buses/${selected.slug}`} className="small">{pick("Full timetable", "పూర్తి టైమ్‌టేబుల్")} →</Link>}
          </div>
          {upcoming.length > 0 ? (
            <ol className="bus-list">
              {shown.map(({ r, d }, i) => {
                const left = mins(d.time) - clock.minutes;
                return (
                  <li key={`${r.slug}-${d.time}-${i}`} className={i === 0 ? "is-next" : undefined}>
                    <span className="bus-time">{d.time}</span>
                    <span className="bus-main">
                      <Link to={`/buses/${r.slug}`} className="bus-dest-name">{pick(r.destination, r.destination_te)}</Link>
                      {d.via && <span className="small muted"> · {pick("via", "మీదుగా")} {d.via}</span>}
                      <TypeBadge d={d} />
                    </span>
                    <span className={`bus-left${left <= 15 ? " soon" : ""}`}>{inMins(left)}</span>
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
          {upcoming.length > shown.length && (
            <button type="button" className="btn btn-quiet live-more" onClick={() => setShowAll(true)}>{pick(`Show all ${upcoming.length} today`, `ఈరోజు మొత్తం ${upcoming.length} చూపించు`)}</button>
          )}
        </section>
      )}

      {routes.length > 0 && !to && (
        <section style={{ marginTop: 32 }} aria-labelledby="dest-h">
          <h2 id="dest-h">{pick("Destinations", "గమ్యస్థానాలు")}</h2>
          <ul className="grid grid-3 bus-cards">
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

      <BusNotes />
      {q.data && routes.length === 0 && <p className="muted">{t("bus.none")}</p>}
    </div>
  );
}

function BusNotes() {
  const { pick } = useLang();
  return (
    <div className="panel panel-mist small" style={{ marginTop: 24 }}>
      <p style={{ marginTop: 0 }}>ℹ️ {pick("Timings come from the bus station timetable and residents, and are checked by our editors. Buses can run late or be cancelled — when in doubt, ask at the enquiry counter.",
        "సమయాలు బస్ స్టేషన్ టైమ్‌టేబుల్, ప్రజల నుంచి సేకరించి ఎడిటర్లు పరిశీలించినవి. బస్సులు ఆలస్యం కావచ్చు, రద్దు కావచ్చు — సందేహం ఉంటే ఎంక్వైరీ కౌంటర్‌లో అడగండి.")}</p>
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
  const clock = useIndiaClock();
  const r = useQuery({ queryKey: ["bus-route", slug], queryFn: () => api.busRoute(slug!), retry: false });
  const dest = r.data ? pick(r.data.destination, r.data.destination_te) : "";
  const origin = r.data ? pick(r.data.origin, r.data.origin_te) : "";
  useTitle(r.data ? t("bus.to", { a: origin, b: dest }) : t("cat.buses"));
  if (r.error instanceof ApiError && r.error.status === 404) return <NotFound />;
  if (!r.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 240, marginTop: 48 }} /></div>;
  const route = r.data;
  const deps = (route.departures ?? []) as Departure[];
  const next = deps.find((d) => runsOn(d, clock.weekday) && mins(d.time) >= clock.minutes - 1);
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
        </div>
      )}

      <section className="panel" aria-labelledby="tt-h">
        <div className="live-head">
          <h2 id="tt-h">{pick("Timetable", "టైమ్‌టేబుల్")}</h2>
          {route.last_checked && <span className="small muted">{t("bus.lastChecked", { d: formatDate(route.last_checked, locale) })}</span>}
        </div>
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
        <ShareButton small={false} text={pick(`🚌 Pattikonda → ${route.destination} bus timings`, `🚌 పత్తికొండ → ${route.destination_te ?? route.destination} బస్సు సమయాలు`)} />
      </div>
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
