import { forApp } from "../inApp";
import {useState} from "react";
import type {LocalRow} from "./areaData";
import {exactSpot,localMapUrl} from "./localRetail";
import {hasPosition,metresBetween,type Origin} from "./myApartment";
import {openNow} from "./placeDetails";
import {categoryLabel} from "./PilotStart";

const choices=forApp(["kirana","pharmacies","bakeries","fruit-veg-flowers","banks-atms","stationery-gifts","restaurants","salons"]);
type Stop={r:LocalRow;lat:number;lon:number;distance:number};
function findPair(home:Origin,rows:LocalRow[],first:string,second:string,limit:number,open:boolean,kn:boolean){
  if(!hasPosition(home))return;
  const left:Stop[]=[],right:Stop[]=[];
  for(const r of rows){
    if(r.category!==first&&r.category!==second)continue;
    const pin=exactSpot(r);
    if(!pin||open&&!openNow(r.id,kn)?.open)continue;
    const [lat,lon]=pin;
    const distance=metresBetween(home,{lat,lon});
    if(distance<=limit)(r.category===first?left:right).push({r,lat,lon,distance});
  }
  if(!left.length||!right.length)return;
  let best:{a:Stop;b:Stop;gap:number;total:number}|undefined;
  for(const a of left)for(const b of right){
    if(a.r.id===b.r.id)continue;
    const gap=metresBetween(a,b);
    const total=a.distance+gap+b.distance;
    if(!best||total<best.total)best={a,b,gap,total};
  }
  if(!best)return;
  // Baseline uses the nearest eligible place in each category independently.
  const nearest=(list:Stop[])=>Math.min(...list.map(s=>s.distance));
  return {...best,separate:2*(nearest(left)+nearest(right))};
}

export function ErrandPair({home,rows,radius,kn}:{home:Origin;rows:LocalRow[];radius:number;kn:boolean}){
  const [first,setFirst]=useState("kirana"),[second,setSecond]=useState(choices[1]);
  const [open,setOpen]=useState(false);
  const t=(en:string,k:string)=>kn?k:en;
  const pair=findPair(home,rows,first,second,radius*1000,open,kn);
  const metres=(n:number)=>Math.round(n).toLocaleString("en-IN")+" m";
  return <details className="nt-panel errands">
    <summary className="font-bold cursor-pointer">{t("Two errands, one trip","ಎರಡು ಕೆಲಸ ಒಂದೇ ಪ್ರಯಾಣ")}</summary>
    <p>{t("Find the shortest straight-line loop from","ಕಡಿಮೆ ನೇರ ಅಂತರದ ಸುತ್ತು")} {home.name} · {radius} km</p>
    <div className="grid grid-cols-2 gap-2">{[first,second].map((id,i)=>
      <label key={i} className="min-w-0 text-sm flex-col">{t("Stop","ನಿಲ್ದಾಣ")} {i+1}
        <select className="hg-find" value={id} onChange={e=>(i?setSecond:setFirst)(e.target.value)}>
          {choices.map(c=><option key={c} value={c} disabled={c===(i?first:second)}>{categoryLabel(c,kn)}</option>)}
        </select>
      </label>)}</div>
    <label className="flex gap-2"><input type="checkbox" checked={open} onChange={e=>setOpen(e.target.checked)}/>{t("Open now by listed hours","ಸಮಯದ ಪ್ರಕಾರ ಈಗ ತೆರೆದಿವೆ")}</label>
    <div aria-live="polite">
      {pair?<><div className="my-3 rounded-2xl bg-leaf-800 p-4 text-white">
        <strong>{metres(pair.total)} · {t("one loop","ಒಂದು ಸುತ್ತು")}</strong>
        <div>{metres(pair.separate)} · {t("two separate return trips","ಎರಡು ಪ್ರತ್ಯೇಕ ಪ್ರಯಾಣ")}</div>
      </div>
      {[pair.a,pair.b].map(({r},i)=><div key={r.id} className="mb-3">
        <small>{i?metres(pair.gap)+t(" from stop 1"," ಮೊದಲ ಸ್ಥಳದಿಂದ"):metres(pair.a.distance)+t(" from start"," ಆರಂಭದಿಂದ")}</small>
        <a href={localMapUrl(r)} target="_blank" rel="noreferrer">{i+1}. {r.name} ↗</a>
        <small>{openNow(r.id,kn)?.text??t("Hours unknown","ಸಮಯ ತಿಳಿದಿಲ್ಲ")}</small>
      </div>)}
      <strong>{metres(pair.b.distance)} · {t("back to start","ಆರಂಭಕ್ಕೆ ಹಿಂತಿರುಗಿ")}</strong></>:
      <p>{!hasPosition(home)?t("Choose a start with a map pin.","ಸ್ಥಳವಿರುವ ಆರಂಭ ಆರಿಸಿ."):t("No mapped pair meets these filters. Try a wider radius or another category.","ಜೋಡಿ ಸಿಗಲಿಲ್ಲ. ವ್ಯಾಪ್ತಿ ಅಥವಾ ವಿಭಾಗ ಬದಲಿಸಿ.")}</p>}
    </div>
    <small>{t("Only mapped stops are compared. Roads, gates and actual walking distances may differ.","ನಕ್ಷೆಯಲ್ಲಿರುವ ಸ್ಥಳಗಳು ಮಾತ್ರ. ರಸ್ತೆ ಮತ್ತು ನಡಿಗೆಯ ದೂರ ಬದಲಾಗಬಹುದು.")}</small>
  </details>;
}
