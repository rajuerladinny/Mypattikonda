import { useT3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { DAYS, minutes, type Goes, type Place, type Train } from "./data";

export function useTrainWords() {
  const { lang, locale } = useLang();
  const say = useT3();
  /** Minutes since midnight as a clock time, also past midnight. */
  const clock = (m: number) => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date((((m % 1440) + 1440) % 1440) * 60_000));
  const long = (m: number) => {
    const h = Math.floor(m / 60), r = m % 60;
    const hours = h ? say([`${h} h`, `${h} గం.`, `${h} ಗಂ.`]) : "", mins = r || !h ? say([`${r} min`, `${r} నిమి.`, `${r} ನಿಮಿ.`]) : "";
    return `${hours} ${mins}`.trim();
  };
  const days = (t: Train) => (t.days.length ? t.days.map((d) => say(DAYS[d])).join(", ") : say(["Every day", "ప్రతిరోజూ", "ಪ್ರತಿದಿನ"]));
  const name = (x: { name_en: string; name_te: string }) => (lang === "en" ? x.name_en : x.name_te); // name_te is in the town's own language
  const trainName = (t: Train) => (lang !== "en" && t.name_te ? t.name_te : t.name);
  /** A stop in the reader's language; a station whose name isn't the place's own ("Kacheguda") stays as the timetable has it. */
  const stop = (g: Goes, places: Place[]) => { const p = places.find((x) => x.key === g.to); return p && p.name_en === g.place ? name(p) : g.place; };
  const reaches = (g: Goes, places: Place[]) => {
    const late = !g.day ? "" : g.day === 1 ? say([" next day", " (మరుసటి రోజు)", " (ಮರುದಿನ)"]) : say([` after ${g.day} days`, ` (${g.day} రోజుల తర్వాత)`, ` (${g.day} ದಿನಗಳ ನಂತರ)`]);
    const at = clock(minutes(g.at!)), where = stop(g, places);
    return say([`Reaches ${where} ${at}${late}`, `${where}: ${at}${late}`, `${where}: ${at}${late}`]);
  };
  /** Where a train goes: when it gets to the place asked for or to its last stop, or only the direction. */
  const heading = (t: Train, places: Place[], to?: string) => {
    const g = to ? t.goes.find((x) => x.to === to) : t.goes[t.goes.length - 1];
    if (g?.at) return reaches(g, places);
    const end = g && g.place === t.destination ? stop(g, places) : t.destination;
    return say([`To ${end}`, `${end} వైపు`, `${end} ಕಡೆಗೆ`]);
  };
  return { say, clock, long, days, name, trainName, heading };
}
