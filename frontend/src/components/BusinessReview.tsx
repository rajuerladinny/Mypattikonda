import { StreetPins } from "./StreetPins";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { LocalRow } from "./areaData";
import { exactSpot, localMapUrl, shopKey } from "./localRetail";
import { metresBetween } from "./myApartment";
import { ImHere } from "./ImHere";
import { phoneOf, openNow } from "./placeDetails";
import { placeMatcher } from "./placeMatch";
import { isShopKind } from "./AddPlace";

// One character inserted, deleted or substituted. Preserve numeric branch IDs.
function spellingVariant(a:string,b:string):boolean{
  if(a.length>b.length)return spellingVariant(b,a);
  if(a.length<8||b.length-a.length>1||a===b||a.replace(/\D/g,"")!==b.replace(/\D/g,""))return false;
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  return a.slice(i+Number(a.length===b.length))===b.slice(i+1);
}
function pairs(rows:LocalRow[]){
  const groups=new Map<string,LocalRow[]>();
  const sites=new Map<string,LocalRow[]>();
  const hits:{a:LocalRow;b:LocalRow;distance?:number;variant?:boolean}[]=[];
  for(const b of rows){
    const name=shopKey(b.name);
    if(name.length<4)continue;
    const pin=exactSpot(b);
    if(pin&&name.length>=8){
      // Block by category and rounded length before checking precise coordinates.
      for(const len of [name.length-1,name.length,name.length+1]){
        for(const a of sites.get(b.category+"/"+len)??[]){
          if(a.id===b.id||!spellingVariant(shopKey(a.name),name))continue;
          const other=exactSpot(a)!;
          const metres=metresBetween({lat:other[0],lon:other[1]},{lat:pin[0],lon:pin[1]});
          if(metres<=50)hits.push({a,b,distance:Math.round(metres),variant:true});
        }
      }
      const bucket=b.category+"/"+name.length;
      sites.set(bucket,[...(sites.get(bucket)??[]),b]);
    }
    const key=b.category+"/"+name;
    const group=groups.get(key)??[];
    for(const a of group){
      if(a.id===b.id)continue;
      const x=exactSpot(a),y=exactSpot(b);
      const distance=x&&y?Math.round(metresBetween({lat:x[0],lon:x[1]},{lat:y[0],lon:y[1]})):undefined;
      // Distinct branches are common. Even a strong match needs a human decision.
      if(distance!==undefined && distance>100)continue;
      if(distance===undefined && Math.abs(a.band-b.band)>250)continue;
      hits.push({a,b,distance});
    }
    group.push(b);
    groups.set(key,group);
  }
  return hits.sort((a,b)=>Number(!!b.variant)-Number(!!a.variant));
}

export function correction(row:LocalRow,topic:string,other?:LocalRow){
  const params=new URLSearchParams({type:"correction",shop:row.name,locality:row.area,mapRef:row.id,review:topic});
  if(other){params.set("otherId",other.id);params.set("otherArea",other.area);}
  return "/contact?"+params;
}

export function BusinessReview({rows,kn}:{rows:LocalRow[];kn:boolean}){
  const t=(a:string,b:string)=>kn?b:a;
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(5);
  const businesses=rows.filter(r=>isShopKind(r.category));
  const matches=useMemo(()=>pairs(businesses),[rows]);
  const [variants,setVariants]=useState(false);
  const review=variants?matches.filter(x=>x.variant):matches;
  const search=placeMatcher(query);
  const list=businesses.filter(r=>!query.trim()||search(r));
  return <>
    <h2>{t("Check a business","ಅಂಗಡಿ ಪರಿಶೀಲಿಸಿ")}</h2>
    <p>{t("Same names can mean separate branches. Editors review each report before making changes.","ಒಂದೇ ಹೆಸರಿನ ಬೇರೆ ಶಾಖೆಗಳಿರಬಹುದು. ಸಂಪಾದಕರು ವರದಿ ಪರಿಶೀಲಿಸುತ್ತಾರೆ.")}</p>
    <StreetPins rows={businesses} kn={kn}/>
    <h3>{t("Possible duplicates","ಒಂದೇ ರೀತಿಯ ಹೆಸರುಗಳು")} · {matches.length}</h3>
    <div className="hg-chips">
      <button aria-pressed={!variants} onClick={()=>setVariants(false)}>{t("All pairs","ಎಲ್ಲ ಜೋಡಿ")}</button>
      <button aria-pressed={variants} onClick={()=>setVariants(true)}>{t("Similar spelling","ಸಮಾನ ಹೆಸರು")} · {matches.filter(x=>x.variant).length}</button>
    </div>
    {variants&&!review.length&&<p>{t("No spelling variants with pins within 50 m.","50 ಮೀ ಒಳಗೆ ಸಮಾನ ಹೆಸರುಗಳಿಲ್ಲ.")}</p>}
    {review.map(({a,b,distance,variant})=><div key={a.id+b.id} className="hg-box">
      <strong>{a.name}</strong>
      {variant&&<><small>{t("One character differs","ಒಂದು ಅಕ್ಷರ ವ್ಯತ್ಯಾಸ")}</small><strong>{b.name}</strong></>}
      <small>{distance===undefined?t("Same name · location check needed","ಒಂದೇ ಹೆಸರು · ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ"):t("Pins apart by ","ಅಂತರ ")+distance+" m"}</small>
      {[a,b].map(r=><a key={r.id} className="hg-branch" target="_blank" rel="noreferrer" href={localMapUrl(r)}>{r.area} ↗</a>)}
      <Link className="hg-action" to={correction(a,"duplicate",b)}>{t("Report as duplicate","ನಕಲು ಎಂದು ವರದಿ ಮಾಡಿ")} →</Link>
    </div>)}
    <h3>{t("Verify details","ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ")}</h3>
    <input className="hg-find" type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(5);}}
      aria-label={t("Find a business","ಅಂಗಡಿ ಹುಡುಕಿ")} placeholder={t("Shop name or landmark","ಅಂಗಡಿ ಅಥವಾ ಸ್ಥಳ")}/>
    {!list.length&&<p>{t("No businesses match here.","ಹೊಂದುವ ಅಂಗಡಿಗಳಿಲ್ಲ.")} <Link to="/add-place">{t("Suggest one","ಸೂಚಿಸಿ")}</Link></p>}
    {list.slice(0,page).map(r=><div key={r.id} className="hg-box">
      <strong>{r.name}</strong><small>{r.area}</small>
      <small>{phoneOf(r.id)??t("Phone missing","ಫೋನ್ ಇಲ್ಲ")} · {openNow(r.id,kn)?.text??t("Hours unknown","ಸಮಯ ತಿಳಿದಿಲ್ಲ")}</small>
      <small>{r.pos==="owner"?t("Owner pin","ಮಾಲೀಕರ ಸ್ಥಳ"):r.pos==="residents"?t("Resident-confirmed pin","ನಿವಾಸಿಗಳು ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳ"):exactSpot(r)?t("Mapped location","ನಕ್ಷೆಯ ಸ್ಥಳ"):t("Pin needs checking","ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ")}</small>
      <div className="hg-links">
        <Link to={correction(r,"business")}>{t("Update details","ವಿವರ ತಿದ್ದಿ")}</Link>
        <ImHere id={r.id} name={r.name} kn={kn} located={!!exactSpot(r)}/>
      </div>
    </div>)}
    {list.length>page&&<button className="hg-cta" onClick={()=>setPage(page+10)}>{t("More businesses","ಇನ್ನಷ್ಟು ಅಂಗಡಿಗಳು")}</button>}
  </>;
}
