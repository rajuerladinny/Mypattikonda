import { forApp } from "../inApp";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import "./lake-guide.css";

// Public category slugs only. The authenticated field queue is never queried here.
export const lakeTypes = forApp([
  ["apartments","Apartments","ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು","M3 21h18M5 21V3h10v18m0-12h4v12M8 7h1m2 0h1M8 11h1m2 0h1M9 21v-5h2v5"],
  ["kirana","Groceries","ದಿನಸಿ","M2 4h3l3 12h11l3-9H6M10 20h.1M18 20h.1M14 4v7m-3-3h6"],
  ["bakeries","Bakeries","ಬೇಕರಿಗಳು","M3 17h18v4H3zM4 17v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6M4 13q2 3 4 0 2 3 4 0 2 3 4 0 2 3 4 0M12 9V6m0-3v1"],
  ["restaurants","Restaurants","ಉಪಾಹಾರ ಗೃಹಗಳು","M4 3v6q0 4 4 4t4-4V3M8 3v18M20 3v18m0-18q-5 2-5 11h5"],
  ["schools","Schools","ಶಾಲೆಗಳು","M2 9l10-6 10 6M4 9v12h16V9M9 21v-6h6v6M12 9v2"],
  ["repairs-services","Tailors, laundry & repairs","ಟೈಲರ್, ಲಾಂಡ್ರಿ ಮತ್ತು ದುರಸ್ತಿ","M4 20 15 9m-2-2 4-4 4 4-4 4M6 4q3 0 3 3t-3 3-3-3 3-3M14 15l5 5"],
  ["salons","Salons","ಸಲೂನ್‌ಗಳು","M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 8l13 12M8 16 21 4"],
  ["auto-repair","Mechanics","ಮೆಕ್ಯಾನಿಕ್‌ಗಳು","M20 5l-5 5-2-2 5-5a6 6 0 0 0-8 7L3 17a3 3 0 0 0 4 4l7-7a6 6 0 0 0 6-9Z"],
  ["colleges","Colleges","ಕಾಲೇಜುಗಳು","M2 8l10-5 10 5-10 5zM6 10v7q6 4 12 0v-7M22 8v9"],
  ["cafes-juice","Juice & cafés","ಜ್ಯೂಸ್ ಮತ್ತು ಕೆಫೆ","M5 7h14l-2 14H7zM12 7l2-5h5M6 12h12"],
  ["stationery-gifts","Gift shops","ಉಡುಗೊರೆ ಅಂಗಡಿ","M3 9h18v4H3zM5 13v8h14v-8M12 21V9q-9-1-6-5 4-3 6 5 2-8 6-5 3 4-6 5"],
  ["fruit-veg-flowers","Fruit & veg","ಹಣ್ಣು ಮತ್ತು ತರಕಾರಿ","M12 8Q1 4 4 15t8 5q5 5 8-5T12 8M12 8q-1-6 6-6-1 5-6 6L8 3"],
  ["hotels-lodges","Hotels","ಹೋಟೆಲ್‌ಗಳು","M3 5v16m18 0v-9q0-3-3-3h-6v7M3 16h18M9 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0"],
  ["places-of-worship","Worship","ಪ್ರಾರ್ಥನಾ ಸ್ಥಳಗಳು","M3 21h18M6 21v-9h12v9M4 12l8-8 8 8zM12 4V1m-2 20v-5h4v5"],
  ["malls-entertainment","Malls","ಮಾಲ್‌ಗಳು","M5 7h14l2 14H3zM9 10V5a3 3 0 0 1 6 0v5"],
  ["hospitals","Clinics","ಚಿಕಿತ್ಸಾಲಯಗಳು","M4 4h16v16H4zM12 8v8m-4-4h8"],
  ["pharmacies","Pharmacies","ಔಷಧ ಅಂಗಡಿಗಳು","M4 13l9-9a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7-7ZM9 8l7 7"],
  ["tuition-preschools","Preschool & tuition","ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್","M4 5h16v14H4zM12 6v13"],
  ["banks-atms","Banks & ATMs","ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ","M2 9l10-6 10 6H2M5 12v6m7-6v6m7-6v6M3 21h18"],
  ["gyms-yoga","Fitness & yoga","ಜಿಮ್ ಮತ್ತು ಯೋಗ","M2 10v4m3-7v10m14-10v10m3-7v4M5 12h14"],
  ["pet-care","Pet care","ಸಾಕುಪ್ರಾಣಿ ಆರೈಕೆ","M7 13q5-7 10 0t-5 7Q2 20 7 13M4 8v1m5-5v2m6-2v2m5 2v1"],
  ["transport-stops","Bus, metro & rail","ಸಾರಿಗೆ ನಿಲ್ದಾಣಗಳು","M5 18V6q0-3 7-3t7 3v12H5M5 12h14M8 15h1m6 0h1M7 18v3m10-3v3"],
  ["home-hardware","Home & hardware","ಮನೆ ಮತ್ತು ಹಾರ್ಡ್‌ವೇರ್","M3 21h18M5 21V11l7-6 7 6v10M9 21v-6h6v6M12 2v3"],
  ["parks","Parks","ಉದ್ಯಾನಗಳು","M12 21v-6m-7 6h14M12 3q-4 0-5 5-8 8 5 8t5-8q-1-5-5-5"],
] as const);

export function lakeCategories(key: string | null) {
  if (!key || !lakeTypes.some(([id]) => id === key)) return undefined;
  return key === "places-of-worship" ? [key,"temples"] : [key];
}

export function LakeGuide() {
  const kn = useLang().lang === "kn";
  const [expanded, setExpanded] = useState(false);
  const map = "/map?pilot=kodigehalli";
  return <section className="lake-guide" lang={kn ? "kn" : "en"} aria-labelledby="lake-heading">
    <div className="lake-scene">
      <div>
        <span>{kn ? "ಪ್ರಾಯೋಗಿಕ ಸೇವೆ · ಕೆಆರ್ ಪುರಂ" : "Pilot area · KR Puram"}</span>
        <h3 id="lake-heading">{kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ ಸುತ್ತಮುತ್ತ" : "Explore Kodigehalli"}</h3>
        <p>{kn ? "ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ನಿಂದ 1, 3 ಅಥವಾ 5 ಕಿಮೀ ಒಳಗಿನ ಸ್ಥಳಗಳನ್ನು ಹುಡುಕಿ." : "Explore places within 1, 3 or 5 km of Sowmya Sankalp Apartment."}</p>
        <Link to={map}>{kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ ನಕ್ಷೆ" : "Kodigehalli map"} <span aria-hidden>↗</span></Link>
      </div>
      <svg preserveAspectRatio="xMaxYMax slice" viewBox="0 0 420 200" aria-hidden="true">
        <circle cx="287" cy="75" r="52" fill="#ffce79"/>
        <path fill="#639c88" d="M30 145V99h41v46h12V68h32v75h32V92h16v-9h22v63h41V72h30v75h18v-37h43v35h26V89h38v53h39v45H30z"/>
        <path fill="#205744" d="M0 160Q17 115 62 134Q90 79 145 134Q205 92 237 136Q265 112 311 133Q329 86 371 118Q391 74 420 103V170H0Z"/>
        <path fill="#76bca8" d="M0 150Q100 136 208 150T420 144V200H0Z"/>
        <path stroke="#ffe6a6" strokeWidth="3" strokeLinecap="round" d="M267 162h46m-60 8h42m-14 9h46m-69 10h39"/>
        <path fill="#103f37" d="M0 150q80 11 161 50H0ZM420 163q-61 11-88 37h88Z"/>
        <path fill="none" stroke="#164336" strokeWidth="3" strokeLinecap="round" d="M153 45q8-3 14 5 4-9 14-10m6 22q6-2 10 4 4-7 11-8"/>
      </svg>
    </div>
    <div className="lake-types" id="lake-types">
      {lakeTypes.slice(0,expanded ? undefined : 6).map(([id,en,local,path]) =>
        <Link key={id} to={map+"&view=list&category="+id}>
          <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={path}/></svg>
          {kn ? local : en}
        </Link>)}
    </div>
    <button type="button" aria-controls="lake-types" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {expanded ? (kn ? "ಕಡಿಮೆ ತೋರಿಸಿ ↑" : "Show fewer ↑") : (kn ? "ಎಲ್ಲ "+lakeTypes.length+" ವಿಭಾಗಗಳು ↓" : "All "+lakeTypes.length+" categories ↓")}
    </button>
    <Link className="btn m-3" to="/neighbourhood">{kn ? "ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್" : "My apartment"} →</Link>
    <Link className="btn m-3 border-[#e7af43] bg-[#ffdb92] font-bold text-[#103e35] shadow-md hover:bg-[#ffcf70] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#105943]" to="/neighbourhood?tab=home">
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 21h20M4 21V9l5-4 5 4v12M8 21v-6h2v6M14 11h6v10M8 10h2m7 5h.5m-.5 3h.5"/>
      </svg>
      {kn ? "ನನ್ನ ಸುತ್ತಮುತ್ತ" : "My neighbourhood"} <span aria-hidden="true">→</span>
    </Link>
    <CommunityLinks/>
  </section>;
}

export function CommunityLinks() {
  const kn = useLang().lang === "kn";
  return <nav className="lake-actions" aria-label={kn ? "ಸ್ಥಳೀಯ ಸಹಭಾಗಿತ್ವ" : "Get involved"}>
    {[
      ["/list-your-shop","List your business","ನಿಮ್ಮ ವ್ಯಾಪಾರ ಸೇರಿಸಿ"],
      ["/society/space","Join your community","ನಿಮ್ಮ ಸಮುದಾಯ ಸೇರಿ"],
      ["/society","Register an association","ಸಂಘ ನೋಂದಾಯಿಸಿ"],
      ["/contact?type=correction","Report a correction","ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ"],
    ].map(([url,en,local])=><Link key={url} to={url}>{kn ? local : en} <span aria-hidden>→</span></Link>)}
  </nav>;
}
