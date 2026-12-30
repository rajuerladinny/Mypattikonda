import { ShopIcon } from "./ShopIcon";
import { rankShops, useNearbyEngine } from "./nearbyEngine";
import { useState } from "react";
import { ReportRows, type ResultRow } from "./resultRows";
import { useQuery } from "@tanstack/react-query";
import { useLang } from "../i18n";
import type { PlaceCard } from "../api";
import "./map-shops.css";

const types: Record<string,[string,string]> = {
  kirana:["Groceries","ದಿನಸಿ"], produce:["Fruit & vegetables","ಹಣ್ಣು ಮತ್ತು ತರಕಾರಿ"],
  bakery:["Bakery","ಬೇಕರಿ"], dairy:["Dairy","ಹಾಲಿನ ಅಂಗಡಿ"], nuts:["Dry fruits","ಒಣ ಹಣ್ಣು"],
  salon:["Salon","ಸಲೂನ್"], mobile:["Mobile phones","ಮೊಬೈಲ್"], electronics:["Electronics","ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್"],
  stationery:["Stationery","ಲೇಖನ ಸಾಮಗ್ರಿ"], gift:["Gifts","ಉಡುಗೊರೆ"], hardware:["Hardware","ಹಾರ್ಡ್‌ವೇರ್"],
  clothing:["Clothing","ಬಟ್ಟೆ"],
};
const normalize=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,"");
type Props={lat:number;lng:number;radius:number;kind:string;term?:string;expand?:(km:number)=>void;verified:PlaceCard[];onRows?:(rows:readonly ResultRow[])=>void};

export function MapShops({lat,lng,radius,kind,term="",expand,verified,onRows}:Props) {
  const engine=useNearbyEngine();
  const kn=useLang().lang==="kn";
  const t=(en:string,k:string)=>kn?k:en;
  const [count,setCount]=useState(4);
  const q=useQuery({queryKey:["public-map-shops"],staleTime:Infinity,
    queryFn:async()=>(await import("./kodigehalli-shops.json")).default});
  if(q.isError) return <p role="alert">{t("Map shops unavailable.","ನಕ್ಷೆಯ ಅಂಗಡಿಗಳು ಲಭ್ಯವಿಲ್ಲ.")}</p>;
  if(!q.data) return <p role="status">{t("Finding nearby shops…","ಅಂಗಡಿಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ…")}</p>;
  const candidates=q.data.filter(s=>(kind==="shops" || s.kind===kind) && normalize(s.name).includes(normalize(term)));
  const shops=rankShops(engine,candidates,verified,term,radius,lat,lng).map(({item,distance})=>({...item,distance}));
  // The same id as in the area list ("osm-node-123"), so a shop in both gets one pin.
  const rows=shops.map(s=>({id:"osm-"+s.ref.replace("/","-"),name:s.name,type:s.kind,lat:s.latitude,lon:s.longitude}));
  return <div className="map-shops" data-engine={engine?"rust":"js"}>
    {onRows && <ReportRows rows={rows} onRows={onRows}/>}
    <div className="ms-head"><strong>{t("On OpenStreetMap","OpenStreetMap ನಲ್ಲಿ")}</strong><span>{shops.length} · {radius} km</span></div>
    <p>{shops.length?t("Approximate straight-line distances. Mana Ooru hasn’t checked these shops or their hours.",
      "ಅಂದಾಜು ನೇರ ದೂರ. ಅಂಗಡಿಗಳು ಮತ್ತು ಸಮಯವನ್ನು ನಮ್ಮ ಊರು ಪರಿಶೀಲಿಸಿಲ್ಲ."):
      t("No matching shops in the OpenStreetMap sample. Try a larger radius or suggest a shop.","ಈ ನಕ್ಷೆಯಲ್ಲಿ ಹೊಂದುವ ಅಂಗಡಿಗಳಿಲ್ಲ. ದೂರ ಹೆಚ್ಚಿಸಿ ಅಥವಾ ಅಂಗಡಿ ಸೂಚಿಸಿ.")}</p>
    {!shops.length && expand && radius<5 && <button className="btn btn-small" onClick={()=>expand(radius===1?3:5)}>
      {t("Expand to","ದೂರ ಹೆಚ್ಚಿಸಿ")} {radius===1?3:5} km</button>}
    {shops.slice(0,count).map(s=><article key={s.ref}><ShopIcon kind={s.kind}/>
      <div><a target="_blank" rel="noreferrer" href={"https://www.openstreetmap.org/"+s.ref}>{s.name}</a>
        <small>{types[s.kind][kn?1:0]} · {s.distance<1?Math.round(s.distance*1000)+" m":s.distance.toFixed(2)+" km"}</small></div>
      <a className="ms-go" target="_blank" rel="noreferrer" aria-label={t("Directions to ","ದಾರಿ ")+s.name}
        href={"https://www.google.com/maps/dir/?api=1&destination="+s.latitude+","+s.longitude}>{t("Directions","ದಾರಿ")} ↗</a>
    </article>)}
    {shops.length>count && <button className="btn btn-small btn-quiet" onClick={()=>setCount(count+8)}>{t("Show more shops","ಇನ್ನಷ್ಟು ಅಂಗಡಿಗಳು")}</button>}
    <small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · ODbL · 13 Dec 2026</small>
  </div>;
}
