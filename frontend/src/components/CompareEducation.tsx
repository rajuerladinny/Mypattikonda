import { useState } from "react";
import { Link } from "react-router-dom";
import type { LocalRow } from "./areaData";
import { localMapUrl } from "./localRetail";
import { phoneOf } from "./placeDetails";
import { correction } from "./BusinessReview";

// Official records checked 19 December 2026. Never transfer facts to another
// campus by matching a chain name. Omit year- or grade-specific claims.
export const campuses:Record<string,{cbse?:string;vtu?:string;phone:string;source:string}>={
  ChIJbYq24LgRrjsRd8U1q0junJA:{cbse:"831493",phone:"+916366236142",source:"https://sristiglobalschool.com/mandatory-disclosure/"},
  ChIJjRqiiM0RrjsRORGlejLfBNg:{cbse:"830127",phone:"+919902627483",source:"https://lakemontfortschool.ac.in/contact.php"},
  "ChIJyU1zDpIRrjsR6GObMkmd3-8":{vtu:"https://www.gopalancolleges.com/gcem/affiliation.html",phone:"+918042229748",source:"https://www.gopalancolleges.com/gcem/contact.html"},
  ChIJNY6Fq64RrjsR7WGVN9809fg:{vtu:"https://engg.cambridge.edu.in/wp-content/uploads/2025/05/Process-Autonomous-scheme-Final-1.pdf",phone:"+919731998888",source:"https://engg.cambridge.edu.in/contact-us/"},
};
const kinds=["schools","colleges","tuition-preschools"];
const key="mana-ooru:education-notes:bengaluru";
const fields=["fee","bus","admission"] as const;
type Notes=Record<string,Partial<Record<typeof fields[number],string>>>;

export function CompareEducation({rows,kn}:{rows:LocalRow[];kn:boolean}){
  const t=(a:string,b:string)=>kn?b:a;
  const [kind,setKind]=useState(kinds[0]);
  const [choices,choose]=useState<string[]>([]);
  const [notes,setNotes]=useState<Notes>(()=>{
    try{const saved=JSON.parse(localStorage.getItem(key)??"{}");return saved&&typeof saved==="object"?saved:{};}catch{return {};}
  });
  const [failed,setFailed]=useState(false);
  const list=rows.filter(r=>r.category===kind);
  const first=list.find(r=>r.id===choices[0])??list[0];
  const second=list.find(r=>r.id===choices[1]&&r!==first)??list.find(r=>r!==first);
  const names=[t("Annual fees","ವಾರ್ಷಿಕ ಶುಲ್ಕ"),t("Transport","ಸಾರಿಗೆ"),t("Admissions","ಪ್ರವೇಶ")];
  const unknown=t("Check with office","ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ");
  const pair=[first,second].filter((r):r is LocalRow=>!!r);
  return <div className="edu-pair">
    <h2>{t("Compare education","ಶಿಕ್ಷಣ ಹೋಲಿಕೆ")}</h2>
    <div className="hg-chips">{kinds.map((c,i)=><button key={c} aria-pressed={kind===c} onClick={()=>{setKind(c);choose([]);}}>
      {[t("Schools","ಶಾಲೆಗಳು"),t("Colleges","ಕಾಲೇಜುಗಳು"),t("Preschools & tuition","ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್")][i]}</button>)}</div>
    {list.length<2&&<p>{t("Fewer than two listings here. Try a wider radius.","ಎರಡಕ್ಕಿಂತ ಕಡಿಮೆ ಫಲಿತಾಂಶಗಳು. ವ್ಯಾಪ್ತಿ ಹೆಚ್ಚಿಸಿ.")}</p>}
    {!!pair.length&&<>
      <div className="edu-columns">{pair.map((r,i)=><div key={r.id}>
        <select aria-label={t("Choose institution ","ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ ")+(i+1)} value={r.id} onChange={e=>{
          const next=pair.map(p=>p.id);
          next[i]=e.target.value;
          choose(next);
        }}>
          {list.map(o=><option key={o.id} value={o.id} disabled={pair[1-i]?.id===o.id}>{o.name} · {o.area}</option>)}
        </select>
        <strong>{r.name}</strong><small>{r.area}</small>
      </div>)}</div>
      <h3>{t("Distance from start","ಆರಂಭದಿಂದ ದೂರ")}</h3>
      <div className="edu-columns">{pair.map(r=><a key={r.id} href={localMapUrl(r)} target="_blank" rel="noreferrer">{t("Within","ಒಳಗೆ")} {r.band<1000?r.band+" m":r.band/1000+" km"} →</a>)}</div>
      <h3>{t("Board or affiliation","ಮಂಡಳಿ ಅಥವಾ ಮಾನ್ಯತೆ")}</h3>
      <div className="edu-columns">{pair.map(r=><div key={r.id}>{campuses[r.id]?.vtu?
        <a href={campuses[r.id].vtu} target="_blank" rel="noreferrer">VTU</a>:campuses[r.id]?.cbse?
        <a href={"https://saras.cbse.gov.in/SARAS/AffiliatedList/AfflicationDetails/"+campuses[r.id].cbse} target="_blank" rel="noreferrer">CBSE · {campuses[r.id].cbse}</a>:unknown}</div>)}</div>
      <h3>{t("Contact","ಸಂಪರ್ಕ")}</h3>
      <div className="edu-columns">{pair.map(r=>{
        const campus=campuses[r.id],phone=campus?.phone??phoneOf(r.id);
        return <div key={r.id}>{phone?<a href={"tel:"+phone}>{phone}</a>:unknown}
          {campus&&<small><a href={campus.source} target="_blank" rel="noreferrer">{t("Official source","ಅಧಿಕೃತ ಮೂಲ")} →</a></small>}</div>;
      })}</div>
      {fields.map((f,i)=><div key={f}><h3>{names[i]}</h3>
        <div className="edu-columns">{pair.map(r=><div key={r.id}>{notes[r.id]?.[f]?<><small>{t("Your note","ನಿಮ್ಮ ಟಿಪ್ಪಣಿ")}</small>{notes[r.id][f]}</>:unknown}</div>)}</div>
      </div>)}
      <details><summary>{t("Add private notes","ಖಾಸಗಿ ಟಿಪ್ಪಣಿ ಸೇರಿಸಿ")}</summary>
        <p>{failed?t("Storage unavailable. Notes last this visit only.","ಈ ಬಾರಿ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ."):t("Saved on this device. Include the grade and year. Clear a field to remove your note.","ಈ ಸಾಧನದಲ್ಲಿ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ. ತರಗತಿ ಮತ್ತು ವರ್ಷ ಬರೆಯಿರಿ.")}</p>
        {pair.map(r=><fieldset key={r.id}><legend>{r.name}</legend>{fields.map((f,i)=><label key={f}>{names[i]}
          <input className="hg-find" maxLength={90} value={notes[r.id]?.[f]??""} onChange={e=>{
            const next={...notes,[r.id]:{...notes[r.id],[f]:e.target.value}};
            setNotes(next);
            try{localStorage.setItem(key,JSON.stringify(next));setFailed(false);}catch{setFailed(true);}
          }}/></label>)}</fieldset>)}
      </details>
      <div className="edu-columns">{pair.map(r=><Link key={r.id} to={correction(r,"education")}>{t("Suggest details","ವಿವರ ಸೂಚಿಸಿ")} →</Link>)}</div>
    </>}
  </div>;
}
