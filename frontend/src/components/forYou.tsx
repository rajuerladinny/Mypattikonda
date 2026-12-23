import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, request, type BusRoute } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { todayIST } from "../util";

/* "For you" on the home page: the crops and bus routes this phone pinned, with the latest price and this
   week's change, and the next bus. Also "your day": today's word done or not, the streak, this week's quiz.
   Pins stay on this phone (localStorage); nothing is sent to us. */

interface Crop { slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; change_pct: number | null; latest: { price: number; date: string } }
type Pins = { crops: string[]; buses: string[] };
const MAX = 4;

const pinKey = (slug: string) => `mana-ooru-pins:${slug}`;
function readJSON<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback; } catch { return fallback; }
}

/** Minutes since midnight and weekday (Mon=0) in India time. */
function nowIST(): { min: number; dow: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { min: Number(get("hour")) * 60 + Number(get("minute")), dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) };
}

/** The next departure of a route: today later on, else the first one on a coming day. */
export function nextDeparture(route: BusRoute, now = nowIST()): { time: string; inDays: number; inMin: number } | null {
  const deps = (route.departures ?? []).map((d) => {
    const [h, m] = d.time.split(":").map(Number);
    return { time: d.time, min: h * 60 + m, days: d.days };
  });
  for (let ahead = 0; ahead < 8; ahead++) {
    const dow = (now.dow + ahead) % 7;
    const todays = deps.filter((d) => (d.days.length === 0 || d.days.includes(dow)) && (ahead > 0 || d.min > now.min)).sort((a, b) => a.min - b.min);
    if (todays.length) return { time: todays[0].time, inDays: ahead, inMin: ahead * 1440 + todays[0].min - now.min };
  }
  return null;
}

export function ForYou() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const { has, data } = useSections();
  const [pins, setPinsState] = useState<Pins>(() => readJSON(pinKey(town.slug), { crops: [], buses: [] }));
  const [editing, setEditing] = useState(false);
  const save = (next: Pins) => {
    setPinsState(next);
    try { localStorage.setItem(pinKey(town.slug), JSON.stringify(next)); } catch { /* private mode: this visit only */ }
  };
  const toggle = (kind: keyof Pins, slug: string) => {
    const list = pins[kind];
    if (list.includes(slug)) save({ ...pins, [kind]: list.filter((s) => s !== slug) });
    else if (list.length < MAX) save({ ...pins, [kind]: [...list, slug] });
  };

  const showPrices = has("/market-prices"), showBuses = has("/buses") && data?.bus_times !== 0;
  const week = useQuery({ queryKey: ["price-week"], staleTime: 10 * 60_000, enabled: showPrices,
    queryFn: () => request<{ items: Crop[] }>("/market-prices/week") });
  const routes = useQuery({ queryKey: ["bus-routes"], staleTime: 10 * 60_000, enabled: showBuses, queryFn: () => api.busRoutes() });
  const crops = week.data?.items ?? [];
  const buses = (routes.data ?? []).filter((r) => (r.departures ?? []).length > 0);

  const day = useMemo(() => {
    const today = todayIST();
    type P = { days?: Record<string, unknown>; streak?: number; last?: string | null };
    const both = [town.slug, `${town.slug}:en`].map((s) => readJSON<P>(`mana-ooru-padham:${s}`, {}));
    const quiz = readJSON<{ week?: string; score?: number } | null>(`mana-ooru-quiz:${town.slug}`, null);
    return { played: both.some((p) => !!p.days?.[today]), streak: Math.max(...both.map((p) => p.streak ?? 0)), quiz };
  }, [town.slug]);

  if (crops.length === 0 && buses.length === 0) return null;
  const myCrops = crops.filter((c) => pins.crops.includes(c.slug));
  const soon = (r: BusRoute) => nextDeparture(r)?.inMin ?? Infinity;
  const myBuses = buses.filter((b) => pins.buses.includes(b.slug)).sort((x, y) => soon(x) - soon(y));
  const nothing = myCrops.length === 0 && myBuses.length === 0;
  const name = (en: string, te?: string | null) => (lang === "en" || !te ? en : te);
  const unit = (c: Crop) => (c.unit === "kg" ? say("/kg", "/కిలో", "/ಕೆಜಿ") : say("/qtl", "/క్వింటా", "/ಕ್ವಿಂ"));
  const when = (n: NonNullable<ReturnType<typeof nextDeparture>>) => {
    const [h, m] = n.time.split(":").map(Number);
    const clock = new Intl.DateTimeFormat(lang === "en" ? "en-IN" : lang === "te" ? "te-IN" : "kn-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
      .format(new Date(Date.UTC(2000, 0, 1, h, m)));
    if (n.inDays === 0 && n.inMin <= 90) return `${say(`in ${n.inMin} min`, `${n.inMin} నిమిషాల్లో`, `${n.inMin} ನಿಮಿಷದಲ್ಲಿ`)} · ${clock}`;
    if (n.inDays === 0) return `${say("today", "ఈరోజు", "ಇಂದು")} ${clock}`;
    if (n.inDays === 1) return `${say("tomorrow", "రేపు", "ನಾಳೆ")} ${clock}`;
    return clock;
  };
  // "Your day" only once this phone has played something, so new visitors aren't shown zeros.
  const dayRow = (has("/play") && (day.streak > 0 || day.played)) || (has("/quiz") && day.quiz);

  return (
    <section className="fy" aria-labelledby="fy-h">
      <div className="fy-head">
        <h2 id="fy-h">⭐ {say("For you", "మీ కోసం", "ನಿಮಗಾಗಿ")}</h2>
        {!nothing && <button type="button" className="linklike small" onClick={() => setEditing((e) => !e)} aria-expanded={editing}>
          {editing ? say("Done", "అయింది", "ಆಯಿತು") : say("Edit", "మార్చు", "ಬದಲಿಸಿ")}</button>}
      </div>

      {dayRow && (
        <div className="fy-day">
          {has("/play") && <Link to="/play" className={day.played ? "done" : "todo"}>
            {day.played ? "✅" : "🧩"} {day.played ? say("Word done", "పదం అయింది", "ಪದ ಆಯಿತು") : say("Today's word", "నేటి పదం", "ಇಂದಿನ ಪದ")}
            {day.streak > 0 && <b> 🔥{day.streak}</b>}</Link>}
          {has("/quiz") && <Link to="/quiz" className={day.quiz ? "done" : "todo"}>🧠 {say("Quiz", "క్విజ్", "ಕ್ವಿಜ್")}</Link>}
          <Link to="/me" className="todo" aria-label={say("My badges", "నా బ్యాడ్జ్‌లు", "ನನ್ನ ಬ್ಯಾಡ್ಜ್‌ಗಳು")}>🏅</Link>
        </div>)}

      {nothing && !editing ? (
        <button type="button" className="fy-empty" onClick={() => setEditing(true)}>
          <strong>{say("Make this page yours", "ఈ పేజీని మీదిగా చేసుకోండి", "ಈ ಪುಟ ನಿಮ್ಮದಾಗಿಸಿ")}</strong>
          <span className="small">{say("Pin your crops and buses: see their price and the next bus as soon as you open.", "మీ పంటలు, బస్సులు పిన్ చేయండి: తెరవగానే ధర, తదుపరి బస్సు.", "ನಿಮ್ಮ ಬೆಳೆ, ಬಸ್ ಪಿನ್ ಮಾಡಿ: ತೆರೆದ ತಕ್ಷಣ ಬೆಲೆ, ಮುಂದಿನ ಬಸ್.")}</span>
        </button>
      ) : (
        <ul className="fy-list">
          {myCrops.map((c) => {
            const pct = c.change_pct ?? 0;
            return (
              <li key={c.slug}><Link to={`/market-prices/${c.slug}`}>
                <span aria-hidden="true">🌾</span><span className="fy-name">{name(c.name_en, c.name_te)}</span>
                <strong>₹{c.latest.price.toLocaleString("en-IN")}<span className="small">{unit(c)}</span></strong>
                <span className={`fy-chg ${pct > 0 ? "up" : pct < 0 ? "down" : ""}`}>{pct > 0 ? "▲" : pct < 0 ? "▼" : "="}{pct ? ` ${Math.abs(pct)}%` : ""}</span>
              </Link></li>);
          })}
          {myBuses.map((b) => {
            const n = nextDeparture(b);
            return (
              <li key={b.slug}><Link to={`/buses/${b.slug}`}>
                <span aria-hidden="true">🚌</span><span className="fy-name">{name(b.destination, b.destination_te)}</span>
                <strong className="fy-when">{n ? when(n) : "–"}</strong>
              </Link></li>);
          })}
        </ul>
      )}

      {editing && (
        <div className="fy-edit">
          {crops.length > 0 && <>
            <p className="small">{say(`Crops (up to ${MAX})`, `పంటలు (${MAX} వరకు)`, `ಬೆಳೆಗಳು (${MAX}ವರೆಗೆ)`)}</p>
            <div className="fy-chips">{crops.map((c) => (
              <button key={c.slug} type="button" aria-pressed={pins.crops.includes(c.slug)} onClick={() => toggle("crops", c.slug)}>{name(c.name_en, c.name_te)}</button>))}</div>
          </>}
          {buses.length > 0 && <>
            <p className="small">{say(`Buses (up to ${MAX})`, `బస్సులు (${MAX} వరకు)`, `ಬಸ್‌ಗಳು (${MAX}ವರೆಗೆ)`)}</p>
            <div className="fy-chips">{buses.map((b) => (
              <button key={b.slug} type="button" aria-pressed={pins.buses.includes(b.slug)} onClick={() => toggle("buses", b.slug)}>→ {name(b.destination, b.destination_te)}</button>))}</div>
          </>}
          <p className="small muted">🔒 {say("Saved on this phone only.", "ఈ ఫోన్‌లో మాత్రమే.", "ಈ ಫೋನ್‌ನಲ್ಲಿ ಮಾತ್ರ.")}</p>
        </div>)}
    </section>);
}
