import { addLink, isShopKind } from "./AddPlace";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { localMapUrl } from "./localRetail";
import { ShopIcon } from "./ShopIcon";
import { useFarPlaces } from "./areaData";
import { createGuideSearch, directory, downloadGuide, findEntries, groupKeys, groups, landmarks, type Entry } from "./shopDirectory";
import "./shop-guide.css";

function Result({item,kn}:{item:Entry;kn:boolean}){
  const query=new URLSearchParams({type:"correction",shop:item.name,locality:item.area,mapRef:item.id});
  return <div className="guide-result">
    <ShopIcon kind={item.type}/>
    <div><strong>{item.name}</strong><small>{item.area}</small>
      <Link to={"/contact?"+query}>{kn?"ತಿದ್ದುಪಡಿ":"Edit info"}</Link>
    </div>
    <a target="_blank" rel="noreferrer" aria-label={(kn?"ನಕ್ಷೆ ":"Map for ")+item.name+" · "+item.area}
      href={localMapUrl(item)}>
      {kn?"ನಕ್ಷೆ":"Map"} ↗</a>
  </div>;
}

function Coverage({kn}:{kn:boolean}){
  const [origin,setOrigin]=useState(0);
  const [radius,setRadius]=useState(1000);
  const home=landmarks[origin];
  useFarPlaces(true); // coverage counts every place, not only the nearby ones
  const included=directory.filter(s=>s.band+home.offset<=radius);
  return <section className="guide-coverage">
    <h3>{kn?"ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ವ್ಯಾಪ್ತಿ":"Apartment coverage"}</h3>
    <label>{kn?"ಹೆಗ್ಗುರುತು":"Apartment or landmark"}
      <select className="input" value={origin} onChange={e=>setOrigin(Number(e.target.value))}>
        {landmarks.map((l,i)=><option key={l.name} value={i}>{l.name}</option>)}
      </select>
    </label>
    <div className="guide-radius">
      {[500,1000,3000,5000].map(m=><button type="button" key={m} aria-pressed={m===radius} onClick={()=>setRadius(m)}>{m<1000?"500 m":m/1000+" km"}</button>)}
    </div>
    <strong role="status">{included.length} / {directory.length} {kn?"ಸ್ಥಳೀಯ ಪಟ್ಟಿಗಳು":"local references"}</strong>
    <p>{kn?"ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ ಅಂಗಡಿ ಮತ್ತು ಹೆಗ್ಗುರುತಿನ ಅಂದಾಜು ದೂರಗಳ ಮೊತ್ತದ ಆಧಾರದ ಮೇಲೆ. ಸಮೀಪದ ಕೆಲವು ಅಂಗಡಿಗಳು ತಪ್ಪಿರಬಹುದು.":"Estimates use each place’s distance band plus the landmark’s approximate distance from Sowmya Sankalp. Nearby places can be missed. Counts exclude the separate OpenStreetMap layer."}</p>
    {groupKeys.map(k=>{
      const entries=included.filter(s=>s.category===k);
      return <details key={home.name+k+radius}>
        <summary><ShopIcon kind={k}/>{groups[k][kn?1:0]}<b>{entries.length}</b></summary>
        {entries.map(s=><Result key={s.id} item={s} kn={kn}/>)}
        <Link className="guide-add" to={isShopKind(k)?addLink("shop","",k):"/add-place?"+new URLSearchParams({category:k,landmark:home.name})}>
          + {!["kirana","bakeries","fruit-veg-flowers","salons","restaurants","pharmacies","cafes-juice","auto-repair","stationery-gifts"].includes(k)?(kn?"ಸ್ಥಳ ಸೂಚಿಸಿ":"Suggest a place"):kn?"ತಪ್ಪಿದ ಅಂಗಡಿ ಸೇರಿಸಿ":"Report a missing shop"}</Link>
      </details>;
    })}
  </section>;
}

export function ShopGuide({kn,children}:{kn:boolean;children:ReactNode}){
  const [term,setTerm]=useState("");
  const [coverage,setCoverage]=useState(false);
  const query=term.trim();
  const engine=useQuery({queryKey:["kodigehalli-guide-search"],queryFn:createGuideSearch,
    enabled:!!query,staleTime:Infinity,retry:false});
  const hits=query?findEntries(query,engine.data):[];
  const placeholder=kn?"ಸ್ಥಳ, ಶಾಲೆ ಅಥವಾ ಸೇವೆ ಹುಡುಕಿ":"Search places, schools or services";
  return <>
    <div className="guide-search">
      <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" maxLength={100} value={term} aria-label={placeholder} placeholder={placeholder}
        onChange={e=>{setTerm(e.target.value);setCoverage(false)}}/>
    </div>
    <div className="guide-tools">
      <button type="button" aria-expanded={coverage} onClick={()=>{setTerm("");setCoverage(!coverage)}}>
        {coverage?(kn?"← ಹಿಂದಕ್ಕೆ":"← Back to shops"):(kn?"ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ವ್ಯಾಪ್ತಿ":"Apartment coverage")}</button>
      <button type="button" onClick={()=>downloadGuide(kn)}>{kn?"ಆಫ್‌ಲೈನ್ ಪ್ರತಿ":"Offline copy"} ↓</button>
    </div>
    {query?<section className="guide-hits" data-engine={engine.data?"rust":"js"}>
      <div className="guide-tools"><strong role="status">{kn?"ಫಲಿತಾಂಶಗಳು":"Results"} · {hits.length}</strong>
        <button type="button" onClick={()=>setTerm("")}>{kn?"ತೆರವು":"Clear search"}</button></div>
      <p>{kn?"ಕೊಡಿಗೇಹಳ್ಳಿ · ಸ್ಥಳೀಯ ಮಾಹಿತಿ, ಪರಿಶೀಲಿಸಿಲ್ಲ":"Across the Kodigehalli guide · Unverified local references"}</p>
      {engine.isFetching && <small>{kn?"ಹುಡುಕಲಾಗುತ್ತಿದೆ…":"Checking spelling variants…"}</small>}
      {hits.map(s=><Result key={s.id} item={s} kn={kn}/>)}
      <Link className="guide-add" to={"/add-place?"+new URLSearchParams({name:query})}>+ {kn?"ತಪ್ಪಿದ ಅಂಗಡಿ ಸೇರಿಸಿ":"Report a missing shop"}</Link>
    </section>:coverage?<Coverage kn={kn}/>:children}
  </>;
}
