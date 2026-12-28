import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { ShareButton } from "../components/Share";
import { TripsLink } from "../components/SeasonLink";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { formatDate, useTitle } from "../util";

const StationToBusStand = lazy(() => import("./distance/List").then((m) => ({ default: m.StationToBusStand })));

/* Trains at the town's station: the next ones from now, then every train with its days and platform.
   Entered by editors from the railway timetable; timings can change, so the page says when each was checked. */

interface Train {
  id: number; number: string; name: string; name_te: string | null; origin: string; destination: string;
  arrives: string | null; departs: string | null; days: number[]; platform: string | null; note: string | null;
  verified_at: string | null; runs_today: boolean;
}
interface Next extends Train { when: string; tomorrow: boolean }
interface Station { name: string; name_te: string | null; code: string | null; km_from_town: number | null; note: string | null }
type T3 = [string, string, string];

const EN_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TE_DAYS = ["సోమ", "మంగళ", "బుధ", "గురు", "శుక్ర", "శని", "ఆది"];
const KN_DAYS = ["ಸೋಮ", "ಮಂಗಳ", "ಬುಧ", "ಗುರು", "ಶುಕ್ರ", "ಶನಿ", "ಭಾನು"];

export function Trains() {
  const { lang, locale, t } = useLang();
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  const T = (x: T3) => x[i];
  const { town } = useOoru();
  const name = lang === "en" ? town.name_en : town.name_te || town.name_en;
  useTitle(T([`Trains · ${name}`, `రైళ్లు · ${name}`, `ರೈಲುಗಳು · ${name}`]));
  const q = useQuery({ queryKey: ["trains"], queryFn: () => request<{ station: Station | null; trains: Train[]; next: Next[] }>("/trains"), refetchInterval: 120_000 });
  const [find, setFind] = useState("");
  const [todayOnly, setTodayOnly] = useState(false);
  const dayNames = [EN_DAYS, TE_DAYS, KN_DAYS][i];
  const days = (d: number[]) => (d.length === 0 ? T(["Daily", "ప్రతిరోజూ", "ಪ್ರತಿದಿನ"]) : d.map((x) => dayNames[x]).join(", "));
  const trainName = (tr: Train) => (lang !== "en" && tr.name_te ? tr.name_te : tr.name);
  const st = q.data?.station;
  const list = useMemo(() => {
    const f = find.trim().toLowerCase();
    return (q.data?.trains ?? []).filter((tr) => (!todayOnly || tr.runs_today)
      && (!f || `${tr.number} ${tr.name} ${tr.name_te ?? ""} ${tr.origin} ${tr.destination}`.toLowerCase().includes(f)));
  }, [q.data, find, todayOnly]);
  const time = (iso: string) => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
  const checked = (q.data?.trains ?? []).map((tr) => tr.verified_at).filter(Boolean).sort()[0];
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.trains")}</nav>
      <h1>🚆 {st ? `${lang !== "en" && st.name_te ? st.name_te : st.name}${st.code ? ` (${st.code})` : ""}` : T(["Trains", "రైళ్లు", "ರೈಲುಗಳು"])}</h1>
      {st && (st.km_from_town || st.note) && <p className="muted">{st.km_from_town ? T([`${st.km_from_town} km from ${name}. `, `${name} నుండి ${st.km_from_town} కి.మీ. `, `${name} ನಿಂದ ${st.km_from_town} ಕಿ.ಮೀ. `]) : ""}{st.note}</p>}
      <p><Link to="/journey" className="btn btn-secondary">🧭 {T(["Plan a journey with bus and train changes", "బస్సు, రైలు మార్పులతో ప్రయాణం ప్లాన్", "ಬಸ್, ರೈಲು ಬದಲಾವಣೆಗಳೊಂದಿಗೆ ಪ್ರಯಾಣ ಯೋಜನೆ"])}</Link></p>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      {q.data && q.data.trains.length === 0 && (
        <p className="panel panel-mist">{T(["Train timings for this town haven't been added yet. Our editors enter them from the railway timetable and check them before they appear.",
          "ఈ ఊరి రైళ్ల సమయాలు ఇంకా చేర్చలేదు. మా ఎడిటర్లు రైల్వే టైమ్‌టేబుల్ నుండి చేర్చి, సరిచూసిన తర్వాతే చూపిస్తాం.",
          "ಈ ಊರಿನ ರೈಲು ಸಮಯಗಳನ್ನು ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ. ನಮ್ಮ ಸಂಪಾದಕರು ರೈಲ್ವೆ ವೇಳಾಪಟ್ಟಿಯಿಂದ ಸೇರಿಸಿ, ಪರಿಶೀಲಿಸಿದ ನಂತರವೇ ತೋರಿಸುತ್ತೇವೆ."])} <Link to="/buses">{t("footer.buses")}</Link></p>
      )}
      {(q.data?.next.length ?? 0) > 0 && (
        <section aria-labelledby="next-h" className="panel" style={{ marginBottom: 20 }}>
          <h2 id="next-h" style={{ marginTop: 0 }}>{T(["Next trains", "తదుపరి రైళ్లు", "ಮುಂದಿನ ರೈಲುಗಳು"])}</h2>
          <ul className="m-0 list-none p-0">{q.data!.next.map((n) => (
            <li key={`${n.id}-${n.when}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-clay py-2 last:border-0">
              <strong style={{ fontSize: "1.25rem", minWidth: 80 }}>{time(n.when)}</strong>
              {n.tomorrow && <span className="tag">{T(["tomorrow", "రేపు", "ನಾಳೆ"])}</span>}
              <span><strong>{n.number}</strong> {trainName(n)}</span>
              <span className="small muted">{n.departs ? T([`to ${n.destination}`, `${n.destination}కు`, `${n.destination}ಗೆ`]) : T([`arrives from ${n.origin} (ends here)`, `${n.origin} నుండి (ఇక్కడ ముగుస్తుంది)`, `${n.origin} ನಿಂದ (ಇಲ್ಲಿ ಕೊನೆಗೊಳ್ಳುತ್ತದೆ)`])}
                {n.platform ? ` · ${T(["PF", "ప్లాట్‌ఫాం", "ಪ್ಲಾಟ್‌ಫಾರ್ಮ್"])} ${n.platform}` : ""}</span>
            </li>))}</ul>
          <div className="post-actions" style={{ marginTop: 8 }}><ShareButton text={T([`🚆 Train timings at ${st?.name ?? name}`, `🚆 ${st?.name_te || st?.name || name} రైళ్ల సమయాలు`, `🚆 ${st?.name_te || st?.name || name} ರೈಲು ಸಮಯಗಳು`])} path="/trains" /></div>
        </section>
      )}
      {q.data && <Suspense fallback={null}><StationToBusStand /></Suspense>}
      {q.data && <div className="my-5 max-w-md"><TripsLink on="trains" /></div>}
      {(q.data?.trains.length ?? 0) > 0 && (
        <section aria-labelledby="all-h">
          <h2 id="all-h">{T(["All trains", "అన్ని రైళ్లు", "ಎಲ್ಲಾ ರೈಲುಗಳು"])}</h2>
          <div className="flex flex-wrap items-center gap-3" style={{ marginBottom: 12 }}>
            <label className="sr-only" htmlFor="tr-find">{T(["Find a train", "రైలు వెతకండి", "ರೈಲು ಹುಡುಕಿ"])}</label>
            <input id="tr-find" className="input" style={{ maxWidth: 320 }} value={find} onChange={(e) => setFind(e.target.value)}
              placeholder={T(["Place or train number", "ఊరు లేదా రైలు నంబర్", "ಊರು ಅಥವಾ ರೈಲು ಸಂಖ್ಯೆ"])} />
            <label className="check"><input type="checkbox" checked={todayOnly} onChange={() => setTodayOnly(!todayOnly)} /> {T(["Running today", "ఈరోజు నడిచేవి", "ಇಂದು ಓಡುವವು"])}</label>
          </div>
          <div className="table-scroll"><table className="admin-table">
            <thead><tr><th>{T(["Train", "రైలు", "ರೈಲು"])}</th><th>{T(["From → To", "నుండి → వరకు", "ಇಂದ → ವರೆಗೆ"])}</th><th>{T(["Arrives", "వస్తుంది", "ಬರುತ್ತದೆ"])}</th><th>{T(["Leaves", "బయలుదేరుతుంది", "ಹೊರಡುತ್ತದೆ"])}</th><th>{T(["Days", "రోజులు", "ದಿನಗಳು"])}</th><th>{T(["PF", "ప్లాట్‌ఫాం", "ಪ್ಲಾ."])}</th></tr></thead>
            <tbody>{list.map((tr) => (
              <tr key={tr.id} style={tr.runs_today ? undefined : { opacity: 0.6 }}>
                <td><strong>{tr.number}</strong><div className="small">{trainName(tr)}</div>{tr.note && <div className="small muted">{tr.note}</div>}</td>
                <td className="small">{tr.origin} → {tr.destination}</td>
                <td style={{ whiteSpace: "nowrap" }}>{tr.arrives ?? T(["starts", "మొదలు", "ಆರಂಭ"])}</td>
                <td style={{ whiteSpace: "nowrap" }}>{tr.departs ?? T(["ends", "ముగింపు", "ಕೊನೆ"])}</td>
                <td className="small">{days(tr.days)}</td>
                <td>{tr.platform ?? "–"}</td>
              </tr>))}</tbody>
          </table></div>
          {list.length === 0 && <p className="muted">{T(["No train matches.", "సరిపోలే రైలు లేదు.", "ಹೊಂದುವ ರೈಲು ಇಲ್ಲ."])}</p>}
        </section>
      )}
      {(q.data?.trains.length ?? 0) > 0 && (
        <p className="small muted" style={{ marginTop: 16 }}>
          {T(["From the Indian Railways timetable, entered and checked by our editors", "భారతీయ రైల్వే టైమ్‌టేబుల్ నుండి, మా ఎడిటర్లు చేర్చి సరిచూసినవి", "ಭಾರತೀಯ ರೈಲ್ವೆ ವೇಳಾಪಟ್ಟಿಯಿಂದ, ನಮ್ಮ ಸಂಪಾದಕರು ಸೇರಿಸಿ ಪರಿಶೀಲಿಸಿದವು"])}
          {checked ? ` (${T(["oldest check", "పాత తనిఖీ", "ಹಳೆಯ ಪರಿಶೀಲನೆ"])}: ${formatDate(checked, locale)})` : ""}.{" "}
          {T(["Trains run late and timings change: check the live status with the railway (NTES app or 139) before you travel.",
            "రైళ్లు ఆలస్యం అవుతాయి, సమయాలు మారతాయి: ప్రయాణానికి ముందు రైల్వే (NTES యాప్ లేదా 139) లో లైవ్ స్టేటస్ చూడండి.",
            "ರೈಲುಗಳು ತಡವಾಗುತ್ತವೆ, ಸಮಯ ಬದಲಾಗುತ್ತದೆ: ಪ್ರಯಾಣದ ಮೊದಲು ರೈಲ್ವೆ (NTES ಆಪ್ ಅಥವಾ 139) ಯಲ್ಲಿ ಲೈವ್ ಸ್ಥಿತಿ ನೋಡಿ."])}{" "}
          <Link to="/contact?type=correction">{T(["Report a wrong time", "తప్పు సమయం తెలపండి", "ತಪ್ಪು ಸಮಯ ತಿಳಿಸಿ"])}</Link>
        </p>
      )}
    </div>
  );
}
