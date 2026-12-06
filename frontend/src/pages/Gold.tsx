import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { inr, shortDate, useTitle } from "../util";
import { StoryButton } from "../components/StoryCard";

type Metal = "gold22" | "gold24" | "silver";
interface Shop { name_en: string; name_te: string | null; path: string; day: string; gold22: number | null; gold24: number | null; silver: number | null; at: string | null }
interface Rates { day: string | null; is_today: boolean; shops: Shop[]; range: Partial<Record<Metal, { min: number; max: number }>>; trend: ({ day: string } & Partial<Record<Metal, number>>)[] }

/** Gold and silver rates as given each morning by the town's jewellers, with a 30-day trend. */
export function Gold() {
  const { t, pick, lang, locale } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  useTitle(t("nav.gold"));
  const q = useQuery({ queryKey: ["gold-rates"], queryFn: () => request<Rates>("/gold-rates"), staleTime: 10 * 60_000 });
  const d = q.data;
  const unit: Record<Metal, string> = { gold22: say("per gram", "గ్రాముకు", "ಗ್ರಾಂಗೆ"), gold24: say("per gram", "గ్రాముకు", "ಗ್ರಾಂಗೆ"), silver: say("per kg", "కిలోకు", "ಕೆಜಿಗೆ") };
  const label: Record<Metal, string> = { gold22: say("22 carat gold", "22 క్యారెట్ బంగారం", "22 ಕ್ಯಾರೆಟ್ ಚಿನ್ನ"), gold24: say("24 carat gold", "24 క్యారెట్ బంగారం", "24 ಕ್ಯಾರೆಟ್ ಚಿನ್ನ"), silver: say("Silver", "వెండి", "ಬೆಳ್ಳಿ") };
  const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso)) : "");
  const rangeText = (r: { min: number; max: number }) => (r.min === r.max ? inr(r.min) : `${inr(r.min)} – ${inr(r.max)}`);
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.gold")}</nav>
      <h1>🪙 {say("Gold and silver rate today", "నేటి బంగారం, వెండి ధర", "ಇಂದಿನ ಚಿನ್ನ, ಬೆಳ್ಳಿ ದರ")}</h1>
      <p className="muted">{say("As given by {town}'s jewellers each morning. Rates differ a little from shop to shop; ask about making charges and GST.",
        "{townTe} బంగారు దుకాణాలు ప్రతి ఉదయం ఇచ్చిన ధరలు. దుకాణాన్ని బట్టి కొద్దిగా మారతాయి; తయారీ ఛార్జీలు, GST గురించి అడగండి.",
        "ಪ್ರತಿ ಬೆಳಿಗ್ಗೆ ಊರಿನ ಆಭರಣ ಅಂಗಡಿಗಳು ನೀಡಿದ ದರಗಳು. ಅಂಗಡಿಯಿಂದ ಅಂಗಡಿಗೆ ಸ್ವಲ್ಪ ಬದಲಾಗುತ್ತವೆ.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 260 }} aria-hidden="true" />}
      {d && !d.day && <p className="panel panel-mist">{say("No jeweller has given a rate in the last 3 days. Check again in the morning.",
        "గత 3 రోజుల్లో ఏ దుకాణమూ ధర ఇవ్వలేదు. ఉదయం మళ్లీ చూడండి.", "ಕಳೆದ 3 ದಿನಗಳಲ್ಲಿ ಯಾವ ಅಂಗಡಿಯೂ ದರ ನೀಡಿಲ್ಲ.")}</p>}
      {d?.day && <>
        {!d.is_today && <p className="notice">{say(`Today's rates aren't in yet. Showing ${shortDate(d.day, locale)}.`, `నేటి ధరలు ఇంకా రాలేదు. ${shortDate(d.day, locale)} ధరలు చూపిస్తున్నాం.`, `ಇಂದಿನ ದರಗಳು ಇನ್ನೂ ಬಂದಿಲ್ಲ. ${shortDate(d.day, locale)} ದರಗಳು.`)}</p>}
        <ul className="gold-cards">
          {(["gold22", "gold24", "silver"] as Metal[]).filter((m) => d.range[m]).map((m) => (
            <li key={m} className={`stat gold-card is-${m}`}>
              <p className="muted small" style={{ margin: 0 }}>{label[m]}</p>
              <p className="big" style={{ margin: "4px 0" }}>{rangeText(d.range[m]!)}</p>
              <p className="small muted" style={{ margin: 0 }}>{unit[m]}</p>
              <Trend points={d.trend.map((x) => ({ day: x.day, v: x[m] })).filter((x): x is { day: string; v: number } => x.v != null)} />
            </li>))}
        </ul>
        <StoryButton file={`gold-${d.day}`} make={() => ({
          eyebrow: `🪙 ${say("Gold and silver rate", "బంగారం, వెండి ధర", "ಚಿನ್ನ, ಬೆಳ್ಳಿ ದರ")} · ${shortDate(d.day!, locale)}`,
          title: say("Today's rate from {town}'s jewellers", "{townTe} బంగారు దుకాణాల నేటి ధర", "ಊರಿನ ಆಭರಣ ಅಂಗಡಿಗಳ ಇಂದಿನ ದರ"),
          rows: (["gold22", "gold24", "silver"] as Metal[]).filter((m) => d.range[m]).map((m) => [`${label[m]} (${unit[m]})`, rangeText(d.range[m]!)] as [string, string]),
          path: "/gold",
          note: say("Making charges and GST are extra; rates differ by shop.", "తయారీ ఛార్జీలు, GST అదనం; దుకాణాన్ని బట్టి మారుతుంది.", "ತಯಾರಿಕಾ ವೆಚ್ಚ, GST ಹೆಚ್ಚುವರಿ."),
        })} />
        <h2>{say("By shop", "దుకాణాల వారీగా", "ಅಂಗಡಿಗಳ ಪ್ರಕಾರ")}</h2>
        <div className="table-wrap"><table className="admin-table gold-table">
          <thead><tr><th>{say("Jeweller", "దుకాణం", "ಅಂಗಡಿ")}</th><th>22K / g</th><th>24K / g</th><th>{say("Silver / kg", "వెండి / కిలో", "ಬೆಳ್ಳಿ / ಕೆಜಿ")}</th></tr></thead>
          <tbody>{d.shops.map((s) => (
            <tr key={s.path}><td><Link to={s.path}>{pick(s.name_en, s.name_te)}</Link><br /><span className="small muted">{time(s.at)}</span></td>
              <td>{s.gold22 ? inr(s.gold22) : "—"}</td><td>{s.gold24 ? inr(s.gold24) : "—"}</td><td>{s.silver ? inr(s.silver) : "—"}</td></tr>))}
          </tbody></table></div>
      </>}
      <p className="small muted" style={{ marginTop: 24 }}>{say("A jeweller in {town}? Ask the editors for your shop's private link and give your rate each morning: your shop's name is shown with it.",
        "{townTe}లో బంగారు దుకాణం ఉందా? ఎడిటర్ల నుండి ప్రైవేట్ లింక్ తీసుకుని ప్రతి ఉదయం మీ ధర ఇవ్వండి: మీ దుకాణం పేరు దానితో కనిపిస్తుంది.",
        "ನೀವು ಆಭರಣ ಅಂಗಡಿಯವರೇ? ಸಂಪಾದಕರಿಂದ ಖಾಸಗಿ ಲಿಂಕ್ ಪಡೆದು ಪ್ರತಿದಿನ ದರ ನೀಡಿ.")} <Link to="/contact">{t("nav.contact")}</Link></p>
    </div>
  );
}

/** A small line of the middle rate across shops for each day (needs two days or more). */
function Trend({ points }: { points: { day: string; v: number }[] }) {
  const { lang, pick } = useLang();
  if (points.length < 2) return null;
  const w = 220, h = 48, vs = points.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const xy = points.map((p, i) => `${(i / (points.length - 1)) * w},${h - 4 - ((p.v - lo) / span) * (h - 8)}`).join(" ");
  const first = vs[0], last = vs[vs.length - 1], pct = Math.round(((last - first) / first) * 1000) / 10;
  const dir = pct > 0 ? "▲" : pct < 0 ? "▼" : "•";
  return (
    <div className="gold-trend">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={`${points.length} days`} preserveAspectRatio="none">
        <polyline points={xy} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="small" style={{ margin: 0 }}>{dir} {Math.abs(pct)}% {lang === "kn" ? `${points.length} ದಿನಗಳಲ್ಲಿ` : pick(`over ${points.length} days`, `${points.length} రోజుల్లో`)}</p>
    </div>);
}
