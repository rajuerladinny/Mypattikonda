import { TrafficBudget, type Traffic } from "./TrafficBudget";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { request } from "../../api";
import { useLang } from "../../i18n";
import { kept, readAndKeep } from "./healthCache";

type Day = {
  traffic?: Traffic | null;
  day: string; requests: number; errors: number; p95_ms: number | null; job_failures: number;
  connections_peak: number; db_bytes: number | null; backup_bytes: number | null;
};
type Trends = {
  from: string; to: string; db_limit_bytes: number; slowest_ms: number; days: Day[];
  db_bytes_per_day: number | null; db_days_left: number | null; bills: { month: string; rupees: number }[];
};
type Point = { day: string; value: number | null };
type Words = (en: string, te: string, kn: string) => string;

const MB = 1024 * 1024;
const RANGES = [7, 30, 90];
const W = 320, H = 132, L = 42, R = 8, T = 10, B = 22;

function useWordsHere(): { w: Words; locale: string } {
  const { lang, locale } = useLang();
  return { w: (en, te, kn) => (lang === "te" ? te : lang === "kn" ? kn : en), locale };
}

/** Every day of the range in order; a day nothing was recorded for stays empty rather than becoming a zero. */
function everyDay(d: Trends, value: (day: Day) => number | null): Point[] {
  const by = new Map(d.days.map((x) => [x.day, x]));
  const out: Point[] = [];
  for (let t = Date.parse(d.from); t <= Date.parse(d.to); t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const row = by.get(day);
    out.push({ day, value: row ? value(row) : null });
  }
  return out;
}

/** A round number at or above the largest value, so the axis reads 0, half, top. */
function roundTop(max: number, whole: boolean): number {
  if (max <= 0) return whole ? 2 : 1;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 1.5, 2, 3, 4, 6, 8, 10, 20].map((n) => n * unit).find((n) => n >= max && (!whole || Number.isInteger(n / 2)))!;
}

function DayChart({ title, points, show, axis, whole = false }:
  { title: string; points: Point[]; show: (v: number) => string; axis: (v: number) => string; whole?: boolean }) {
  const { w, locale } = useWordsHere();
  const [at, setAt] = useState<number | null>(null);
  const known = points.filter((p) => p.value !== null);
  const latest = known[known.length - 1];
  const top = roundTop(Math.max(0, ...known.map((p) => p.value!)), whole);
  const slot = (W - L - R) / points.length;
  const bar = Math.min(24, Math.max(1.5, slot - 2));
  const x = (i: number) => L + slot * (i + 0.5);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const date = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((((e.clientX - box.left) / box.width) * W - L) / slot);
    setAt(Math.max(0, Math.min(points.length - 1, i)));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const from = at ?? points.length - 1;
    setAt(Math.max(0, Math.min(points.length - 1, from + (e.key === "ArrowLeft" ? -1 : 1))));
  };
  const say = (p: Point) => (p.value === null ? w("Nothing recorded", "నమోదు లేదు", "ದಾಖಲಾಗಿಲ್ಲ") : show(p.value));
  const here = at === null ? null : points[at];
  return (
    <figure className="m-0 min-w-0" data-testid="health-chart">
      <figcaption className="text-sm">{title} <strong className="block text-lg">{latest ? show(latest.value!) : "—"}
        {latest && <span className="small muted font-normal"> · {date(latest.day)}</span>}</strong></figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" tabIndex={0} style={{ touchAction: "pan-y" }}
          aria-label={here ? `${title}, ${date(here.day)}: ${say(here)}` : `${title}: ${latest ? say(latest) : "—"}`}
          onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}
          onKeyDown={key} onFocus={() => setAt((a) => a ?? points.length - 1)} onBlur={() => setAt(null)}>
          {[0, top / 2, top].map((v) => <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{axis(v)}</text>
          </g>)}
          {points.map((p, i) => {
            if (!p.value) return null;
            const h = Math.max(1, y(0) - y(p.value)), r = Math.min(4, bar / 2, h), left = x(i) - bar / 2, up = y(0) - h;
            return <path key={p.day} fill="var(--leaf)" opacity={at === null || at === i ? 1 : 0.55}
              d={`M${left},${y(0)}V${up + r}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}V${y(0)}Z`} />;
          })}
          <text x={L} y={H - 6} fontSize="11" fill="var(--ink-2)">{date(points[0].day)}</text>
          <text x={W - R} y={H - 6} fontSize="11" fill="var(--ink-2)" textAnchor="end">{date(points[points.length - 1].day)}</text>
        </svg>
        {here && at !== null && <div className="chart-tip" role="status"
          style={{ left: `${Math.max(24, Math.min(76, (x(at) / W) * 100))}%`, top: `${(y(here.value ?? 0) / H) * 100}%` }}>
          <strong>{say(here)}</strong><br />{date(here.day)}</div>}
      </div>
    </figure>
  );
}

function Bills({ bills, thisMonth }: { bills: Trends["bills"]; thisMonth: string }) {
  const { w, locale } = useWordsHere();
  const client = useQueryClient();
  const [month, setMonth] = useState(thisMonth);
  const [rupees, setRupees] = useState("");
  const [note, setNote] = useState<"saved" | "failed" | null>(null);
  const name = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const money = (n: number) => "₹" + n.toLocaleString("en-IN");
  const save = async (m: string, amount: number | null) => {
    setNote(null);
    try {
      await request("/admin/runtime-health/bill", { auth: true, method: "PUT", body: { month: m, rupees: amount } });
      setRupees("");
      setNote("saved");
      await client.invalidateQueries({ queryKey: ["admin-health-trends"] });
    } catch { setNote("failed"); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void save(month, Math.round(Number(rupees))); };
  return <>
    <h3 className="mt-6">{w("Hosting bills", "హోస్టింగ్ బిల్లులు", "ಹೋಸ್ಟಿಂಗ್ ಬಿಲ್‌ಗಳು")}</h3>
    <p className="small muted">{w("The hosting company does not send its bill to this site. Enter each month's total from your bank or invoice to see it change.",
      "హోస్టింగ్ సంస్థ బిల్లు ఇక్కడికి రాదు. మార్పు చూడటానికి ప్రతి నెల మొత్తం మీరే నమోదు చేయండి.",
      "ಹೋಸ್ಟಿಂಗ್ ಸಂಸ್ಥೆಯ ಬಿಲ್ ಇಲ್ಲಿಗೆ ಬರುವುದಿಲ್ಲ. ಬದಲಾವಣೆ ನೋಡಲು ಪ್ರತಿ ತಿಂಗಳ ಮೊತ್ತವನ್ನು ನೀವೇ ನಮೂದಿಸಿ.")}</p>
    {bills.length > 0 && <table className="w-full text-sm" data-testid="health-bills">
      <thead><tr className="text-left"><th>{w("Month", "నెల", "ತಿಂಗಳು")}</th><th>{w("Total", "మొత్తం", "ಒಟ್ಟು")}</th><th>{w("Change", "మార్పు", "ಬದಲಾವಣೆ")}</th><th /></tr></thead>
      <tbody>{bills.map((b, i) => {
        const change = i ? b.rupees - bills[i - 1].rupees : null;
        return <tr key={b.month} className="border-t border-stone-200 tabular-nums">
          <td>{name(b.month)}</td><td>{money(b.rupees)}</td>
          <td>{change === null ? "—" : change === 0 ? w("Same", "అదే", "ಅದೇ") : (change > 0 ? "+" : "−") + money(Math.abs(change))}</td>
          <td className="text-right"><button type="button" className="btn btn-quiet" aria-label={`${w("Remove", "తీసివేయండి", "ತೆಗೆದುಹಾಕಿ")} ${name(b.month)}`}
            onClick={() => void save(b.month, null)}>{w("Remove", "తీసివేయండి", "ತೆಗೆದುಹಾಕಿ")}</button></td>
        </tr>;
      }).reverse()}</tbody>
    </table>}
    <form onSubmit={submit} className="mt-2 flex flex-wrap items-end gap-2">
      <label className="field m-0">{w("Month", "నెల", "ತಿಂಗಳು")}<input className="input" type="month" required max={thisMonth} value={month} onChange={(e) => setMonth(e.target.value)} /></label>
      <label className="field m-0">{w("Total (₹)", "మొత్తం (₹)", "ಒಟ್ಟು (₹)")}<input className="input" type="number" required min={0} max={10000000} inputMode="numeric" value={rupees} onChange={(e) => setRupees(e.target.value)} /></label>
      <button className="btn">{w("Save bill", "బిల్లు సేవ్ చేయండి", "ಬಿಲ್ ಉಳಿಸಿ")}</button>
    </form>
    <p role="status" className="small">{note === "saved" ? w("Saved", "సేవ్ అయింది", "ಉಳಿಸಲಾಗಿದೆ") : note === "failed" ? w("Not saved. Try again.", "సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.", "ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.") : ""}</p>
  </>;
}

export function HealthTrends() {
  const { w, locale } = useWordsHere();
  const [days, setDays] = useState(30);
  const old = kept<Trends>("trends" + days);
  const q = useQuery({
    queryKey: ["admin-health-trends", days],
    queryFn: () => readAndKeep<Trends>("trends" + days, `/admin/runtime-health/trends?days=${days}`),
    initialData: old?.data, initialDataUpdatedAt: old?.at, placeholderData: keepPreviousData, gcTime: 0, staleTime: 0, retry: false,
  });
  const d = q.data;
  const count = (v: number) => v.toLocaleString("en-IN");
  const short = (v: number) => (v >= 10000 ? v / 1000 + "K" : String(v));
  const mb = (v: number) => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString("en-IN")) + " MB";
  const slow = (v: number) => (d && v > d.slowest_ms ? w("over 10 s", "10 సె. పైగా", "10 ಸೆ. ಮೀರಿ") : w(`under ${v} ms`, `${v} ms లోపు`, `${v} ms ಒಳಗೆ`));
  const total = (pick: (x: Day) => number) => count(d ? d.days.reduce((n, x) => n + pick(x), 0) : 0);
  const names = {
    requests: w("API requests a day", "రోజుకు API అభ్యర్థనలు", "ದಿನಕ್ಕೆ API ವಿನಂತಿಗಳು"),
    errors: w("Server errors a day", "రోజుకు సర్వర్ లోపాలు", "ದಿನಕ್ಕೆ ಸರ್ವರ್ ದೋಷಗಳು"),
    speed: w("95% of answers came", "95% సమాధానాల సమయం", "95% ಉತ್ತರಗಳ ಸಮಯ"),
    db: w("Database size", "డేటాబేస్ పరిమాణం", "ಡೇಟಾಬೇಸ್ ಗಾತ್ರ"),
    backup: w("Backup size", "బ్యాకప్ పరిమాణం", "ಬ್ಯಾಕಪ್ ಗಾತ್ರ"),
    jobs: w("Failed background jobs", "విఫలమైన నేపథ్య పనులు", "ವಿಫಲವಾದ ಹಿನ್ನೆಲೆ ಕೆಲಸಗಳು"),
    conns: w("Most database connections", "గరిష్ఠ డేటాబేస్ కనెక్షన్లు", "ಗರಿಷ್ಠ ಡೇಟಾಬೇಸ್ ಸಂಪರ್ಕಗಳು"),
  };
  return <section aria-labelledby="trends-title" className="my-5 rounded-2xl bg-white p-4 shadow-card">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="trends-title">{w("Health and cost over time", "కాలక్రమంలో స్థితి, ఖర్చు", "ಕಾಲಕ್ರಮದಲ್ಲಿ ಸ್ಥಿತಿ ಮತ್ತು ವೆಚ್ಚ")}</h2>
      <div className="flex gap-1" role="group" aria-label={w("Days shown", "చూపే రోజులు", "ತೋರಿಸುವ ದಿನಗಳು")}>
        {RANGES.map((n) => <button key={n} type="button" className={`btn ${n === days ? "" : "btn-quiet"}`} aria-pressed={n === days} onClick={() => setDays(n)}>
          {w(`${n} days`, `${n} రోజులు`, `${n} ದಿನಗಳು`)}</button>)}
      </div>
    </div>
    {q.isError && d && <p role="alert">{w("Could not refresh. These are the readings from", "తాజా వివరాలు రాలేదు. ఇవి ఈ సమయం నాటివి:", "ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಇವು ಈ ಸಮಯದ ಮಾಹಿತಿ:")} {new Date(q.dataUpdatedAt).toLocaleString(locale)}.</p>}
    {q.isError && !d && <p role="alert">{w("History is unavailable right now. Nothing is lost; try again in a few minutes.", "చరిత్ర ప్రస్తుతం అందుబాటులో లేదు. ఏదీ పోలేదు; కొన్ని నిమిషాల్లో మళ్లీ చూడండి.", "ಇತಿಹಾಸ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಏನೂ ಕಳೆದುಹೋಗಿಲ್ಲ; ಕೆಲವು ನಿಮಿಷಗಳಲ್ಲಿ ಮತ್ತೆ ನೋಡಿ.")} <button type="button" className="btn btn-quiet" onClick={() => void q.refetch()}>{w("Try again", "మళ్లీ ప్రయత్నించండి", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button></p>}
    {q.isPending && <p role="status">{w("Loading…", "లోడ్ అవుతోంది…", "ಲೋಡ್ ಆಗುತ್ತಿದೆ…")}</p>}
    {d && <div style={{ opacity: q.isPlaceholderData ? 0.6 : 1 }}>
      {!d.days.length ? <p>{w("Nothing recorded yet. The first readings appear about 15 minutes after this version starts.", "ఇంకా ఏమీ నమోదు కాలేదు. ఈ వెర్షన్ మొదలైన సుమారు 15 నిమిషాలకు మొదటి వివరాలు కనిపిస్తాయి.", "ಇನ್ನೂ ಏನೂ ದಾಖಲಾಗಿಲ್ಲ. ಈ ಆವೃತ್ತಿ ಆರಂಭವಾದ ಸುಮಾರು 15 ನಿಮಿಷಗಳ ನಂತರ ಮೊದಲ ಮಾಹಿತಿ ಕಾಣಿಸುತ್ತದೆ.")}</p> : <>
        <p className="small muted">{w("Days are India days; today is still being counted. A gap means nothing was recorded that day.", "రోజులు భారత కాలమానం ప్రకారం; ఈ రోజు ఇంకా లెక్కలో ఉంది. ఖాళీ అంటే ఆ రోజు నమోదు లేదు.", "ದಿನಗಳು ಭಾರತೀಯ ಕಾಲಮಾನ; ಇಂದಿನ ಎಣಿಕೆ ಮುಗಿದಿಲ್ಲ. ಖಾಲಿ ಜಾಗ ಎಂದರೆ ಆ ದಿನ ದಾಖಲಾಗಿಲ್ಲ.")}</p>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <DayChart title={names.requests} points={everyDay(d, (x) => x.requests)} show={count} axis={short} whole />
          <DayChart title={names.errors} points={everyDay(d, (x) => x.errors)} show={count} axis={short} whole />
          <DayChart title={names.speed + " (ms)"} points={everyDay(d, (x) => x.p95_ms)} show={slow} axis={count} whole />
          <DayChart title={names.db + " (MB)"} points={everyDay(d, (x) => x.db_bytes === null ? null : x.db_bytes / MB)} show={mb} axis={(v) => String(+v.toFixed(2))} />
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            [names.backup, ((s) => (s ? mb(s / MB) : "—"))([...d.days].reverse().find((x) => x.backup_bytes !== null)?.backup_bytes)],
            [`${names.jobs} (${w(`${days} days`, `${days} రోజులు`, `${days} ದಿನಗಳು`)})`, total((x) => x.job_failures)],
            [w("Database growth", "డేటాబేస్ పెరుగుదల", "ಡೇಟಾಬೇಸ್ ಬೆಳವಣಿಗೆ"),
              d.db_bytes_per_day === null ? w("Needs a week of readings", "ఒక వారం వివరాలు కావాలి", "ಒಂದು ವಾರದ ಮಾಹಿತಿ ಬೇಕು")
                : d.db_bytes_per_day <= 0 ? w("Not growing", "పెరగడం లేదు", "ಬೆಳೆಯುತ್ತಿಲ್ಲ")
                : `${mb((d.db_bytes_per_day * 30) / MB)} ${w("a month", "నెలకు", "ತಿಂಗಳಿಗೆ")} · ${d.db_days_left === null
                  ? w("no need for a bigger plan in sight", "పెద్ద ప్లాన్ ఇప్పట్లో అవసరం లేదు", "ದೊಡ್ಡ ಪ್ಲಾನ್ ಸದ್ಯಕ್ಕೆ ಬೇಕಿಲ್ಲ")
                  : w(`80% full in about ${count(d.db_days_left)} days`, `సుమారు ${count(d.db_days_left)} రోజుల్లో 80% నిండుతుంది`, `ಸುಮಾರು ${count(d.db_days_left)} ದಿನಗಳಲ್ಲಿ 80% ತುಂಬುತ್ತದೆ`)}`],
          ].map(([k, v]) => <div key={k} className="rounded-xl bg-stone-50 p-3"><dt className="text-sm">{k}</dt><dd className="m-0 font-bold">{v}</dd></div>)}
        </dl>
        <details className="mt-3"><summary>{w("Show as a table", "పట్టికగా చూపండి", "ಕೋಷ್ಟಕವಾಗಿ ತೋರಿಸಿ")}</summary>
          <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm tabular-nums">
            <thead><tr className="text-left">{[w("Day", "రోజు", "ದಿನ"), names.requests, names.errors, names.speed, names.db, names.backup, names.jobs, names.conns].map((n) => <th key={n} className="pr-4">{n}</th>)}</tr></thead>
            <tbody>{[...d.days].reverse().map((x) => <tr key={x.day} className="border-t border-stone-200">
              {[new Date(x.day + "T00:00:00Z").toLocaleDateString(locale, { timeZone: "UTC" }), count(x.requests), count(x.errors), x.p95_ms === null ? "—" : slow(x.p95_ms),
                x.db_bytes === null ? "—" : mb(x.db_bytes / MB), x.backup_bytes === null ? "—" : mb(x.backup_bytes / MB), x.job_failures, x.connections_peak].map((v, i) => <td key={i} className="pr-4">{v}</td>)}
            </tr>)}</tbody>
          </table></div>
        </details>
      </>}
      <TrafficBudget days={d.days} to={d.to} w={w} />
      <Bills bills={d.bills} thisMonth={d.to.slice(0, 7)} />
    </div>}
  </section>;
}
