import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatTime, formatTimeRange, useLang } from "../../i18n";
import { useSections } from "../../sections";
import { todayIST } from "../../util";
import { daysBetween } from "../../pages/sankranti/days";
import { dTitle, left } from "../Deadline";
import { useCountdown } from "../HomeCards";
import { dayTitle, inDays, nm, SPECIAL_ICON } from "../Panchang";
import { trackTap } from "../shareCount";
import { useTicker } from "../TownTicker";
import { useWeather, weatherLook } from "../Weather";
import { useDay } from "./day";
import { seasonTap, SIM, useSeasons } from "./season";

type Tile = { id: string; to: string; icon: ReactNode; small: string; big: string; sub?: string; look?: "gold" | "alert"; wide?: boolean; cls?: string; tap?: () => void };
/** Lines of the town's strip that say something new; prices have their own strip below, and the everyday invitations their
 *  own place on the page. */
const NEWS = new Set(["alert", "tirumala", "shop", "offer", "doctors"]);

/** Today in the town, as a row of cards to swipe: a notice first when there is one, then the weather, the festival that is
 *  coming, Rahu kalam, last dates and what is new. Every card comes from dated data and leaves by itself. */
export function TodayRow() {
  const { lang, t, pick } = useLang();
  const { data: sections, has } = useSections();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const wx = useWeather().data, today = todayIST();
  const { day, panchang, special, holiday, deadline, deadlines } = useDay();
  const { seasons, say: sayWords } = useSeasons();
  const coming = useCountdown().data?.[0];
  const ticks = useTicker().data?.items ?? [];
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

  const now = wx?.days.find((d) => d.date === today);
  const line = (x: (typeof ticks)[number]): Tile => ({ id: x.id, to: x.url, icon: x.icon, small: "", big: pick(x.text_en, x.text_te), wide: true });
  const tiles: Tile[] = [
    ...ticks.filter((x) => x.kind === "notice").map((x): Tile => ({ ...line(x), small: say("Notice", "ప్రకటన", "ಸೂಚನೆ"), look: "alert" })),
    ...(now ? [{ id: "weather", to: "/weather", icon: weatherLook(now.symbol).icon, small: t(now.rest ? "wx.now" : "wx.today"), big: now.rest ? `${Math.round(wx!.current.temp_c ?? now.max_c)}°C` : `${Math.round(now.min_c)}–${Math.round(now.max_c)}°C`,
      sub: wx!.rain_alert ? say("Rain likely", "వాన పడవచ్చు", "ಮಳೆ ಸಾಧ್ಯತೆ") : t(weatherLook(now.symbol).key) }] : []),
    ...seasons.map((s): Tile => {
      const n = daysBetween(today, s.day);
      return { id: s.id, to: `/${s.id}`, icon: s.icon, small: cap(inDays(Math.max(0, n), lang)), big: s.name, sub: s.sub, look: "gold", wide: true, cls: `${s.id}-strip`, tap: seasonTap(s.id) };
    }),
    // no page of its own for it: the next festival the town's calendar knows
    ...(!seasons.length && coming ? [{ id: "coming", to: coming.kind === "event" ? "/events" : "/holidays", icon: "🎉", small: coming.live ? say("Happening now", "ఇప్పుడు జరుగుతోంది", "ಈಗ ನಡೆಯುತ್ತಿದೆ") : cap(inDays(coming.days_left, lang)),
      big: lang === "en" ? coming.title_en : coming.title_te || coming.title_en, look: "gold" as const }]
      : !seasons.length && holiday?.next ? [{ id: "holiday", to: "/holidays", icon: "🎉", small: cap(inDays(holiday.next_in_days!, lang)), big: lang === "en" ? holiday.next.name_en : holiday.next.name_te || holiday.next.name_en, look: "gold" as const }] : []),
    ...(day ? [{ id: "rahu", to: "/timings", icon: "🕉️", small: t("nav.timings"), big: formatTimeRange(day.rahu.start, day.rahu.end, lang), wide: true,
      sub: panchang ? `${dayTitle(panchang, lang)} · ${nm(panchang.nakshatra.name, lang)}` : `${say("Sunrise", "సూర్యోదయం", "ಸೂರ್ಯೋದಯ")} ${formatTime(day.sunrise, lang)}` }] : []),
    ...(special ? [{ id: "special", to: "/timings", icon: SPECIAL_ICON[special.kind], small: cap(inDays(special.in_days, lang)), big: nm(special.name, lang) }] : []),
    ...(SIM.on(today) ? [{ id: "sim", to: "/whatsapp-sim", icon: "📱", small: "", big: sayWords(SIM.title), sub: sayWords(SIM.sub), wide: true, cls: "sim-strip", tap: () => trackTap("home-sim") }] : []),
    ...(deadline ? [{ id: "deadline", to: "/deadlines", icon: "⏳", small: left(deadline.days_left, lang), big: dTitle(deadline, lang),
      sub: say("Last date to apply", "దరఖాస్తు చివరి తేదీ", "ಅರ್ಜಿಯ ಕೊನೆಯ ದಿನಾಂಕ") + (deadlines.length > 1 ? ` · +${deadlines.length - 1}` : ""), wide: true }] : []),
    ...(sections && has("/this-week") ? [{ id: "week", to: "/this-week", icon: "📰", small: "", big: pick("This week in {town}", "ఈ వారం {townTe}"), wide: true }] : []),
    ...ticks.filter((x) => NEWS.has(x.kind)).map(line),
  ];
  return (
    <section className="today-row" aria-label={pick("Town today", "ఈరోజు ఊరిలో")}>
      <ul>
        {tiles.map((x) => (
          <li key={x.id}><Link to={x.to} onClick={x.tap} className={["today-card", x.look, x.wide && "wide", !x.small && "bare", x.cls].filter(Boolean).join(" ")}>
            <span aria-hidden="true" className="today-icon">{x.icon}</span>
            {x.small && <small>{x.small}</small>}
            <b>{x.big}</b>
            {x.sub && <span>{x.sub}</span>}
          </Link></li>))}
      </ul>
    </section>
  );
}
