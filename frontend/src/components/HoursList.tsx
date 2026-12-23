import type { HoursRow } from "../api";
import { formatTime, useLang, type Key } from "../i18n";

const TE_DAY: Record<string, string> = { Mon: "సోమ", Tue: "మంగళ", Wed: "బుధ", Thu: "గురు", Fri: "శుక్ర", Sat: "శని", Sun: "ఆది" };

/** Hours rows in plain language: "06:00-14:00" becomes "6:00 am – 2:00 pm" (or Telugu). Free-text rows
 *  written by editors are shown as they are, apart from converting any 24-hour times. */
export function HoursList({ rows }: { rows: HoursRow[] }) {
  const { t, lang } = useLang();
  // Keep "6:00 am" / "ఉదయం 6:00" together so lines only break between ranges.
  const nb = (x: string) => x.replace(/ /g, "\u00a0");
  const time = (v: string) => v
    .replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, (m) => nb(formatTime(m, lang)))
    .replace(/(\S)-(\S)/g, "$1\u00a0– $2")
    .replace(/(\d) (am|pm)\b/g, "$1\u00a0$2");
  const label = (l: string) => {
    if (l === "Daily") return t("day.Daily" as Key);
    // A non-breaking hyphen keeps "Mon-Sat" on one line.
    const named = lang !== "te" ? l : l.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, (d) => TE_DAY[d]);
    return named.replace(/(\S)-(\S)/g, "$1\u2011$2");
  };
  return (
    <ul className="hours">
      {rows.map((h) => <li key={h.label}><span>{label(h.label)}</span><span>{time(h.value)}</span></li>)}
    </ul>
  );
}

export function TimingsSource({ travel, temple }: { travel?: import("../api").TravelInfo | null; temple: boolean }) {
  const { t, lang, pick, locale } = useLang();
  if (!travel?.timings_source) return null;
  const d = travel.timings_checked
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${travel.timings_checked}T12:00:00+05:30`))
    : "";
  const src = travel.timings_source.url
    ? <a href={travel.timings_source.url} target="_blank" rel="noopener noreferrer">{travel.timings_source.title}</a>
    : travel.timings_source.title;
  const key = travel.timings_official ? "hours.sourceOfficial" : temple ? "hours.source" : "hours.sourceGeneral";
  const [before, after] = t(key as Key, { s: "\u0000", d }).split("\u0000");
  const told = travel.timings_told && (lang === "kn" ? `ನಡೆಸುವವರೇ ತಿಳಿಸಿದ್ದು; ${d} ರಂದು ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಿದ್ದೇವೆ.`
    : pick(`Told to us by the people who run it; we called to check on ${d}.`, `నిర్వాహకులే చెప్పిన సమయాలు; ${d}న ఫోన్ చేసి నిర్ధారించుకున్నాం.`));
  const note = pick(travel.timings_note_en ?? "", travel.timings_note_te);
  return (
    <div className="small muted" style={{ marginTop: 8 }}>
      <p style={{ margin: 0 }}>{travel.timings_official && <span className="tag tag-ok" style={{ marginRight: 6 }}>{t("hours.official" as Key)}</span>}{told || <>{before}{src}{after}</>}</p>
      {note && <p style={{ margin: "4px 0 0" }}>{note}</p>}
      {temple && <p style={{ margin: "4px 0 0" }}>{t("hours.festival" as Key)}</p>}
    </div>
  );
}
