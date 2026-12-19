import {useState} from "react";
import type {LocalRow} from "./areaData";
import {exactSpot} from "./localRetail";
import {ImHere} from "./ImHere";

export function StreetPins({rows,kn}:{rows:LocalRow[];kn:boolean}){
  const t=(en:string,k:string)=>kn?k:en;
  const [street,setStreet]=useState("");
  const [sent,setSent]=useState<Record<string,string>>({});
  const groups=new Map<string,LocalRow[]>();
  for(const r of rows){
    const area=r.area.trim();
    if(area)groups.set(area,[...(groups.get(area)??[]),r]);
  }
  const options=[...groups].map(([name,items])=>({name,items,missing:items.filter(r=>!exactSpot(r))}))
    .filter(x=>x.missing.length||x.name===street)
    .sort((a,b)=>b.missing.length-a.missing.length||a.name.localeCompare(b.name));
  const group=options.find(x=>x.name===street)??options[0];
  if(!group)return null;
  const count=group.items.length-group.missing.length;
  const submissions=Object.keys(sent).length;
  return <details className="nt-panel street-pins">
    <summary className="cursor-pointer font-bold">{t("Help map your street","ನಿಮ್ಮ ರಸ್ತೆ ಗುರುತಿಸಿ")}</summary>
    <p>{t("A shop without a pin can be missing from home comparisons and errand plans.","ಸ್ಥಳವಿಲ್ಲದ ಅಂಗಡಿಗಳು ಹೋಲಿಕೆ ಮತ್ತು ಯೋಜನೆಯಲ್ಲಿ ಕಾಣಿಸದಿರಬಹುದು.")}</p>
    <select className="hg-find" aria-label={t("Street or landmark","ರಸ್ತೆ ಅಥವಾ ಗುರುತು")} value={group.name} onChange={e=>setStreet(e.target.value)}>
      {options.map(o=><option key={o.name} value={o.name}>{o.name} ({o.missing.length})</option>)}
    </select>
    <strong>{count}/{group.items.length} {t("shops mapped in this area","ಅಂಗಡಿ ಸ್ಥಳ ಗುರುತಿಸಲಾಗಿದೆ")}</strong>
    <progress className="w-full accent-green-800" max={group.items.length} value={count}/>
    <small>{t("Only confirm at the shop entrance. After confirmation your GPS pin and device identifier go to Mana Ooru for review.","ಅಂಗಡಿಯ ಬಳಿ ಮಾತ್ರ ದೃಢೀಕರಿಸಿ. ನಿಮ್ಮ ಸ್ಥಳ ಮತ್ತು ಸಾಧನದ ಗುರುತು ಪರಿಶೀಲನೆಗೆ ಹೋಗುತ್ತದೆ.")}</small>
    {submissions>0&&<p role="status">{t("Contributions this visit","ಈ ಭೇಟಿಯ ಕೊಡುಗೆಗಳು")} · {submissions} {submissions>=3?t("★ Street helper","★ ರಸ್ತೆ ಸಹಾಯಕ"):""}</p>}
    {group.missing.map(r=><div className="my-3 border-t border-clay pt-3" key={r.id}>
      <strong>{r.name}</strong>
      {sent[r.id]?<small>{sent[r.id]}</small>:<ImHere id={r.id} name={r.name} kn={kn} located={false}
        onSubmitted={saved=>setSent(old=>({...old,[r.id]:saved?t("Pin saved","ಉಳಿಸಲಾಗಿದೆ"):t("Waiting for another resident to confirm","ಇನ್ನೊಂದು ದೃಢೀಕರಣ ಬೇಕು")}))}/>}
    </div>)}
  </details>;
}
