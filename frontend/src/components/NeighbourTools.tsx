import { IN_APP } from "../inApp";
import { ErrandPair } from "./ErrandPair";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, request } from "../api";
import { toggle, update, useResident } from "../resident";
import { shopPath, type Offer } from "../pages/Business";
import type { Worker } from "../pages/HomeServices";
import type { LocalRow } from "./areaData";
import { ANCHOR, hasPosition, metresBetween, type Origin } from "./myApartment";
import { openNow } from "./placeDetails";
import { dailyNeeds } from "./dailyNeeds";
import "./neighbour-tools.css";

const area="kodigehalli-kr-puram";
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
type Props={kn:boolean; rows:LocalRow[]; card:(r:LocalRow)=>ReactNode; home:Origin; radius:number};
const text=(kn:boolean)=>(en:string,k:string)=>kn?k:en;
export const tools=[
  ["urgent","Emergency","ತುರ್ತು","M12 4v16M4 12h16"],
  ["people","Community","ಸಮುದಾಯ","M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M9 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6M16 4a3 3 0 0 1 0 6m1 3q4 0 4 7"],
  ["deals","Offers","ಆಫರ್‌ಗಳು","M3 3h9l10 10-9 9L3 12ZM8 8h.1"],
  ["daily","Daily needs","ದೈನಂದಿನ ಅಗತ್ಯ","M5 6h14l2 15H3ZM9 9V6a3 3 0 0 1 6 0v3"],
] as const;
export type Tool=typeof tools[number][0];

export function NeighbourTools({mode,...props}:Props&{mode:Tool}){
  if(mode==="urgent")return <Urgent {...props}/>;
  if(mode==="people")return <Community kn={props.kn}/>;
  if(mode==="deals")return <Deals {...props}/>;
  return <Daily key={today()} {...props}/>;
}

function Urgent({kn,rows,card}:Props){
  const t=text(kn);
  const [kind,choose]=useState("hospital");
  const [onlyOpen,filter]=useState(false);
  const [limit,show]=useState(4);
  // Coarse imports can attach a distant hospital or a clinic to a nearby pin.
  // Keep only explicit hospital records with a mapped footprint or on-site pin.
  const all=rows.filter(r=>kind==="hospital"
    ? r.category==="hospitals" && r.type==="hospital" &&
      ["osm","editor","owner","photo","residents"].includes(r.pos??"") &&
      typeof r.lat==="number" && typeof r.lon==="number"
    : r.category==="pharmacies");
  const matches=all.filter(r=>!onlyOpen||openNow(r.id,kn)?.open);
  return <section className="nt">
    <h2>{t("Emergency help","ತುರ್ತು ಸಹಾಯ")}</h2>
    <div className="nt-sos">
      <a href="tel:112"><strong>112</strong>{t("Police, fire & medical","ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ, ವೈದ್ಯಕೀಯ")}</a>
      <a href="tel:108"><strong>108</strong>{t("Ambulance","ಆಂಬುಲೆನ್ಸ್")}</a>
    </div>
    {!IN_APP&&<><p>{t("Call first. The directory cannot confirm emergency care or live availability.","ಮೊದಲು ಕರೆ ಮಾಡಿ. ತುರ್ತು ಚಿಕಿತ್ಸೆ ಅಥವಾ ಲಭ್ಯತೆಯನ್ನು ಖಚಿತಪಡಿಸಲಾಗುವುದಿಲ್ಲ.")}</p>
    <div className="hg-chips">{["hospital","pharmacy"].map((k,i)=><button key={k} aria-pressed={kind===k} onClick={()=>{choose(k);show(4);}}>{i?t("Pharmacies","ಔಷಧಾಲಯಗಳು"):t("Hospitals","ಆಸ್ಪತ್ರೆಗಳು")}</button>)}
      <button aria-pressed={onlyOpen} onClick={()=>filter(!onlyOpen)}>{t("Open now","ಈಗ ತೆರೆದಿವೆ")}</button></div>
    <small role="status">{matches.length} {t("listed · nearest first","ಸ್ಥಳಗಳು · ಹತ್ತಿರದವು ಮೊದಲು")}</small>
    {kind==="hospital"&&<small>{t("Hospital locations from OpenStreetMap and on-site checks. Confirm services by phone.","ಆಸ್ಪತ್ರೆಯ ಸೇವೆಗಳನ್ನು ಕರೆ ಮಾಡಿ ದೃಢಪಡಿಸಿ.")}</small>}
    {onlyOpen&&<p>{t("Based on posted hours. Unlisted hours are excluded.","ದಾಖಲಿಸಿದ ಸಮಯದ ಪ್ರಕಾರ ಮಾತ್ರ.")}</p>}
    {!matches.length&&<p>{t("No matches. Widen the range or clear Open now.","ಹೊಂದುವ ಸ್ಥಳಗಳಿಲ್ಲ. ವ್ಯಾಪ್ತಿ ಹೆಚ್ಚಿಸಿ.")}</p>}
    {matches.slice(0,limit).map(card)}
    {matches.length>limit&&<button className="hg-cta" onClick={()=>show(limit+8)}>{t("Show more","ಇನ್ನಷ್ಟು")}</button>}
    </>}
    <Link to="/emergency">{t("More helplines","ಇನ್ನಷ್ಟು ಸಹಾಯವಾಣಿ")} →</Link>
  </section>;
}

type Post={id:number;title:string;description:string;kind:string;resolved_at:string|null;expires_on:string};
function Community({kn}:{kn:boolean}){
  const t=text(kn);
  const [topic,setTopic]=useState("all");
  const [scope,setScope]=useState("local");
  const posts=useQuery({queryKey:["guide-board",area,scope],queryFn:()=>request<Post[]>("/board",{params:{area:scope==="local"?area:undefined}}),staleTime:60000});
  const notices=useQuery({queryKey:["resident-notices"],queryFn:api.notices,staleTime:15000,refetchInterval:60000,refetchOnWindowFocus:"always"});
  const [upcoming,setUpcoming]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const now=Date.now();
  const alerts=[...(notices.data?.current??[]),...(notices.data?.upcoming??[])]
    .filter(n=>(!n.town||n.town.slug===area)&&(!n.ends_at||Date.parse(n.ends_at)>now))
    .filter((n,i,all)=>all.findIndex(x=>x.id===n.id)===i)
    .sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  const later=alerts.filter(n=>Date.parse(n.starts_at)>now);
  const active=alerts.filter(n=>Date.parse(n.starts_at)<=now).reverse();
  const current=upcoming?later:active;
  const time=(stamp:number)=>new Date(stamp).toLocaleString(kn?"kn-IN":"en-IN",{timeZone:"Asia/Kolkata",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  const live=posts.data?.filter(p=>!p.resolved_at&&p.expires_on>=today()&&
    (topic==="all"||(topic==="lost"?["lost","found"].includes(p.kind):topic==="market"?["buy","sell","rent"].includes(p.kind):p.kind===topic)))??[];
  return <section className="nt">
    <h2>{t("Apartment community","ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸಮುದಾಯ")}</h2>
    <div className="nt-panel"><strong>{t("Residents only","ನಿವಾಸಿಗಳಿಗೆ ಮಾತ್ರ")}</strong>
      <p>{t("Association approval is required for private posts and contacts.","ಖಾಸಗಿ ಪ್ರಕಟಣೆಗಳಿಗೆ ಸಂಘದ ಅನುಮತಿ ಅಗತ್ಯ.")}</p>
      <div className="hg-links"><Link to="/society/space">{t("Members space","ಸದಸ್ಯರ ಸ್ಥಳ")} →</Link><Link to="/society/space?market=1">{t("Marketplace","ಮಾರುಕಟ್ಟೆ")} →</Link></div>
    </div>
    <div className="nt-between"><h3>{t("Area alerts","ಪ್ರದೇಶ ಸೂಚನೆಗಳು")}</h3><Link to="?tab=alerts">{t("Manage","ನಿರ್ವಹಿಸಿ")} →</Link></div>
    <div className="hg-chips">
      <button aria-pressed={!upcoming} onClick={()=>{setUpcoming(false);setExpanded(false);}}>{t("Now","ಈಗ")} · {active.length}</button>
      <button aria-pressed={upcoming} onClick={()=>{setUpcoming(true);setExpanded(false);}}>{t("Upcoming","ಮುಂದೆ")} · {later.length}</button>
      <button disabled={notices.isFetching} onClick={()=>notices.refetch()}>{t("Refresh","ನವೀಕರಿಸಿ")} ↻</button>
    </div>
    <small>{t("Checks every minute while open","ತೆರೆದಾಗ ಪ್ರತಿ ನಿಮಿಷ ಪರಿಶೀಲನೆ")}{!!notices.dataUpdatedAt&&" · "+time(notices.dataUpdatedAt)+" IST"}</small>
    {notices.isError&&<p role="alert">{t("Could not refresh. Saved alerts may be outdated.","ನವೀಕರಣ ವಿಫಲವಾಗಿದೆ.")}</p>}
    <div aria-live="polite">
      {notices.isPending?"…":current.length?current.slice(0,expanded?current.length:3).map(n=>
        <details key={n.id} className="hg-box">
          <summary className="cursor-pointer font-bold">{kn&&n.title_te||n.title_en}</summary>
          <small>{n.area||n.town?.name_en||t("Citywide","ನಗರದಾದ್ಯಂತ")} · {time(Date.parse(n.starts_at))}{n.ends_at&&" – "+time(Date.parse(n.ends_at))} IST</small>
          <p>{kn&&n.body_te||n.body_en}</p>
          {n.source&&<small>{n.source}</small>}
          <Link to={"/notices?kind="+encodeURIComponent(n.kind)}>{t("Related notices","ಸಂಬಂಧಿತ ಸೂಚನೆಗಳು")} →</Link>
        </details>):!notices.isError&&<small>{upcoming?t("No upcoming alerts.","ಮುಂದಿನ ಸೂಚನೆಗಳಿಲ್ಲ."):t("No current area alerts.","ಸದ್ಯ ಸೂಚನೆಗಳಿಲ್ಲ.")}</small>}
    </div>
    {!expanded&&current.length>3&&<button className="hg-cta" onClick={()=>setExpanded(true)}>{t("Show all alerts","ಎಲ್ಲ ಸೂಚನೆಗಳು")}</button>}
    <div className="nt-between"><h3>{t("Public board","ಸಾರ್ವಜನಿಕ ಫಲಕ")}</h3><Link to="/board/post?guide=notice">{t("New post","ಹೊಸ ಪ್ರಕಟಣೆ")} +</Link></div>
    <select aria-label={t("Board area","ಪ್ರದೇಶ")} className="hg-find" value={scope} onChange={e=>setScope(e.target.value)}>
      <option value="local">{t("Kodigehalli · KR Puram","ಕೊಡಿಗೇಹಳ್ಳಿ · ಕೆಆರ್ ಪುರಂ")}</option><option value="city">{t("All Bengaluru","ಬೆಂಗಳೂರು")}</option>
    </select>
    <div className="hg-chips">{[["all","All","ಎಲ್ಲಾ"],["notice","Notices","ಸೂಚನೆಗಳು"],["lost","Lost & found","ಕಳೆದುಹೋದವು"],["market","Buy & sell","ಮಾರುಕಟ್ಟೆ"]].map(([id,en,k])=><button key={id} aria-pressed={topic===id} onClick={()=>setTopic(id)}>{t(en,k)}</button>)}</div>
    {posts.isError?<p>{t("Board unavailable.","ಫಲಕ ಲಭ್ಯವಿಲ್ಲ.")}</p>:posts.isPending?"…":live.length?live.slice(0,6).map(p=><article key={p.id} className="hg-box"><strong>{p.title}</strong><p>{p.description.slice(0,180)}</p>
      <Link to={"/board?kind="+encodeURIComponent(p.kind)}>{t("View on board","ಫಲಕ ನೋಡಿ")} →</Link></article>):<p>{t("No active public posts for this filter.","ಈ ಆಯ್ಕೆಗೆ ಪ್ರಕಟಣೆಗಳಿಲ್ಲ.")}</p>}
    <Link to="/society">{t("Register an association","ಸಂಘ ನೋಂದಣಿ")} →</Link>
  </section>;
}

function Deals({kn,home,radius}:Props){
  const t=text(kn),prefs=useResident(),day=today();
  const [scope,change]=useState("near");
  const [copied,setCopied]=useState<number>();
  const q=useQuery({queryKey:["resident-offers"],queryFn:()=>request<Offer[]>("/offers"),refetchInterval:60000});
  const origin=hasPosition(home)?home:ANCHOR;
  const active=(q.data??[]).filter(o=>o.starts_on<=day&&day<=o.ends_on).map(o=>{
    const {latitude:lat,longitude:lon}=o.place;
    return {o,d:typeof lat==="number"&&typeof lon==="number"?metresBetween(origin,{lat,lon}):Infinity};
  });
  const shown=active.filter(({o,d})=>scope==="near"?d<=radius*1000:scope==="saved"?prefs.coupons.includes(o.id):true)
    .sort((a,b)=>a.o.ends_on.localeCompare(b.o.ends_on)||a.d-b.d);
  return <section className="nt">
    <h2>{t("Local offers","ಸ್ಥಳೀಯ ಆಫರ್‌ಗಳು")}</h2>
    <div className="hg-chips">{[["near",t("Nearby","ಹತ್ತಿರ")],["city",t("All Bengaluru","ಬೆಂಗಳೂರು")],["saved",t("Saved","ಉಳಿಸಿದವು")]].map(([k,label])=><button key={k} aria-pressed={scope===k} onClick={()=>change(k)}>{label}</button>)}</div>
    <small>{scope==="near"?t("Mapped shops only · soonest expiry first","ನಕ್ಷೆಯಲ್ಲಿರುವ ಅಂಗಡಿಗಳು ಮಾತ್ರ"):t("Citywide · soonest expiry first","ನಗರದಾದ್ಯಂತ")}</small>
    {q.isError?<p>{t("Could not load offers.","ಆಫರ್‌ಗಳು ಲಭ್ಯವಿಲ್ಲ.")}</p>:q.isPending?"…":!shown.length?<p>{t("No active offers here.","ಸಕ್ರಿಯ ಆಫರ್ ಇಲ್ಲ.")}</p>:shown.map(({o,d})=>{
      const code=o.details?.match(/^Coupon:\s*([A-Z0-9_-]{2,32})\s*$/im)?.[1];
      const saved=prefs.coupons.includes(o.id);
      return <article key={o.id} className="nt-deal">
        <small>{o.ends_on===day?t("Ends today","ಇಂದು ಕೊನೆ"):t("Until ","ವರೆಗೆ ")+o.ends_on} · {Number.isFinite(d)?(d/1000).toFixed(1)+" km":t("Distance unknown","ದೂರ ತಿಳಿದಿಲ್ಲ")}</small>
        <h3>{kn&&o.title_te||o.title}</h3><strong>{o.place.name_en}</strong>
        <p>{o.details?.replace(/^Coupon:\s*[A-Z0-9_-]{2,32}\s*$/im,"")}</p>
        {code&&<div className="nt-between"><code>{code}</code><button onClick={async()=>{try{await navigator.clipboard.writeText(code);setCopied(o.id);}catch{setCopied(-1);}}}>{copied===o.id?t("Copied","ನಕಲಿಸಲಾಗಿದೆ"):copied===-1?t("Select code to copy","ಕೋಡ್ ಆಯ್ಕೆ ಮಾಡಿ"):t("Copy code","ಕೋಡ್ ನಕಲಿಸಿ")}</button></div>}
        <div className="hg-links"><button aria-pressed={saved} onClick={()=>update({coupons:toggle(prefs.coupons,o.id)})}>{saved?t("★ Saved","★ ಉಳಿಸಲಾಗಿದೆ"):t("☆ Save offer","☆ ಉಳಿಸಿ")}</button>
        <Link to={shopPath(o.place)}>{t("View shop","ಅಂಗಡಿ ನೋಡಿ")} →</Link></div>
      </article>;
    })}
  </section>;
}

const taskKey="mana-ooru:kodigehalli:daily";
function Daily({kn,rows,card,home,radius}:Props){
  const t=text(kn),day=today();
  const [need,pick]=useState(dailyNeeds[0]);
  const [tasks,setTasks]=useState<string[]>(()=>{
    try{
      const v=JSON.parse(localStorage.getItem(taskKey)??"null");
      return v?.day===day&&Array.isArray(v.done)?v.done:[];
    }catch{return [];}
  });
  const [verified,verify]=useState(false);
  const [limit,show]=useState(4);
  const workers=useQuery({queryKey:["daily-workers",area,need.skill,verified],enabled:!!need.skill,
    queryFn:()=>request<{workers:Worker[]}>("/home-services",{params:{area,skill:need.skill,verified:verified?"true":undefined}})});
  const local=rows.filter(r=>need.type&&r.type===need.type);
  const done=tasks.includes(need.id);
  const finish=()=>{
    const next=toggle(tasks,need.id);
    setTasks(next);
    try{localStorage.setItem(taskKey,JSON.stringify({day,done:next}));}catch{/* session only */}
  };
  return <section className="nt">
    <h2>{t("Daily needs","ದೈನಂದಿನ ಅಗತ್ಯ")}</h2>
    <ErrandPair home={home} rows={rows} radius={radius} kn={kn}/>
    <div className="hg-chips">{dailyNeeds.map(n=><button key={n.id} aria-pressed={need.id===n.id} onClick={()=>{pick(n);show(4);}}>{tasks.includes(n.id)?"✓ ":""}{t(n.en,n.kn)}</button>)}</div>
    <div className="nt-panel">
      <div className="nt-between"><strong>{t(need.en,need.kn)}</strong><button aria-pressed={done} onClick={finish}>{done?t("✓ Done · Undo","✓ ರದ್ದುಮಾಡಿ"):t("Mark done","ಪೂರ್ಣಗೊಳಿಸಿ")}</button></div>
      <small>{tasks.length} {t("done today · resets at midnight IST","ಇಂದು ಪೂರ್ಣ · ಮಧ್ಯರಾತ್ರಿ ಮರುಹೊಂದಿಕೆ")}</small>
    </div>
    {need.skill&&<>
      <h3>{t("Serving Kodigehalli","ಕೊಡಿಗೇಹಳ್ಳಿ ಸೇವೆಗಳು")}</h3>
      <label><input type="checkbox" checked={verified} onChange={e=>verify(e.target.checked)}/> {t("Verified providers only","ಪರಿಶೀಲಿಸಿದವರು ಮಾತ್ರ")}</label>
      {workers.isError?<p>{t("Provider list unavailable.","ಪಟ್ಟಿ ಲಭ್ಯವಿಲ್ಲ.")}</p>:workers.isPending?"…":!workers.data.workers.length?<p>{t("No matching providers listed.","ಸೇವಾದಾರರು ಇಲ್ಲ.")}</p>:
        workers.data.workers.slice(0,4).map(w=><Link className="hg-fix" key={w.id} to={"/home-services/w/"+w.id+"?skill="+need.skill}>
          <span>{w.name}{w.verified?t(" · Verified"," · ಪರಿಶೀಲಿಸಲಾಗಿದೆ"):""}<small>{w.charges}</small></span>{t("View","ನೋಡಿ")} →</Link>)}
      <Link to={"/home-services?area="+area+"&skill="+need.skill+(verified?"&verified=1":"")}>{t("Browse providers & book","ಸೇವಾದಾರರನ್ನು ನೋಡಿ")} →</Link>
    </>}
    {!!local.length&&<><h3>{t("Nearby listings","ಹತ್ತಿರದ ಸ್ಥಳಗಳು")} · {local.length}</h3>
      <small>{t("Call to confirm availability and delivery.","ಲಭ್ಯತೆ ಮತ್ತು ವಿತರಣೆಗಾಗಿ ಕರೆ ಮಾಡಿ.")}</small>
      {local.slice(0,limit).map(card)}
      {local.length>limit&&<button className="hg-cta" onClick={()=>show(limit+5)}>{t("Show more","ಇನ್ನಷ್ಟು")}</button>}</>}
    {!need.skill&&!local.length&&<p>{t("No matching suppliers listed within this range.","ಈ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಪೂರೈಕೆದಾರರಿಲ್ಲ.")}</p>}
    <div className="nt-panel"><strong>{t("Ask neighbours","ನೆರೆಹೊರೆಯವರನ್ನು ಕೇಳಿ")}</strong>
      <p>{t("The public board shows your contact number after approval. Leave out your flat number.","ಅನುಮೋದನೆಯ ನಂತರ ಸಾರ್ವಜನಿಕವಾಗಿ ಫೋನ್ ಸಂಖ್ಯೆ ಕಾಣುತ್ತದೆ. ಫ್ಲಾಟ್ ಸಂಖ್ಯೆ ಬೇಡ.")}</p>
      <Link to={"/board/post?guide="+need.id}>{t("Draft a public request","ಸಾರ್ವಜನಿಕ ಕೋರಿಕೆ ಬರೆಯಿರಿ")} →</Link>
    </div>
    <Link to="/home-services/my">{t("My bookings","ನನ್ನ ಬುಕಿಂಗ್‌ಗಳು")} →</Link>
  </section>;
}
