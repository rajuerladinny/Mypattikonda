import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { formatTime, useLang, type Lang } from "../i18n";

/* The calendar day (panchangam), calculated by the server (backend app/panchang.py) for the town centre.
   Shown only after an admin has compared it with a printed panchangam and switched it on. */

export interface Name { en: string; te: string; kn: string }
interface Ends { at: string; time: string; next_day: boolean }
interface Limb { index: number; name: Name; ends: Ends; next?: Name }
export interface PanchangDay {
  date: string; sunrise: string; vara: Name; tithi: Limb; paksha: Name; nakshatra: Limb; yoga: Limb; karana: Limb;
  masa: { index: number; adhika: boolean; name: Name }; samvatsara: { index: number; name: Name };
}
type T3 = [string, string, string];

export function usePanchang(days = 1) {
  return useQuery({ queryKey: ["panchang", days], queryFn: () => request<{ enabled: boolean; days: PanchangDay[] }>("/panchang", { params: { days } }), staleTime: 3_600_000 });
}

export const nm = (n: Name, lang: Lang) => n[lang] || n.en;

export interface SpecialDay { date: string; kind: "ekadashi" | "purnima" | "amavasya"; name: Name; vara: Name; ends: Ends | null; in_days: number }
export const SPECIAL_ICON = { ekadashi: "🪔", purnima: "🌕", amavasya: "🌑" } as const;

/** The next Ekadashis, Purnimas and Amavasyas (empty until the panchangam is switched on). */
export function useSpecialDays(days = 45) {
  return useQuery({ queryKey: ["panchang", "special", days], queryFn: () => request<{ enabled: boolean; days: SpecialDay[] }>("/panchang/special", { params: { days } }), staleTime: 3_600_000 });
}

/** "Today", "Tomorrow", or "in 5 days". */
export function inDays(n: number, lang: Lang): string {
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  return n === 0 ? ["Today", "ఈరోజు", "ಇಂದು"][i] : n === 1 ? ["Tomorrow", "రేపు", "ನಾಳೆ"][i] : [`in ${n} days`, `${n} రోజుల్లో`, `${n} ದಿನಗಳಲ್ಲಿ`][i];
}

/** A list of the coming Ekadashi, Purnima and Amavasya days, with a link to get them on the phone. */
export function SpecialDays() {
  const { lang, locale } = useLang();
  const q = useSpecialDays(45);
  if (!q.data?.enabled || !q.data.days.length) return null;
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  const fmt = (d: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${d}T12:00:00+05:30`));
  return (
    <section className="panel" aria-labelledby="sd-h" style={{ marginBottom: 20 }}>
      <h2 id="sd-h" style={{ marginTop: 0 }}>🪔 {["Ekadashi, Purnima and Amavasya", "ఏకాదశి, పౌర్ణమి, అమావాస్య", "ಏಕಾದಶಿ, ಹುಣ್ಣಿಮೆ, ಅಮಾವಾಸ್ಯೆ"][i]}</h2>
      <ul className="m-0 grid list-none gap-2 p-0">
        {q.data.days.slice(0, 6).map((d) => (
          <li key={d.date + d.kind} className="flex flex-wrap items-baseline gap-x-3 gap-y-0 border-b border-clay pb-2 last:border-0">
            <span aria-hidden="true">{SPECIAL_ICON[d.kind]}</span>
            <strong className="min-w-[4.5rem]">{fmt(d.date)}</strong>
            <span className="small muted min-w-[5.5rem]">{nm(d.vara, lang)}</span>
            <span>{nm(d.name, lang)}</span>
            {d.in_days <= 1 && <span className="rounded-full bg-turmeric-100 px-2 text-xs font-bold">{inDays(d.in_days, lang)}</span>}
          </li>))}
      </ul>
      <p className="small muted" style={{ marginBottom: 0 }}>{[
        "Each is on the day it is current at sunrise, as printed calendars list them. Some temples and families observe Ekadashi a day apart; follow your temple. ",
        "ప్రతిదీ సూర్యోదయానికి ఉన్న తిథి ప్రకారం, ముద్రిత క్యాలెండర్లలాగే. కొన్ని ఆలయాలు, కుటుంబాలు ఏకాదశిని ఒక రోజు తేడాతో పాటిస్తాయి; మీ ఆలయాన్ని అనుసరించండి. ",
        "ಪ್ರತಿಯೊಂದೂ ಸೂರ್ಯೋದಯಕ್ಕೆ ಇರುವ ತಿಥಿಯಂತೆ, ಮುದ್ರಿತ ಕ್ಯಾಲೆಂಡರ್‌ಗಳಂತೆ. ಕೆಲವು ದೇವಾಲಯಗಳು, ಕುಟುಂಬಗಳು ಏಕಾದಶಿಯನ್ನು ಒಂದು ದಿನದ ಅಂತರದಲ್ಲಿ ಆಚರಿಸುತ್ತವೆ; ನಿಮ್ಮ ದೇವಾಲಯವನ್ನು ಅನುಸರಿಸಿ. "][i]}
        <Link to="/alerts?topic=tithi">{["Remind me the evening before", "ముందు రోజు సాయంత్రం గుర్తు చేయండి", "ಹಿಂದಿನ ದಿನ ಸಂಜೆ ನೆನಪಿಸಿ"][i]}</Link></p>
    </section>
  );
}

/** "till 11:45 pm", or "till 4:05 am (tomorrow)", or "all day and night" when it ends after the next sunrise. */
export function until(e: Ends, lang: Lang): string {
  const T = (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
  return e.next_day
    ? T([`till ${formatTime(e.time, lang)} (next day)`, `${formatTime(e.time, lang)} వరకు (మరుసటి రోజు)`, `${formatTime(e.time, lang)} ವರೆಗೆ (ಮರುದಿನ)`])
    : T([`till ${formatTime(e.time, lang)}`, `${formatTime(e.time, lang)} వరకు`, `${formatTime(e.time, lang)} ವರೆಗೆ`]);
}

/** "Kartika Krishna Ekadashi" in the reader's language. */
export function dayTitle(d: PanchangDay, lang: Lang): string {
  return `${nm(d.masa.name, lang)} ${nm(d.paksha, lang)} ${nm(d.tithi.name, lang)}`;
}

export function PanchangCard({ d }: { d: PanchangDay }) {
  const { lang } = useLang();
  const T = (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
  const rows: [T3, Limb][] = [
    [["Tithi", "తిథి", "ತಿಥಿ"], d.tithi], [["Nakshatra", "నక్షత్రం", "ನಕ್ಷತ್ರ"], d.nakshatra],
    [["Yoga", "యోగం", "ಯೋಗ"], d.yoga], [["Karana", "కరణం", "ಕರಣ"], d.karana],
  ];
  return (
    <div>
      <p style={{ marginTop: 0 }}>
        <strong>{T(["Year", "సంవత్సరం", "ಸಂವತ್ಸರ"])}:</strong> {nm(d.samvatsara.name, lang)}{" · "}
        <strong>{T(["Month", "మాసం", "ಮಾಸ"])}:</strong> {nm(d.masa.name, lang)}{" · "}
        <strong>{T(["Paksha", "పక్షం", "ಪಕ್ಷ"])}:</strong> {nm(d.paksha, lang)}{" · "}
        <strong>{T(["Day", "వారం", "ವಾರ"])}:</strong> {nm(d.vara, lang)}
      </p>
      <dl className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", margin: 0 }}>
        {rows.map(([label, l]) => (
          <div key={label[0]} className="rounded-2xl border border-clay bg-white p-3">
            <dt className="small muted">{T(label)}</dt>
            <dd className="m-0"><strong className="text-lg">{nm(l.name, lang)}</strong>
              <div className="small muted">{until(l.ends, lang)}{l.next && !l.ends.next_day ? `, ${T(["then", "తర్వాత", "ನಂತರ"])} ${nm(l.next, lang)}` : ""}</div></dd>
          </div>))}
      </dl>
    </div>
  );
}
