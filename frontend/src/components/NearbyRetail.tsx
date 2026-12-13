import { rankShops, useNearbyEngine } from "./nearbyEngine";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import type { PlaceCard } from "../api";
import { localRetail, matchesLocalCategory, shopKey, walkingOrigins, walkingRoute } from "./localRetail";
import "./nearby-retail.css";

const labels = {
  pharmacy:["Pharmacy","ಔಷಧಾಲಯ"], salon:["Salon","ಸಲೂನ್"],
  restaurant:["Restaurant","ಉಪಾಹಾರ ಗೃಹ"], snacks:["Snacks","ತಿಂಡಿ"], court:["Food court","ಫುಡ್ ಕೋರ್ಟ್"],
  cloud:["Cloud kitchen","ಕ್ಲೌಡ್ ಕಿಚನ್"], pizza:["Pizza","ಪಿಜ್ಜಾ"],
  cafe:["Café","ಕೆಫೆ"], tea:["Tea","ಚಹಾ"], juice:["Juice & drinks","ಜ್ಯೂಸ್ ಮತ್ತು ಪಾನೀಯಗಳು"],
  bike:["Bike repair","ಬೈಕ್ ದುರಸ್ತಿ"], mechanic:["Mechanic","ಮೆಕ್ಯಾನಿಕ್"], ev:["EV service","ಇವಿ ಸೇವೆ"],
  grocery:["Grocery","ದಿನಸಿ"], general:["General store","ಜನರಲ್ ಸ್ಟೋರ್"],
  supermarket:["Supermarket","ಸೂಪರ್ ಮಾರ್ಕೆಟ್"], dairy:["Milk & dairy","ಹಾಲು ಮತ್ತು ಹಾಲಿನ ಉತ್ಪನ್ನಗಳು"],
  cakes:["Cake shop","ಕೇಕ್ ಅಂಗಡಿ"], bakery:["Bakery","ಬೇಕರಿ"], home:["Home baker","ಮನೆ ಬೇಕರಿ"],
  wholesale:["Wholesale bakery","ಸಗಟು ಬೇಕರಿ"], produce:["Fruit & veg","ಹಣ್ಣು ಮತ್ತು ತರಕಾರಿ"],
};
type Props = {category:string; term?:string; radius:number; offset?:number; verified:PlaceCard[]};
export function NearbyRetail({category,term="",radius,offset=0,verified}:Props) {
  const engine=useNearbyEngine();
  const kn=useLang().lang==="kn";
  const [expanded,setExpanded]=useState(false);
  const [origin,setOrigin]=useState("");
  const [kind,setKind]=useState("");
  const normalized=shopKey(term);
  const candidates=localRetail.filter(s=>{
    if(!matchesLocalCategory(category,s.category)) return false;
    // Without gate coordinates, only include the band when even its far edge
    // fits inside the selected apartment's search circle.

    const aliases=s.name==="Kavery Bakery"?"Kaveri Bakery":s.name==="ValueBasket"?"The Daily Shop":"";
    if(normalized && ![s.name,s.area,s.category,aliases,...labels[s.type]].some(v=>shopKey(v).includes(normalized))) return false;
    return true;
  });
  const matches=rankShops(engine,candidates,verified,term,radius,0,0,offset).map(hit=>hit.item);
  if(!matches.length) return null;
  const types=[...new Set(matches.map(s=>s.type))];
  const chosen=types.find(t=>t===kind);
  const rows=chosen ? matches.filter(s=>s.type===chosen) : matches;
  return <section className="near-retail" data-engine={engine?"rust":"js"} aria-label={kn?"ಸ್ಥಳೀಯ ನಕ್ಷೆ ಫಲಿತಾಂಶಗಳು":"Local map results"}>
    <header><strong>{kn?"ಸೌಮ್ಯ ಸಂಕಲ್ಪ್ ಸುತ್ತಮುತ್ತ":"Around Sowmya Sankalp"}</strong><span>{rows.length}</span></header>
    <p>{kn?"ನಕ್ಷೆಯ ಅಂದಾಜು ದೂರ. ಸ್ಥಳ ಮತ್ತು ಸಮಯವನ್ನು ಮನ ಊರು ಪರಿಶೀಲಿಸಿಲ್ಲ.":"Approximate range from the apartment pin. Locations and hours haven’t been verified by Mana Ooru."}</p>
    {types.length>6 ? <label className="retail-origin">{kn?"ಅಂಗಡಿಯ ಪ್ರಕಾರ":"Shop type"}
      <select className="input" value={chosen??""} onChange={e=>{setKind(e.target.value);setExpanded(false)}}>
        <option value="">{kn?"ಎಲ್ಲ":"All"}</option>
        {types.map(type=><option key={type} value={type}>{labels[type][kn?1:0]}</option>)}
      </select>
    </label> : types.length>1 && <div className="retail-types" role="group" aria-label={kn?"ಅಂಗಡಿಯ ಪ್ರಕಾರ":"Shop type"}>
      {["",...types].map(type=><button type="button" key={type} className="chip"
        aria-pressed={(chosen??"")===type} onClick={()=>{setKind(type);setExpanded(false)}}>
        {type ? labels[type as keyof typeof labels][kn?1:0] : kn?"ಎಲ್ಲ":"All"}
      </button>)}
    </div>}
    <label className="retail-origin">{kn?"ನಡಿಗೆ ಮಾರ್ಗದ ಆರಂಭ":"Walking directions from"}
      <select className="input" value={origin} onChange={e=>setOrigin(e.target.value)}>
        <option value="">{kn?"ನಕ್ಷೆ ಮಾತ್ರ":"Map only"}</option>
        <option value="pilot">Sowmya Sankalp</option>
        {walkingOrigins.map(([name,id])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <div className="near-retail-list">{rows.slice(0,expanded?undefined:4).map(s=>{
      const band=s.band<1000?s.band+" m":s.band/1000+" km";
      return <article key={s.id}>
        <div><small>{labels[s.type][kn?1:0]} · {kn?band+" ಒಳಗೆ":"within "+band}</small>
        <strong>{s.name}</strong><span>{s.area}</span></div>
        <a target="_blank" rel="noreferrer" aria-label={(origin?(kn?"ನಡಿಗೆ ":"Walk to "):(kn?"ನಕ್ಷೆ ":"Map for "))+s.name+" · "+s.area}
          href={origin?walkingRoute(origin,s.name,s.id):"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(s.name+" "+s.area+" Bengaluru")+"&query_place_id="+s.id}>
          {origin?(kn?"ನಡಿಗೆ":"Walk"):(kn?"ನಕ್ಷೆ":"Map")} ↗</a>
      </article>;
    })}</div>
    <footer>{rows.length>4 && <button className="btn btn-small btn-quiet" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {expanded?(kn?"ಕಡಿಮೆ ತೋರಿಸಿ":"Show fewer"):(kn?"ಎಲ್ಲ "+rows.length+" ನೋಡಿ":"See all "+rows.length)}
    </button>}<Link to="/contact?type=correction">{kn?"ತಿದ್ದುಪಡಿ ಸೂಚಿಸಿ":"Report a correction"}</Link></footer>
  </section>;
}
