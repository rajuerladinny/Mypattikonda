import { appWords, forApp } from "../inApp";
import { Pulse, PulseLink } from "./Pulse";
import { OpportunityMap } from "./OpportunityMap";
import { BeforeRent } from "./BeforeRent";
import { AskVoice } from "./AskVoice";
import { priceQuestion } from "./priceQuestion";
import { RetailPrices } from "./RetailPrices";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useFarPlaces, type LocalRow } from "./areaData";
import { PILL_CATEGORIES, useStart, StartLine, categoryLabel } from "./PilotStart";
import { categoryIcon } from "./categoryIcon";
import { fromOrigin, useConfirmedRows, withPositions, usePositions } from "./myApartment";
import { localRetail, localMapUrl, localAliases, exactSpot } from "./localRetail";
import { openNow, dietOf, foodOf, phoneOf } from "./placeDetails";
import { useFavourites, toggleFavourite } from "./favourites";
import { ShopIcon } from "./ShopIcon";
import { placeMatcher } from "./placeMatch";
import { followUp, interpret } from "./localIntent";
import { BusinessReview } from "./BusinessReview";
import { DemandRadar } from "./DemandRadar";
import { CompareEducation } from "./CompareEducation";
import { tools, NeighbourTools, type Tool } from "./NeighbourTools";
import "./home-guide.css";

const everyday=forApp(["kirana","pharmacies","schools","restaurants","colleges","bakeries"]);
const choices=[...new Set([...everyday,...PILL_CATEGORIES,"tuition-preschools","places-of-worship"])];
const shortcutKey="mana.kodigehalli.essentials.v1";
function readShortcuts():string[]{
  try{
    const ids=JSON.parse(localStorage.getItem(shortcutKey)||"null");
    if(Array.isArray(ids)&&ids.length>0&&ids.length<=6&&new Set(ids).size===ids.length&&ids.every(id=>choices.includes(id)))return ids;
  }catch{/* Browser storage may be disabled. */}
  return everyday;
}
const band=(m:number)=>m<1000?m+" m":m/1000+" km";
const map="/map?pilot=kodigehalli&view=list";
type Intent=ReturnType<typeof interpret>;

function select(rows:LocalRow[], intent:Intent, radius:number, kn:boolean){
  const {category,name,veg,food,open,unsupported}=intent;
  if(unsupported || !(category||name||open)) return [];
  const smart=placeMatcher(name);
  return rows.filter(r=>r.band<=radius*1000 && (!category||r.category===category||
    (category==="schools" && !!name && r.category==="tuition-preschools"))
    && (!name||smart(r,localAliases(r.name)))
    && (!veg||dietOf(r.id)==="veg") && (!food||foodOf(r.id).includes(food))
    && (!open||openNow(r.id,kn)?.open));
}

export function HomeGuide({kn,radius,setRadius,back}:{kn:boolean;radius:number;setRadius:(n:number)=>void;back:()=>void}){
  const t=(en:string,k:string)=>kn?k:en;
  const [home]=useStart(), positions=usePositions(), confirmed=useConfirmedRows(), far=useFarPlaces(true);
  const [mode,setMode]=useState<"home"|"ask"|"check"|"pulse"|"opportunities"|"compare"|"review"|"prices"|"rent"|Tool>(()=>{
    const selected=new URLSearchParams(location.search).get("show");
    return selected==="pulse"||selected==="opportunities"||selected==="rent"||selected==="prices"||selected==="compare"?selected:tools.find(([key])=>key===selected)?.[0]??"home";
  });
  const [requestCategory,setRequestCategory]=useState("");
  const [draft,setDraft]=useState(""), [question,setQuestion]=useState("");
  const [limit,setLimit]=useState(3);
  const stars=useFavourites();
  const [shortcuts,setShortcuts]=useState(readShortcuts);
  const [editing,setEditing]=useState(false);
  const [temporary,setTemporary]=useState(false);
  function changeShortcuts(ids:string[]){
    setShortcuts(ids);
    try{localStorage.setItem(shortcutKey,JSON.stringify(ids));setTemporary(false);}
    catch{setTemporary(true);}
  }
  const [,tick]=useState(0);
  useEffect(()=>{const id=setInterval(()=>tick(i=>i+1),60000);return ()=>clearInterval(id);},[]);
  const directory=useMemo(()=>withPositions([...localRetail,...confirmed],positions),[positions,confirmed,far]);
  const rows=useMemo(()=>fromOrigin(directory,home)
    .filter(r=>!r.fromAnchor && r.id!==home.id).sort((a,b)=>a.band-b.band),[directory,home]);
  const local=rows.filter(r=>r.band<=radius*1000);
  const saved=local.filter(r=>stars.includes(r.id));
  const [intent,setIntent]=useState(()=>interpret(""));
  const results=select(local,intent,radius,kn);
  const [checkHours,setCheckHours]=useState(false);
  const shops=local.filter(r=>["kirana","pharmacies","restaurants","bakeries"].includes(r.category));
  const unknown=shops.filter(r=>!openNow(r.id,kn));
  const pins=local.filter(r=>!exactSpot(r));
  const missing=everyday.filter(c=>!local.some(r=>r.category===c));
  const [priceItem,setPriceItem]=useState("tomato");
  const ask=(value:string)=>{
    const price=priceQuestion(value);
    if(price){
      if(price.km)setRadius(price.km);
      setPriceItem(price.id);
      setMode("prices");
      setDraft("");
      setQuestion("");
      setIntent(interpret(""));
      return;
    }
    if(!value.trim())return;
    const reply=followUp(value,intent);
    const parsed=reply??interpret(value);
    setIntent(parsed);
    const km=parsed.unsupported?radius:parsed.radius??radius;
    setRadius(km);if(!reply)setQuestion(value);setDraft("");setLimit(3);setMode("ask");
    if(!far||parsed.unsupported||select(rows,parsed,km,kn).length||!(parsed.name||parsed.category||parsed.open))return;
    const base=select(rows,{...parsed,open:false},km,kn);
    if(parsed.open && base.length && base.every(r=>openNow(r.id,kn)))return;
    const reason=parsed.open && base.length?"hours unknown":parsed.food||parsed.veg?"food info":"no match";
    void request("/guide-miss",{body:{category:parsed.category||"other",radius:km,reason}}).catch(()=>{});
  };
  const card=(r:LocalRow)=>{
    const badge=openNow(r.id,kn), star=stars.includes(r.id), phone=phoneOf(r.id);
    return <article key={r.id} className="hg-row">
      <ShopIcon kind={categoryIcon(r.category)}/>
      <div><strong>{r.name}</strong><small>{r.area}</small>
        <small>{t("Within","ಒಳಗೆ")} {band(r.band)} · {exactSpot(r)?t("Map pin","ನಕ್ಷೆ"):t("Approximate","ಅಂದಾಜು")}</small>
        {badge && <b className={badge.open?"hg-on":""}>{badge.text}</b>}
        <div className="hg-links"><a href={localMapUrl(r)} target="_blank" rel="noreferrer">{t("Map","ನಕ್ಷೆ")} →</a>{phone&&<a href={"tel:"+phone}>{t("Call","ಕರೆ")}</a>}</div>
      </div>
      <button aria-pressed={star} aria-label={t("Save ","ಉಳಿಸಿ ")+r.name} onClick={()=>toggleFavourite(r.id)}>{star?"★":"☆"}</button>
    </article>;
  };
  const prompts=appWords(kn?["ಹತ್ತಿರದ ಶಾಲೆಗಳು","ಔಷಧಾಲಯ","ಕಿರಾಣಿ"]:["Schools near me","Open pharmacies","Groceries"],kn?["ಹತ್ತಿರದ ಶಾಲೆಗಳು","ಬೇಕರಿ","ಕಿರಾಣಿ"]:["Schools near me","Open bakeries","Groceries"]);
  const links=(category:string)=>map+"&radius="+radius+"&category="+category;
  if(mode==="pulse")return <Pulse kn={kn} radius={radius} setRadius={setRadius} back={()=>setMode("home")}
    map={()=>setMode("opportunities")} ask={category=>{setRequestCategory(category);setMode("check");}}/>;
  return <div className="hg">
    <button className="hg-back" onClick={back}>← {t("My apartment","ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್")}</button>
    <h1>{t("My neighbourhood","ನನ್ನ ಸುತ್ತಮುತ್ತ")}</h1>
    <div className="hg-hero">
      {mode==="opportunities"?<strong>{t("Pilot centre · Sowmya Sankalp","ಕೇಂದ್ರ · ಸೌಮ್ಯ ಸಂಕಲ್ಪ")}</strong>:mode==="rent"?<strong>{t("Radius around each home","ಪ್ರತಿ ಮನೆಯ ಸುತ್ತಲಿನ ವ್ಯಾಪ್ತಿ")}</strong>:<StartLine kn={kn} radius={radius}/>}
      <div className="hg-range">{[1,3,5].map(k=><button key={k} aria-pressed={radius===k} onClick={()=>{setRadius(k);setLimit(3);}}>{k} km</button>)}</div>
    </div>
    <nav>{(["home","ask","compare","check"] as const).map((m,i)=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{[t("Overview","ನೋಟ"),t("Ask local","ಕೇಳಿ"),t("Compare","ಹೋಲಿಕೆ"),t("Gaps","ಕೊರತೆ")][i]}</button>)}</nav>
    {!far && <small role="status">{t("Showing the available nearby list while the full directory loads.","ಪಟ್ಟಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ.")}</small>}
    {(mode==="home"||tools.some(([key])=>key===mode))&&<div className="nt-launch">
      {tools.map(([key,en,k,path])=><button key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" aria-hidden="true"><path d={path}/></svg>
        {t(en,k)}</button>)}
    </div>}
    {tools.map(([key])=>mode===key?<NeighbourTools key={key} mode={key} rows={local} card={card} radius={radius} home={home} kn={kn}/>:null)}
    {mode==="home" && <>
      <PulseLink kn={kn} open={()=>setMode("pulse")}/>
      <button className="hg-cta" onClick={()=>setMode("rent")}>{t("Before you rent · Compare homes","ಬಾಡಿಗೆಗೆ ಮುನ್ನ ಮನೆ ಹೋಲಿಸಿ")} →</button>
      <h2>{t("Daily essentials","ದೈನಂದಿನ ಅಗತ್ಯಗಳು")}</h2>
      <div className="hg-chips">
        <button aria-expanded={editing} onClick={()=>setEditing(!editing)}>{editing?t("Done","ಆಯಿತು"):t("Personalise shortcuts","ಆಯ್ಕೆ ಬದಲಿಸಿ")}</button>
        {editing&&<button onClick={()=>changeShortcuts(everyday)}>{t("Restore defaults","ಮರುಹೊಂದಿಸಿ")}</button>}
      </div>
      {editing&&<div className="hg-box">
        <strong>{shortcuts.length}/6 · {t("Pick in display order","ಕ್ರಮದಲ್ಲಿ ಆಯ್ಕೆ ಮಾಡಿ")}</strong>
        <small>{t("Keep at least one. Saved in this browser.","ಕನಿಷ್ಠ ಒಂದು ಇರಲಿ. ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಉಳಿಯುತ್ತದೆ.")}</small>
        <div className="hg-chips">{choices.map(id=>{
          const index=shortcuts.indexOf(id);
          return <button key={id} aria-pressed={index>=0} disabled={index<0?shortcuts.length>=6:shortcuts.length<=1}
            className="disabled:opacity-50"
            onClick={()=>changeShortcuts(index<0?[...shortcuts,id]:shortcuts.filter(c=>c!==id))}>
            {index>=0&&(index+1)+" · "}{categoryLabel(id,kn)}</button>;
        })}</div>
      </div>}
      {temporary&&<small role="alert">{t("Only saved until you leave.","ತಾತ್ಕಾಲಿಕ ಆಯ್ಕೆ.")}</small>}
      <div className="hg-grid">{shortcuts.map(c=>{
        const items=local.filter(r=>r.category===c);
        return <Link key={c} to={links(c)}><ShopIcon kind={categoryIcon(c)}/><strong>{items.length}</strong>
          <span>{categoryLabel(c,kn)}</span><small>{items[0]?t("Within ","ಒಳಗೆ ")+band(items[0].band):t("No listings","ಪಟ್ಟಿ ಇಲ್ಲ")}</small></Link>;
      })}</div>
      <button className="hg-cta" onClick={()=>{setPriceItem("tomato");setMode("prices");}}>{t("Compare grocery prices","ದಿನಸಿ ಬೆಲೆ ಹೋಲಿಸಿ")} <span>→</span></button>
      <button className="hg-cta" onClick={()=>setMode("opportunities")}>{t("Business opportunity map","ವ್ಯಾಪಾರ ಅವಕಾಶಗಳ ನಕ್ಷೆ")} →</button>
      <button className="hg-cta" onClick={()=>setMode("ask")}>{t("Ask about nearby places","ಹತ್ತಿರದ ಸ್ಥಳಗಳ ಬಗ್ಗೆ ಕೇಳಿ")} <span>→</span></button>
      <button className="hg-cta" onClick={()=>setMode("check")}>{t("Neighbourhood demand radar","ಸ್ಥಳೀಯ ಬೇಡಿಕೆ")} →</button>
      <h2>{t("Saved nearby","ಉಳಿಸಿದ ಸ್ಥಳಗಳು")} · {saved.length}</h2>
      {saved.length?saved.map(card):<p>{t("Tap ☆ on a place to keep it here on this phone.","ಈ ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸಲು ☆ ಒತ್ತಿ.")}</p>}
      <h2>{t("Closest to you","ಅತಿ ಹತ್ತಿರ")}</h2>{local.filter(r=>r.category!=="apartments").slice(0,4).map(card)}
      <div className="hg-links">{["offers","alerts","board"].map((tab,i)=><Link key={tab} to={"?tab="+tab}>{[t("Offers","ಆಫರ್‌ಗಳು"),t("Alerts","ಸೂಚನೆಗಳು"),t("Community","ಸಮುದಾಯ")][i]}</Link>)}</div>
    </>}
    {mode==="ask" && <>
      <h2>{t("What do you need?","ಏನು ಬೇಕು?")}</h2>
      <form onSubmit={e=>{e.preventDefault();ask(draft);}}><input required maxLength={120} aria-label={t("Question","ಪ್ರಶ್ನೆ")} placeholder={t("Try “Schools within 1 km”","ಹತ್ತಿರದ ಶಾಲೆಗಳು")} value={draft} onChange={e=>setDraft(e.target.value)}/><button>{t("Ask","ಕೇಳಿ")} →</button></form>
      <div className="hg-chips">{prompts.map(p=><button key={p} onClick={()=>ask(p)}>{p}</button>)}</div>
      <small>English · ಕನ್ನಡ · తెలుగు</small>
      <AskVoice kn={kn} fill={value=>{setDraft(value);if(intent.unsupported)setQuestion("");}}/>
      <div className="hg-chips"><button onClick={()=>ask("Cheapest tomatoes today")}>{t("Cheapest tomatoes today","ಇಂದು ಟೊಮೇಟೊ ಬೆಲೆ")}</button></div>
      {question && <div aria-live="polite">{intent.unsupported?<p>{t("I can check names, categories and opening hours within 1, 3 or 5 km. I can’t confirm that request.","ಹೆಸರು, ವಿಭಾಗ ಮತ್ತು ಸಮಯ ಮಾತ್ರ ಲಭ್ಯ.")}</p>:<>
        <h2>{intent.category?intent.category==="schools"&&intent.name?t("Education","ಶಿಕ್ಷಣ"):categoryLabel(intent.category,kn):t("Matches","ಫಲಿತಾಂಶಗಳು")} · {results.length} · {radius} km</h2>
        <small>{t("Search","ಹುಡುಕಾಟ")} · {question}</small>
        <div className="hg-chips">
          {(intent.category||intent.name)&&<>
            {[1,3,5].filter(k=>k!==radius).map(k=><button key={k} onClick={()=>ask(k+" km")}>{t("Try","ಪ್ರಯತ್ನಿಸಿ")} {k} km</button>)}
            <button onClick={()=>ask(intent.open?"Any hours":"Open now")}>{intent.open?t("Any hours","ಎಲ್ಲ ಸಮಯ"):t("Open now","ಈಗ ತೆರೆದಿರುವುದು")}</button>
          </>}
          <button onClick={()=>{setIntent(interpret(""));setQuestion("");setDraft("");setLimit(3);}}>{t("New search","ಹೊಸ ಹುಡುಕಾಟ")}</button>
        </div>
        {intent.open && <small>{t("Only places with hours confirming they are open now.","ಈಗ ತೆರೆದಿರುವುದು ಖಚಿತವಾದ ಸ್ಥಳಗಳು ಮಾತ್ರ.")}</small>}
        {!results.length && <div className="hg-box">{t("No match in the available data. Try a wider range or suggest a place.","ಪಟ್ಟಿಯಲ್ಲಿ ಫಲಿತಾಂಶ ಇಲ್ಲ. ವ್ಯಾಪ್ತಿ ಹೆಚ್ಚಿಸಿ.")} <Link to="/add-place">{t("Suggest a place","ಸ್ಥಳ ಸೂಚಿಸಿ")} →</Link></div>}
        {results.slice(0,limit).map(card)}
        {results.length>limit&&<button className="hg-cta" onClick={()=>setLimit(n=>n+10)}>{t("Show more","ಇನ್ನಷ್ಟು")}</button>}
      </>}</div>}
      <p>{t("Answers use local listings. Unanswered searches share only a category, radius and reason with editors.","ಸ್ಥಳೀಯ ಪಟ್ಟಿಯಿಂದ ಉತ್ತರಗಳು. ಫಲಿತಾಂಶ ಇಲ್ಲದಾಗ ವಿಭಾಗ, ವ್ಯಾಪ್ತಿ ಮತ್ತು ಕಾರಣ ಮಾತ್ರ ಹಂಚಲಾಗುತ್ತದೆ.")}</p>
    </>}
    {mode==="rent"&&<BeforeRent rows={directory} homeId={home.id} kn={kn} radius={radius}/>}
    {mode==="prices" && <RetailPrices initial={priceItem} rows={local} kn={kn}/>}
    {mode==="compare" && <CompareEducation rows={local} kn={kn}/>}
    {mode==="review" && <BusinessReview rows={local} kn={kn}/>}
    {mode==="opportunities" && <OpportunityMap kn={kn} radius={radius} rows={directory} ready={radius<=3||!!far} radar={()=>setMode("check")}/>}
    {mode==="check" && <>
      <button className="hg-cta" onClick={()=>setMode("opportunities")}>{t("Business opportunity map","ವ್ಯಾಪಾರ ಅವಕಾಶಗಳ ನಕ್ಷೆ")} →</button>
      <DemandRadar initial={requestCategory} kn={kn} radius={radius}/>
      <button className="hg-cta" onClick={()=>setMode("review")}>{t("Check businesses & duplicates","ಅಂಗಡಿ ಮತ್ತು ನಕಲು ಪರಿಶೀಲಿಸಿ")} →</button>
      <h2>{t("Directory gaps","ಪಟ್ಟಿಯ ಕೊರತೆಗಳು")}</h2>
      <p>{t("Help neighbours check places within","ಸ್ಥಳ ಪರಿಶೀಲಿಸಲು ಸಹಾಯ ಮಾಡಿ")} {radius} km.</p>
      <div className="hg-box"><strong>{pins.length} {t("pins to check","ಸ್ಥಳ ಪರಿಶೀಲನೆಗಳು")}</strong>
        <small>{t("Missing or approximate positions","ಅಂದಾಜು ಅಥವಾ ಕಾಣೆಯಾದ ಸ್ಥಳಗಳು")}</small>
        <Link to="/help-check">{t("Help verify places","ಪರಿಶೀಲಿಸಲು ಸಹಾಯ ಮಾಡಿ")} →</Link></div>
      <div className="hg-box"><strong>{unknown.length} / {shops.length} {t("without clear hours","ಸಮಯ ತಿಳಿದಿಲ್ಲ")}</strong>
        <small>{t(appWords("Groceries, pharmacies, restaurants and bakeries","Groceries, restaurants and bakeries"),appWords("ದಿನಸಿ, ಔಷಧಾಲಯ, ಹೋಟೆಲ್ ಮತ್ತು ಬೇಕರಿ","ದಿನಸಿ, ಹೋಟೆಲ್ ಮತ್ತು ಬೇಕರಿ"))}</small>
        <button style={{padding:0,textDecoration:"underline"}} onClick={()=>setCheckHours(v=>!v)}>{checkHours?t("Show nearest six","ಆರು ಸ್ಥಳಗಳು"):t("Review all hours","ಎಲ್ಲ ಸಮಯ ಪರಿಶೀಲಿಸಿ")} →</button></div>
      {missing.length>0&&<p>{t("No entries yet","ಪಟ್ಟಿ ಇಲ್ಲ")} · {missing.map(c=>categoryLabel(c,kn)).join(", ")}</p>}
      <Link to="/add-place">{t("Suggest a missing place","ಸ್ಥಳ ಸೂಚಿಸಿ")} →</Link>
      <h2>{t("Help fill in hours","ಸಮಯ ತಿಳಿಸಿ")}</h2>
      {unknown.slice(0,checkHours?unknown.length:6).map(r=><Link className="hg-fix" key={r.id} to={"/contact?"+new URLSearchParams({type:"correction",shop:r.name,locality:r.area,mapRef:r.id})}>{r.name} <span>→</span></Link>)}
    </>}
    <p>{t("Approximate straight-line distances. Places without a usable distance from your chosen start are excluded.","ಅಂದಾಜು ನೇರ ದೂರ. ದೂರ ಲಭ್ಯವಿಲ್ಲದ ಸ್ಥಳಗಳನ್ನು ಹೊರಗಿಡಲಾಗಿದೆ.")}</p>
    <small>© OpenStreetMap contributors · Overture Maps</small>
  </div>;
}
