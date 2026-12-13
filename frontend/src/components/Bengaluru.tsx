import { LakeGuide } from "./LakeGuide";
import { Neighbourhood } from "./Neighbourhood";
import { NoticeAnswer } from "./NoticeAnswer";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { AreaBar, useMyArea } from "./AreaBar";
import { suggestions, topics } from "./cityGuide";

const icons: Record<string, string> = {
  "/buses": "🚌", "/metro": "🚇", "/notices?kind=road": "🚦", "/notices?kind=power": "⚡",
  "/notices?kind=water": "💧", "/home-services": "🛠️", "/rentals?kind=pg": "🏢",
  "/rentals?kind=room": "🛏️", "/jobs": "💼", "/shops": "🛍️",
};

export function Bengaluru() {
  const kn = useLang().lang === "kn";
  const [area] = useMyArea();
  const [question, ask] = useState("");
  const [more, expand] = useState(false);
  const notices = useQuery({ queryKey: ["notices"], queryFn: api.notices, refetchInterval: 300_000 });
  const relevant = notices.data?.current.filter(n => !area || !n.town || n.town.slug === area);
  const matches = question.trim() ? suggestions(question) : topics.slice(0, more ? topics.length : 10);
  const kind = question.trim() ? matches[0]?.[0].split("?kind=")[1] : undefined;
  const tr = (en: string, local: string) => kn ? local : en;
  return <section className="wrap mt-6" aria-labelledby="blr-guide">
    <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-clay sm:p-7">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="blr-guide" className="m-0">{tr("Namma Bengaluru", "ನಮ್ಮ ಬೆಂಗಳೂರು")}</h2>
        <Link to="/alerts">{tr("Area alerts", "ಪ್ರದೇಶದ ಸೂಚನೆಗಳು")} →</Link>
      </div>
      <AreaBar />
      <label htmlFor="blr-question" className="block mb-2 font-semibold">{tr("What do you need nearby?", "ನಿಮ್ಮ ಹತ್ತಿರ ಏನು ಬೇಕು?")}</label>
      <input type="search" id="blr-question" value={question} maxLength={150} onChange={e => ask(e.target.value)}
        className="input w-full" placeholder={tr("Try “airport bus” or “plumber”", "ಉದಾ. ವಿಮಾನ ನಿಲ್ದಾಣ ಬಸ್, ಪ್ಲಂಬರ್")} />
      <p className="small muted mt-2" lang="en">English · ಕನ್ನಡ · తెలుగు · हिन्दी</p>
      <div aria-live="polite">
        {(kind === "power" || kind === "water" || kind === "road") && <NoticeAnswer question={question} kind={kind} />}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {matches.map(([path, en, local]) => {
            const kind = path.split("?kind=")[1];
            const count = path.startsWith("/notices") ? relevant?.filter(n => n.kind === kind).length : undefined;
            const label = <><span aria-hidden="true" className="mr-1">{icons[path] ?? "›"}</span>{tr(en, local)}</>;
            const style = "flex flex-wrap content-center items-center rounded-2xl bg-leaf-50 px-3 py-3 text-sm font-semibold no-underline text-leaf-900 hover:bg-turmeric-100";
            if (path === "/metro") return <Link className={style} to="/buses?mode=metro" key={path}>{label}</Link>;
            return <Link className={style} key={path} to={path}>{label}
              {count !== undefined && count > 0 && <span className="block w-full text-sm font-normal">{tr(`${count} current notices`, `ಪ್ರಸ್ತುತ ಸೂಚನೆಗಳು: ${count}`)}</span>}
            </Link>;
          })}
        </div>
        {!matches.length && <p>{tr("No matching service.", "ಹೊಂದುವ ಸೇವೆ ಸಿಗಲಿಲ್ಲ.")} <Link to="/ask">{tr("Ask residents", "ಸ್ಥಳೀಯರನ್ನು ಕೇಳಿ")}</Link></p>}
      </div>
      {!question.trim() && <button type="button" className="btn btn-quiet mt-3" aria-expanded={more} onClick={() => expand(!more)}>
        {more ? tr("Show fewer", "ಕಡಿಮೆ ತೋರಿಸಿ") : tr("More services", "ಇನ್ನಷ್ಟು ಸೇವೆಗಳು")}</button>}
      {!question.trim() && ["","whitefield","kr-puram","kodigehalli-kr-puram"].includes(area) && <LakeGuide/>}
      <Neighbourhood question={question} />
      <div className="mt-4 border-t border-clay pt-3">
        <p className="m-0 font-semibold">{tr("Current notices", "ಪ್ರಸ್ತುತ ಸೂಚನೆಗಳು")}</p>
        {notices.isError ? <p role="alert">{tr("Notices unavailable", "ಸೂಚನೆಗಳು ಲಭ್ಯವಿಲ್ಲ")}</p>
          : relevant?.length === 0 ? <p className="small muted">{tr("No notices posted for this area. Check with the provider for live status.", "ಈ ಪ್ರದೇಶಕ್ಕೆ ಸೂಚನೆಗಳಿಲ್ಲ. ಇತ್ತೀಚಿನ ಮಾಹಿತಿಗೆ ಸೇವಾ ಸಂಸ್ಥೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ.")}</p>
          : relevant?.slice(0, 3).map(n => <Link key={n.id} className="block py-1" to={`/notices?kind=${n.kind}`}>{kn && n.title_te ? n.title_te : n.title_en}</Link>)}
        <div className="flex flex-wrap gap-4 text-sm"><Link to="/notices">{tr("All notices", "ಎಲ್ಲಾ ಸೂಚನೆಗಳು")}</Link>
          <Link to="/report">{tr("Report a problem", "ಸಮಸ್ಯೆ ತಿಳಿಸಿ")}</Link>
          <Link to="/list-your-shop">{tr("List a business", "ಅಂಗಡಿ ಸೇರಿಸಿ")}</Link></div>
      </div>
    </div>
  </section>;
}
