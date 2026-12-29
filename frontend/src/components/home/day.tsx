import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { formatTime, useLang } from "../../i18n";
import { useSections } from "../../sections";
import { dTitle, left, urgency, type Deadline } from "../Deadline";
import { dayTitle, inDays, nm, SPECIAL_ICON, usePanchang, useSpecialDays } from "../Panchang";

/** What today brings, from the answers that came with the page: Rahu kalam and sunrise, the panchang, the next holiday
 *  within two weeks and the last date within a week. */
export function useDay() {
  const tm = useQuery({ queryKey: ["timings", 1], queryFn: () => request<{ days: { rahu: { start: string; end: string }; sunrise: string; sunset: string }[] }>("/timings", { params: { days: 1 } }), staleTime: 3_600_000 });
  const hol = useQuery({ queryKey: ["holidays", "next"], queryFn: () => request<{ next: { name_en: string; name_te: string | null } | null; next_in_days: number | null }>("/holidays"), staleTime: 3_600_000 });
  const pq = usePanchang(1);
  const dl = useQuery({ queryKey: ["deadlines", "soon"], queryFn: () => request<Deadline[]>("/deadlines/soon"), staleTime: 3_600_000 });
  const ld = dl.data?.find((x) => x.days_left <= 7);
  const pd = pq.data?.enabled ? pq.data.days[0] : undefined;
  const sq = useSpecialDays(3);
  const sd = sq.data?.enabled ? sq.data.days.find((x) => x.in_days <= 1) : undefined;
  const d = tm.data?.days[0];
  const nx = hol.data?.next && hol.data.next_in_days != null && hol.data.next_in_days <= 14 ? hol.data : null;
  return { day: d, panchang: pd, special: sd, holiday: nx, deadline: ld, deadlines: dl.data ?? [] };
}

/** "🕉️ Rahu kalam today 10:45 am – 12:10 pm" and, within two weeks, the next holiday. */
export function DayStrip() {
  const { lang, t, pick } = useLang();
  const { data: sections, has } = useSections();
  const { day: d, panchang: pd, special: sd, holiday: nx, deadline: ld, deadlines: dl } = useDay();
  if (!d) return null;
  const T = (en: string, te: string, kn: string) => (lang === "en" ? en : lang === "te" ? te : kn);
  const when = (n: number) => (n === 0 ? T("today", "ఈరోజు", "ಇಂದು") : n === 1 ? T("tomorrow", "రేపు", "ನಾಳೆ") : T(`in ${n} days`, `${n} రోజుల్లో`, `${n} ದಿನಗಳಲ್ಲಿ`));
  return (
    <div className="flex flex-col justify-center gap-2 rounded-3xl border border-clay bg-white p-4 shadow-card">
      <Link to="/timings" className="flex items-center gap-3 text-ink no-underline">
        <span aria-hidden="true" className="text-2xl">🕉️</span>
        <span><span className="small muted block">{t("nav.timings")}</span>
          <strong>{formatTime(d.rahu.start, lang)} – {formatTime(d.rahu.end, lang)}</strong>
          <span className="small muted"> · {T("Sunrise", "సూర్యోదయం", "ಸೂರ್ಯೋದಯ")} {formatTime(d.sunrise, lang)}</span>
          {pd && <span className="small block">📿 {dayTitle(pd, lang)} · {nm(pd.nakshatra.name, lang)}</span>}
          {sd && <span className="small block font-semibold">{SPECIAL_ICON[sd.kind]} {inDays(sd.in_days, lang)}: {nm(sd.name, lang)}</span>}</span>
        <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
      </Link>
      {nx?.next && (
        <Link to="/holidays" className="flex items-center gap-3 border-t border-clay pt-2 text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">🎉</span>
          <span><span className="small muted block">{T("Next holiday", "తదుపరి సెలవు", "ಮುಂದಿನ ರಜೆ")}</span>
            <strong>{lang === "en" ? nx.next.name_en : nx.next.name_te || nx.next.name_en}</strong> <span className="small muted">· {when(nx.next_in_days!)}</span></span>
          <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
        </Link>)}
      {ld && (
        <Link to="/deadlines" className="flex items-center gap-3 border-t border-clay pt-2 text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">⏳</span>
          <span><span className="small muted block">{T("Last date to apply", "దరఖాస్తు చివరి తేదీ", "ಅರ್ಜಿಯ ಕೊನೆಯ ದಿನಾಂಕ")}</span>
            <strong>{dTitle(ld, lang)}</strong> <span className={`ml-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${urgency(ld.days_left)}`}>{left(ld.days_left, lang)}</span>
            {dl.length > 1 && <span className="small muted block">+{dl.length - 1} {T("more", "ఇంకా", "ಇನ್ನೂ")}</span>}</span>
          <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
        </Link>)}
      {sections && has("/this-week") && (
        <Link to="/this-week" className="flex items-center gap-3 border-t border-clay pt-2 text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">📰</span>
          <span><strong>{pick("This week in {town}", "ఈ వారం {townTe}")}</strong>
            <span className="small muted block">{T("Last dates, weather and events, ready to forward", "చివరి తేదీలు, వాతావరణం, కార్యక్రమాలు, పంపడానికి సిద్ధం", "ಕೊನೆಯ ದಿನಾಂಕಗಳು, ಹವಾಮಾನ, ಕಾರ್ಯಕ್ರಮಗಳು, ಕಳುಹಿಸಲು ಸಿದ್ಧ")}</span></span>
          <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
        </Link>)}
    </div>
  );
}
