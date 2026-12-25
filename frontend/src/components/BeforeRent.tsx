import { forApp } from "../inApp";
import {useMemo,useState} from "react";
import {ANCHOR,metresBetween} from "./myApartment";
import {exactSpot,localMapUrl} from "./localRetail";
import {categoryLabel} from "./PilotStart";
import type {LocalRow} from "./areaData";

const categories=forApp(["schools","kirana","pharmacies","tuition-preschools","banks-atms","bakeries"]);
const money=(amount:number)=>"₹"+amount.toLocaleString("en-IN");
const blank=["","",""];
const total=(values:string[])=>values.every((v,i)=>/^\d{1,8}$/.test(v)&&(i!==0||Number(v)>0))
  ?values.reduce((n,v)=>n+Number(v),0):null;

export function BeforeRent({rows,kn,radius,homeId}:{rows:LocalRow[];kn:boolean;radius:number;homeId:string}){
  const t=(en:string,k:string)=>kn?k:en;
  const {homes,places}=useMemo(()=>{
    const homes=[ANCHOR];
    const places:{row:LocalRow;lat:number;lon:number}[]=[];
    for(const r of rows){
      const pin=exactSpot(r);
      if(!pin)continue;
      const [lat,lon]=pin;
      if(r.category==="apartments"){
        if(!/^sowmya sankalp( apartment)?$/i.test(r.name))homes.push({id:r.id,name:r.name,lat,lon,band:r.band});
      }else if(categories.includes(r.category))places.push({row:r,lat,lon});
    }
    homes.sort((a,b)=>a.name.localeCompare(b.name));
    return {homes,places};
  },[rows]);
  const [ids,setIds]=useState(()=>[homes.some(h=>h.id===homeId)?homeId:ANCHOR.id,""]);
  const [costs,setCosts]=useState([blank,blank]);
  const [needs,setNeeds]=useState(categories.slice(0,3));
  const selected=ids.map(id=>homes.find(h=>h.id===id));
  const [a,b]=costs.map(total);
  const diff=a!==null&&b!==null&&selected.every(Boolean)?a-b:null;
  const nearby=useMemo(()=>ids.map(id=>{
    const h=homes.find(x=>x.id===id);
    if(!h)return [];
    return places.map(p=>({row:p.row,m:metresBetween(h,p)})).filter(p=>p.m<=radius*1000).sort((x,y)=>x.m-y.m);
  }),[homes,places,ids,radius]);
  return <section className="rent-check">
    <h2>{t("Before you rent","ಬಾಡಿಗೆಗೆ ಮುನ್ನ")}</h2>
    <p>{t("Compare two homes using your own monthly costs. Entries stay on this screen.","ನಿಮ್ಮ ತಿಂಗಳ ಖರ್ಚಿನಿಂದ ಎರಡು ಮನೆ ಹೋಲಿಸಿ. ವಿವರಗಳು ಇಲ್ಲಿ ಮಾತ್ರ.")}</p>
    {selected.map((h,i)=><div key={i} className="hg-box">
      <label className="font-bold">{t("Home","ಮನೆ")} {i?"B":"A"}
        <select className="hg-find w-full" value={h?.id??""} onChange={e=>{
          setIds(ids.map((id,j)=>i===j?e.target.value:id));
          setCosts(costs.map((v,j)=>i===j?blank:v));
        }}>
          <option value="">{t("Choose a mapped apartment","ನಕ್ಷೆಯಲ್ಲಿನ ಮನೆ ಆರಿಸಿ")}</option>
          {homes.map(o=><option key={o.id} disabled={o.id===ids[1-i]} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      {h&&<><div className="my-3 grid grid-cols-3 gap-2">{[t("Rent","ಬಾಡಿಗೆ"),t("Upkeep","ನಿರ್ವಹಣೆ"),t("Travel","ಪ್ರಯಾಣ")].map((label,k)=>
        <label key={k} className="min-w-0 text-sm">{label} ₹
          <input className="input w-full min-w-0" inputMode="numeric" maxLength={8} placeholder="—" value={costs[i][k]}
            onChange={e=>{const v=e.target.value;if(/^\d*$/.test(v))setCosts(costs.map((c,j)=>i===j?c.map((old,n)=>n===k?v:old):c));}}/>
        </label>)}</div>
        {total(costs[i])!==null?<strong>{money(total(costs[i])!)} / {t("month","ತಿಂಗಳು")}</strong>:<small>{t("Enter all three amounts. Use 0 if there is no charge.","ಎಲ್ಲ ಮೊತ್ತ ನಮೂದಿಸಿ. ಖರ್ಚಿಲ್ಲದಿದ್ದರೆ 0.")}</small>}</>}
    </div>)}
    {diff!==null&&<div role="status" className="rounded-2xl bg-leaf-800 p-4 text-white">
      <strong>{diff===0?t("Same monthly cost","ಸಮಾನ ಖರ್ಚು"):(diff<0?"A":"B")+" · "+money(Math.abs(diff))+t(" less per month"," ತಿಂಗಳಿಗೆ ಕಡಿಮೆ")}</strong>
      {!!diff&&<div>{money(Math.abs(diff)*12)} {t("difference over 12 months","ವರ್ಷದ ವ್ಯತ್ಯಾಸ")}</div>}
    </div>}
    <h2>{t("Daily needs around each home","ಪ್ರತಿ ಮನೆಯ ಬಳಿ")} · {radius} km</h2>
    <small>{t("Closest mapped places by straight-line distance. Missing pins can leave gaps. Change the radius above.","ನೇರ ಅಂತರ. ನಕ್ಷೆಯಲ್ಲಿ ಇಲ್ಲದ ಸ್ಥಳಗಳು ಕಾಣಿಸುವುದಿಲ್ಲ.")}</small>
    <div className="hg-chips">{categories.map(c=><button key={c} aria-pressed={needs.includes(c)} disabled={needs.length===1&&needs.includes(c)}
      onClick={()=>setNeeds(needs.includes(c)?needs.filter(n=>n!==c):[...needs,c])}>{categoryLabel(c,kn)}</button>)}</div>
    {needs.map(c=><div className="hg-box" key={c}><strong>{categoryLabel(c,kn)}</strong>
      {selected.map((h,i)=>{
        const p=nearby[i].find(v=>v.row.category===c);
        return h&&<div key={i} className="mt-2 text-sm">{i?"B":"A"} · {p?<a href={localMapUrl(p.row)} target="_blank" rel="noreferrer">{p.row.name} · {Math.round(p.m)} m ↗</a>:t("No mapped match","ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ")}</div>;
      })}</div>)}
  </section>;
}
