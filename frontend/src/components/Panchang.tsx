import { useQuery } from "@tanstack/react-query";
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
