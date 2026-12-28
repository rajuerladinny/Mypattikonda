import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { formatTime } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import "../components/day-pages.css";
import { ShareButton } from "../components/Share";
import { dayTitle, nm, PanchangCard, SpecialDays, usePanchang } from "../components/Panchang";

/* Sunrise, sunset and today's Rahu kalam, Yamagandam and Gulika for this town. Calculated from the town
   centre's position (see backend app/suntimes.py), the way printed calendars do it; local panchangams can
   differ by a few minutes. */

interface Period { start: string; end: string }
interface Day { date: string; weekday: number; sunrise: string; sunset: string; noon: string; day_length: string; rahu: Period; yamagandam: Period; gulika: Period }
type T3 = [string, string, string];

const WEEKDAYS: T3[] = [["Monday", "సోమవారం", "ಸೋಮವಾರ"], ["Tuesday", "మంగళవారం", "ಮಂಗಳವಾರ"], ["Wednesday", "బుధవారం", "ಬುಧವಾರ"],
  ["Thursday", "గురువారం", "ಗುರುವಾರ"], ["Friday", "శుక్రవారం", "ಶುಕ್ರವಾರ"], ["Saturday", "శనివారం", "ಶನಿವಾರ"], ["Sunday", "ఆదివారం", "ಭಾನುವಾರ"]];
const LABEL: Record<string, T3> = {
  title: ["Rahu kalam today, sunrise and sunset", "నేటి రాహుకాలం, సూర్యోదయం, సూర్యాస్తమయం", "ಇಂದಿನ ರಾಹುಕಾಲ, ಸೂರ್ಯೋದಯ, ಸೂರ್ಯಾಸ್ತ"],
  short: ["Rahu kalam today", "నేటి రాహుకాలం", "ಇಂದಿನ ರಾಹುಕಾಲ"],
  sunrise: ["Sunrise", "సూర్యోదయం", "ಸೂರ್ಯೋದಯ"], sunset: ["Sunset", "సూర్యాస్తమయం", "ಸೂರ್ಯಾಸ್ತ"],
  rahu: ["Rahu kalam", "రాహుకాలం", "ರಾಹುಕಾಲ"], yamagandam: ["Yamagandam", "యమగండం", "ಯಮಗಂಡ"], gulika: ["Gulika kalam", "గుళిక కాలం", "ಗುಳಿಕ ಕಾಲ"],
  noon: ["Midday", "మధ్యాహ్నం", "ಮಧ್ಯಾಹ್ನ"], length: ["Length of day", "పగటి సమయం", "ಹಗಲಿನ ಅವಧಿ"],
  week: ["This week", "ఈ వారం", "ಈ ವಾರ"], day: ["Day", "రోజు", "ದಿನ"],
  today: ["Today", "ఈరోజు", "ಇಂದು"],
  how: ["How these are worked out", "ఇవి ఎలా లెక్కిస్తాం", "ಇವನ್ನು ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕುತ್ತೇವೆ"],
  howBody: ["Sunrise and sunset are calculated for the centre of {town}. The time from sunrise to sunset is divided into eight equal parts, and each weekday has a fixed part for Rahu kalam, Yamagandam and Gulika, as in printed calendars. Your local panchangam may differ by a few minutes.",
    "సూర్యోదయం, సూర్యాస్తమయం {town} మధ్య భాగానికి లెక్కించాం. సూర్యోదయం నుండి సూర్యాస్తమయం వరకు సమయాన్ని ఎనిమిది సమాన భాగాలుగా చేసి, ప్రతి వారానికి రాహుకాలం, యమగండం, గుళికకు నిర్దిష్ట భాగం తీసుకుంటాం — ముద్రిత క్యాలెండర్ల మాదిరిగానే. మీ పంచాంగంతో కొన్ని నిమిషాలు తేడా ఉండవచ్చు.",
    "ಸೂರ್ಯೋದಯ, ಸೂರ್ಯಾಸ್ತವನ್ನು {town} ಕೇಂದ್ರಕ್ಕೆ ಲೆಕ್ಕ ಹಾಕಲಾಗಿದೆ. ಸೂರ್ಯೋದಯದಿಂದ ಸೂರ್ಯಾಸ್ತದವರೆಗಿನ ಸಮಯವನ್ನು ಎಂಟು ಸಮಭಾಗಗಳಾಗಿ ಮಾಡಿ, ಪ್ರತಿ ವಾರಕ್ಕೆ ರಾಹುಕಾಲ, ಯಮಗಂಡ, ಗುಳಿಕಕ್ಕೆ ನಿಗದಿತ ಭಾಗವನ್ನು ತೆಗೆದುಕೊಳ್ಳಲಾಗುತ್ತದೆ — ಮುದ್ರಿತ ಕ್ಯಾಲೆಂಡರ್‌ಗಳಂತೆ. ನಿಮ್ಮ ಪಂಚಾಂಗದೊಂದಿಗೆ ಕೆಲವು ನಿಮಿಷ ವ್ಯತ್ಯಾಸ ಇರಬಹುದು."],
};

export function useTimings(days = 7) {
  return useQuery({ queryKey: ["timings", days], queryFn: () => request<{ town: string; days: Day[] }>("/timings", { params: { days } }), staleTime: 3_600_000 });
}

const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const nowIn = () => mins(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));

/** Today's Rahu kalam in large, whether it is on now, and where it falls between sunrise and sunset. */
function TodayCard({ d, next, tr, tm, i }: { d: Day; next?: Day; tr: (k: string) => string; tm: (s: string) => string; i: number }) {
  const [now, setNow] = useState(nowIn);
  useEffect(() => { const id = setInterval(() => setNow(nowIn()), 30_000); return () => clearInterval(id); }, []);
  const a = mins(d.rahu.start), b = mins(d.rahu.end), rise = mins(d.sunrise), set = mins(d.sunset);
  const at = (m: number) => `${((m - rise) / (set - rise)) * 100}%`;
  const span = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return i === 0 ? [h && `${h} h`, r && `${r} min`].filter(Boolean).join(" ") : i === 1 ? [h && `${h} గం.`, r && `${r} ని.`].filter(Boolean).join(" ") : [h && `${h} ಗಂ.`, r && `${r} ನಿ.`].filter(Boolean).join(" "); };
  const state = now < a ? [`Starts in ${span(a - now)}`, `ఇంకా ${span(a - now)} లో మొదలు`, `ಇನ್ನೂ ${span(a - now)} ನಲ್ಲಿ ಶುರು`][i]
    : now < b ? [`On now, ends in ${span(b - now)}`, `ఇప్పుడు రాహుకాలం, ఇంకా ${span(b - now)}`, `ಈಗ ರಾಹುಕಾಲ, ಇನ್ನೂ ${span(b - now)}`][i]
      : ["Over for today", "ఈరోజుకు అయిపోయింది", "ಇಂದು ಮುಗಿದಿದೆ"][i] + (next ? ` · ${WEEKDAYS[next.weekday][i]}: ${tm(next.rahu.start)}` : "");
  const COLOUR = { rahu: "#e0a100", yamagandam: "#f08a5d", gulika: "#5fb9a3" };
  return (
    <div className="day-top">
      <h2 id="tm-today">{tr("rahu")} · {WEEKDAYS[d.weekday][i]} {d.date.split("-").reverse().join("-")}</h2>
      <strong className="day-time">{tm(d.rahu.start)} – {tm(d.rahu.end)}</strong>
      <span className={`day-state ${now >= b ? "is-over" : ""}`}>{state}</span>
      <div className="day-bar" aria-hidden="true">
        {(["rahu", "yamagandam", "gulika"] as const).map((k) => <span key={k} className={k} style={{ left: at(mins(d[k].start)), right: `calc(100% - ${at(mins(d[k].end))})` }} />)}
        {now > rise && now < set && <i style={{ left: at(now) }} />}
      </div>
      <p className="day-ends"><span>🌅 {tm(d.sunrise)}</span><span>{tm(d.sunset)} 🌇</span></p>
      <dl className="day-rows">{(["rahu", "yamagandam", "gulika"] as const).map((k) =>
        <div key={k} style={{ "--c": COLOUR[k] } as React.CSSProperties}><dt>{tr(k)}</dt><dd>{tm(d[k].start)} – {tm(d[k].end)}</dd></div>)}</dl>
    </div>
  );
}

export function Timings() {
  const { lang, t } = useLang();
  const { town } = useOoru();
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  const townName = lang === "en" ? town.name_en : town.name_te || town.name_en;
  const tr = (k: string) => LABEL[k][i].replace("{town}", townName);
  const tm = (s: string) => formatTime(s, lang);
  const range = (p: Period) => `${tm(p.start)} – ${tm(p.end)}`;
  useTitle(`${tr("short")} · ${townName}`);
  const q = useTimings(7);
  const d = q.data?.days[0];
  const pq = usePanchang(1);
  const pd = pq.data?.enabled ? pq.data.days[0] : undefined;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {tr("short")}</nav>
      <h1>{tr("title")} · {townName}</h1>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {pd && (
        <section className="panel" aria-labelledby="pc-h" style={{ marginBottom: 20 }}>
          <h2 id="pc-h" style={{ marginTop: 0 }}>📿 {["Panchangam today", "నేటి పంచాంగం", "ಇಂದಿನ ಪಂಚಾಂಗ"][i]}</h2>
          <p className="text-lg" style={{ marginTop: 0 }}><strong>{dayTitle(pd, lang)}</strong> · {nm(pd.nakshatra.name, lang)}</p>
          <PanchangCard d={pd} />
          <p className="small muted" style={{ marginBottom: 0 }}>{[
            "Worked out for the town centre from the positions of the sun and moon (Lahiri ayanamsa), each as it is at sunrise, and checked by our editors against a printed panchangam. Times can differ by a few minutes from your local panchangam; for rituals and muhurtham, follow your priest.",
            "సూర్య, చంద్రుల స్థానాల నుండి (లాహిరి అయనాంశ) ఊరి మధ్య భాగానికి, సూర్యోదయ సమయానికి లెక్కించాం; మా ఎడిటర్లు ముద్రిత పంచాంగంతో సరిచూశారు. మీ పంచాంగంతో కొన్ని నిమిషాలు తేడా ఉండవచ్చు; పూజలు, ముహూర్తాలకు మీ పురోహితులను అనుసరించండి.",
            "ಸೂರ್ಯ, ಚಂದ್ರರ ಸ್ಥಾನಗಳಿಂದ (ಲಾಹಿರಿ ಅಯನಾಂಶ) ಊರಿನ ಕೇಂದ್ರಕ್ಕೆ, ಸೂರ್ಯೋದಯದ ಸಮಯಕ್ಕೆ ಲೆಕ್ಕ ಹಾಕಲಾಗಿದೆ; ನಮ್ಮ ಸಂಪಾದಕರು ಮುದ್ರಿತ ಪಂಚಾಂಗದೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿದ್ದಾರೆ. ನಿಮ್ಮ ಪಂಚಾಂಗದೊಂದಿಗೆ ಕೆಲವು ನಿಮಿಷ ವ್ಯತ್ಯಾಸ ಇರಬಹುದು; ಪೂಜೆ, ಮುಹೂರ್ತಗಳಿಗೆ ನಿಮ್ಮ ಪುರೋಹಿತರನ್ನು ಅನುಸರಿಸಿ.",
          ][i]}</p>
        </section>
      )}
      <SpecialDays />
      {d && (
        <section aria-labelledby="tm-today">
          <TodayCard d={d} next={q.data!.days[1]} tr={tr} tm={tm} i={i} />
          <div className="post-actions" style={{ marginTop: 12 }}>
            <ShareButton text={`🕉️ ${tr("short")} · ${townName} · ${WEEKDAYS[d.weekday][i]}\n${tr("rahu")}: ${range(d.rahu)}\n${tr("yamagandam")}: ${range(d.yamagandam)}\n${tr("gulika")}: ${range(d.gulika)}\n${tr("sunrise")} ${tm(d.sunrise)} · ${tr("sunset")} ${tm(d.sunset)}`} path="/timings" />
          </div>
        </section>
      )}
      {q.data && (
        <section aria-labelledby="tm-week" style={{ marginTop: 24 }}>
          <h2 id="tm-week">{tr("week")}</h2>
          <div className="table-scroll"><table className="admin-table"><thead><tr>
            <th>{tr("day")}</th><th>{tr("rahu")}</th><th>{tr("yamagandam")}</th><th>{tr("gulika")}</th><th>{tr("sunrise")}</th><th>{tr("sunset")}</th></tr></thead>
            <tbody>{q.data.days.map((w) => (
              <tr key={w.date}><td style={{ whiteSpace: "nowrap" }}><strong>{WEEKDAYS[w.weekday][i]}</strong><div className="small muted">{w.date}</div></td>
                <td>{range(w.rahu)}</td><td>{range(w.yamagandam)}</td><td>{range(w.gulika)}</td><td>{tm(w.sunrise)}</td><td>{tm(w.sunset)}</td></tr>))}</tbody>
          </table></div>
        </section>
      )}
      <section style={{ marginTop: 24 }} aria-labelledby="tm-how">
        <h2 id="tm-how">{tr("how")}</h2>
        <p>{tr("howBody")}</p>
      </section>
    </div>
  );
}
