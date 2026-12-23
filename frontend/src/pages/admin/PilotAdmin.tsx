/* Neighbourhood pilot (Kodigehalli): real progress against the milestones, gaps by directory group, and
 * owners asking to manage their listing. Counts include only published, checked, non-fictional records. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import "./pilot.css";
import { auth } from "./Admin";
import { Claims } from "./OwnerClaims";
import { OwnerProgress } from "./OwnerProgress";
import { OsmStarter } from "./BulkImport";
import { ooruSlug } from "../../ooru";
import { FieldLeads, SurveyStreets } from "./PilotField";
import { PositionsAdmin } from "./PositionsAdmin";
import { ta, taPick } from "./adminLang";

interface Group { key: string; en: string; kn: string; te: string; core: number; extended: number }
interface Milestone { key: string; en: string; target: number; have: number; done: boolean }
interface Coverage {
  pilot: { core_km: number; max_km: number; area: string };
  area_found: boolean; groups: Group[]; missing: string[]; milestones: Milestone[];
  unpinned: number; stale: number; stale_days: number; checked_on: string;
  streets?: { total: number; done: number; in_progress: number };
}

export function PilotAdmin() {
  if (ooruSlug() !== "bengaluru") return <><OwnerProgress /><h2>{ta("Owners claiming a listing")}</h2><Claims /></>;
  return <PilotWorkspace />;
}

const icons = [
  "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3z M9 3v15m6-12v15",
  "M12 2v4m0 12v4M2 12h4m12 0h4 M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  "M4 20h16M6 16v-5m6 5V4m6 12V8",
  "M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7m1 4q4 1 4 6",
  "M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6",
  "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 0-1 2 M12 17v.1",
];

function PilotWorkspace() {
  const [view, setView] = useState(0);
  const labels = [
    taPick("Review places", "ప్రదేశాల పరిశీలన", "ಸ್ಥಳ ಪರಿಶೀಲನೆ"), ta("Street survey"),
    taPick("Positions", "స్థానాలు", "ಸ್ಥಾನಗಳು"),
    taPick("Progress", "పురోగతి", "ಪ್ರಗತಿ"), taPick("Owner requests", "యజమానుల వినతులు", "ಮಾಲೀಕರ ಅರ್ಜಿಗಳು"),
    taPick("Map import", "మ్యాప్ దిగుమతి", "ನಕ್ಷೆ ಆಮದು"),
    taPick("How it works", "విధానం", "ವಿಧಾನ"),
  ];
  return <div className="pilot-space">
    <header className="pilot-banner">
      <span>{taPick("Bengaluru • Whitefield", "బెంగళూరు • వైట్‌ఫీల్డ్", "ಬೆಂಗಳೂರು • ವೈಟ್‌ಫೀಲ್ಡ್")}</span>
      <h2>{taPick("Kodigehalli", "కొడిగేహళ్లి", "ಕೊಡಿಗೇಹಳ್ಳಿ")}</h2>
      <p>{taPick("Sowmya Sankalp Apartment · 3 km core · 5 km limit", "సౌమ్య సంకల్ప్ అపార్ట్‌మెంట్ · 3 కి.మీ ప్రధాన పరిధి · 5 కి.మీ వరకు", "ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ · 3 ಕಿ.ಮೀ ಮುಖ್ಯ ವಲಯ · 5 ಕಿ.ಮೀ ಮಿತಿ")}</p>
      <svg aria-hidden="true" viewBox="0 0 240 140" fill="none" stroke="currentColor">
        {[26,50,74,98,122].map(r=><circle cx="142" cy="81" r={r} key={r}/>)}
        <path d="M2 120Q65 38 116 79T230 20" strokeDasharray="4 5" strokeWidth="2" stroke="#ffeab0"/>
        <path d="M142 81Q106 45 142 35Q178 45 142 81" fill="#ffd183" stroke="none"/>
        <circle cx="142" cy="51" r="6" fill="#124e42" stroke="none"/>
      </svg>
    </header>
    <div className="pilot-nav" role="group" aria-label={ta("Pilot")}>
      {labels.map((label,i)=><button key={i} type="button" aria-pressed={view===i} aria-controls={`pilot-view-${i}`} onClick={()=>setView(i)}>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[i]}/></svg>
        {label}
      </button>)}
    </div>
    {[<FieldLeads/>, <SurveyStreets/>, <PositionsAdmin/>, <PilotCoverage/>, <><OwnerProgress/><h2>{ta("Owners claiming a listing")}</h2><Claims/></>, <><OsmStarter pilot />
      <p className="small muted">{ta("Imported places start as drafts and don't count above until someone checks them: residents answer \"Is it there?\" on the Help check page, or an editor checks and publishes them in Listings.")}</p></>,
      <PilotGuide/>
    ].map((panel,i)=><section key={i} aria-label={labels[i]} hidden={view!==i} id={`pilot-view-${i}`}>{panel}</section>)}
  </div>;
}

function PilotGuide() {
  const [choice, setLanguage] = useState<"en"|"te"|"kn">();
  const language = choice ?? taPick("en", "te", "kn");
  const translate = (en:string, te:string, kn:string) => language==="kn" ? kn : language==="te" ? te : en;
  return (
      <section className="pilot-help" lang={language}>
        <div className="btn-row" role="group" aria-label={translate("Guide language","వివరణ భాష","ಮಾರ್ಗದರ್ಶಿ ಭಾಷೆ")}>
          {([["en","English"],["kn","ಕನ್ನಡ"],["te","తెలుగు"]] as const).map(([code,label]) =>
            <button type="button" key={code} lang={code} aria-pressed={language===code}
              className={language===code ? "btn btn-small" : "btn btn-small btn-quiet"}
              onClick={()=>setLanguage(code)}>{label}</button>)}
        </div>
        <h3>{translate("From first visit to publication", "సందర్శన నుంచి ప్రచురణ వరకు", "ಭೇಟಿಯಿಂದ ಪ್ರಕಟಣೆಯವರೆಗೆ")}</h3>
        <ol>
          <li>{translate("Pick a street and enter the reviewer’s name. Check every entrance before marking the street done.", "వీధిని ఎంచుకుని పరిశీలకుని పేరు నమోదు చేయండి. ప్రతి ప్రవేశాన్ని పరిశీలించాకే పూర్తయిందని గుర్తించండి.", "ಬೀದಿಯನ್ನು ಆರಿಸಿ ಪರಿಶೀಲಕರ ಹೆಸರು ನಮೂದಿಸಿ. ಪ್ರತಿ ಪ್ರವೇಶವನ್ನು ಪರಿಶೀಲಿಸಿದ ನಂತರವೇ ಪೂರ್ಣ ಎಂದು ಗುರುತಿಸಿ.")}</li>
          <li>{translate("Search for the place by name or area. Open Review and check the name and category against the signboard.", "పేరు లేదా ప్రాంతం ద్వారా వెతకండి. బోర్డుతో పేరు, వర్గం సరిపోల్చండి.", "ಹೆಸರು ಅಥವಾ ಪ್ರದೇಶದಿಂದ ಹುಡುಕಿ. ಫಲಕದೊಂದಿಗೆ ಹೆಸರು ಮತ್ತು ವರ್ಗ ಹೋಲಿಸಿ.")}</li>
          <li>{translate("At the entrance, record the GPS pin, address, postal code, reviewer and visit date. Save partial work. Confirm only after checking every detail.", "ప్రవేశం వద్ద GPS, చిరునామా, పిన్‌కోడ్, పరిశీలకుని పేరు, తేదీ నమోదు చేయండి. అన్ని వివరాలు చూసి నిర్ధారించండి.", "ಪ್ರವೇಶದಲ್ಲಿ GPS, ವಿಳಾಸ, ಪಿನ್ ಕೋಡ್, ಪರಿಶೀಲಕರ ಹೆಸರು ಮತ್ತು ದಿನಾಂಕ ದಾಖಲಿಸಿ. ಎಲ್ಲವನ್ನೂ ಪರಿಶೀಲಿಸಿ ದೃಢೀಕರಿಸಿ.")}</li>
          <li>{translate("Open Confirmed and check for duplicates. Add as draft, then publish separately in Listings. Progress counts checked, published places only.", "నిర్ధారించిన వాటిలో నకళ్లు చూసి డ్రాఫ్ట్‌గా చేర్చండి. జాబితాల్లో వేరుగా ప్రచురించండి. పరిశీలించి ప్రచురించినవే లెక్కలోకి వస్తాయి.", "ದೃಢೀಕೃತ ಸ್ಥಳಗಳಲ್ಲಿ ನಕಲು ಪರಿಶೀಲಿಸಿ ಕರಡಾಗಿ ಸೇರಿಸಿ. ಪಟ್ಟಿಯಲ್ಲಿ ಪ್ರತ್ಯೇಕವಾಗಿ ಪ್ರಕಟಿಸಿ. ಪರಿಶೀಲಿಸಿ ಪ್ರಕಟಿಸಿದ ಸ್ಥಳಗಳು ಮಾತ್ರ ಎಣಿಕೆಯಾಗುತ್ತವೆ.")}</li>
        </ol>
      </section>
  );
}

function PilotCoverage() {
  const q = useQuery({ queryKey: ["admin-pilot"], queryFn: () => request<Coverage>("/admin/pilot/coverage", auth) });
  const d = q.data;
  if (q.isError) return <p className="error-box">{q.error.message}</p>;
  if (!d) return <p className="muted">{ta("Loading…")}</p>;
  return <>
    <p className="muted">{ta("Kodigehalli pilot. Only published, checked places count. Core is up to 3 km and extended up to 5 km from Sowmya Sankalp Apartment (straight-line distance).")}</p>
    {!d.area_found && <p className="error-box">{ta("The Kodigehalli area is missing in this town. Open this tab in Bengaluru.")}</p>}
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Milestone")}</th><th>{ta("Now")}</th><th>{ta("Target")}</th><th /></tr></thead>
      <tbody>{d.milestones.map(m => <tr key={m.key}>
        <td><strong>{m.key}</strong> {ta(m.en)}</td><td>{m.have}</td><td>{m.target}</td>
        <td>{m.done ? "✓" : <progress max={m.target} value={m.have} aria-label={m.key} />}</td></tr>)}</tbody>
    </table></div>
    <p className="small">{ta("Places with no map pin")}: {d.unpinned} · {ta("Not checked for 180 days")}: {d.stale}
      {d.streets && <> · {ta("Streets surveyed")}: {d.streets.done} / {d.streets.total}{d.streets.in_progress > 0 && <> ({d.streets.in_progress} {ta("in progress")})</>}</>}</p>
    <details><summary>{ta("Directory groups")}</summary>
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Group")}</th><th>{ta("Core")}</th><th>{ta("Extended")}</th></tr></thead>
      <tbody>{d.groups.map(g => <tr key={g.key} style={g.core + g.extended === 0 ? { background: "var(--mist, #f1f5f0)" } : undefined}>
        <td>{taPick(g.en, g.te, g.kn)}{g.core + g.extended === 0 && <span className="small muted"> · {ta("missing")}</span>}</td>
        <td>{g.core}</td><td>{g.key === "home-services" ? "—" : g.extended}</td></tr>)}</tbody>
    </table></div>
    <p className="small muted">{ta("Home services counts published workers whose area matches Kodigehalli.")} {ta("Checked on")} {d.checked_on}.</p></details>
  </>;
}
