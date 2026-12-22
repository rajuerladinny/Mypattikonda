import { ListingShare } from "./ListingShare";
import { CoverageStrip } from "./CoverageStrip";
import { placeLabels } from "./localPlaces";
import { ShopIcon, Pin, shopTint } from "./ShopIcon";
import { rankShops, useNearbyEngine } from "./nearbyEngine";
import { Fragment, useEffect, useMemo, useState, type CSSProperties } from "react";
import { CategoryHero } from "./CategoryHero";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { editorToken, type PlaceCard } from "../api";
import { exactSpot, localAliases, localMapUrl, localRetail, matchesLocalCategory, shopKey, walkingOrigins, walkingRoute } from "./localRetail";
import { ANCHOR, HERE_ID, fromOrigin, hasPosition, saveHere, saveArea, isAway, isLocated, originsWith, useConfirmedRows, useMyApartment, usePositions, withPositions } from "./myApartment";
import { CityRetail } from "./CityRetail";
import { ReportRows, type ResultRow } from "./resultPins";
import type { Placed } from "./myApartment";
import type { CityRow } from "./cityNearby";
import { ImHere } from "./ImHere";
import { CardMore } from "./CardMore";
import { openNow, phoneOf, phoneText, DIET_TEXT, dietOf, foodOf, foodText, FOOD_TEXT, matchesFood } from "./placeDetails";
import { SECTION_TEXT, roughDistance, sectionOf, toggleFavourite, travelTime, useFavourites, type Section } from "./favourites";
import { ApartmentPicker } from "./ApartmentPicker";
import { useFarPlaces, type LocalRow } from "./areaData";
import { addLink, isShopKind } from "./AddPlace";
import { NEAR_FEW, NearHomeAsk } from "./NearHomeAsk";
import { TripButton } from "./TripPanel";
import "./nearby-retail.css";

// Walking figure for walkable places; a clock for the ones an auto ride away.
const Walk=({auto}:{auto:boolean})=>auto
  ? <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/></svg>
  : <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="2.6" r="1.4" fill="currentColor" stroke="none"/><path d="M8.6 5.2 6.8 9.2l2.4 1.6.8 3.6M8.6 5.2l2.2 2.6 2 .6M6.8 9.2l-1.6 4.4M8.2 5.4 5.6 6.6l-.8 2.2"/></svg>;

export const labels: Record<string, string[]> = {
  ...placeLabels,
  school:["School","ಶಾಲೆ"], college:["Higher education","ಉನ್ನತ ಶಿಕ್ಷಣ"], pu:["PU college","ಪಿಯು ಕಾಲೇಜು"],
  preschool:["Preschool","ಪೂರ್ವಶಾಲೆ"], tuition:["Tuition","ಟ್ಯೂಷನ್"],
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
import { placeMatcher } from "./placeMatch";
export function localCandidates(category:string,term:string,confirmed:readonly LocalRow[]=[]) {
  const normalized=shopKey(term);
  const smart=placeMatcher(term);
  return [...localRetail,...(confirmed as unknown as typeof localRetail)].filter(s=>{
    if(!matchesLocalCategory(category,s.category)) return false;
    if(normalized && ![s.name,s.area,s.category,...localAliases(s.name),...(labels[s.type]??[]),...foodOf(s.id).flatMap(k=>FOOD_TEXT[k]??[])].some(v=>shopKey(v).includes(normalized)) && !smart(s,localAliases(s.name))) return false;
    return true;
  });
}

type Props = {category:string; term?:string; radius:number; offset?:number; verified:PlaceCard[]; only?:(s:typeof localRetail[number])=>boolean; hero?:boolean; picker?:boolean;
  /** The results map: gets the rows shown here, and can ask for one card to be brought into view. */
  onRows?:(rows:readonly ResultRow[])=>void; focus?:{id:string}};
export function NearbyRetail({category,term="",radius,offset=0,verified,only,hero=false,picker=true,onRows,focus}:Props) {
  const engine=useNearbyEngine();
  const kn=useLang().lang==="kn";
  const [expanded,setExpanded]=useState(false);
  const [origin,setOrigin]=useState("");
  const [kind,setKind]=useState("");
  const [food,setFood]=useState(""); // veg / non-veg / a kind of food, on food lists
  const positions=usePositions();
  const editor=!!editorToken.get(); // collecting positions is editors' field work; visitors see the plain cards
  const confirmed=useConfirmedRows();
  const origins=useMemo(()=>originsWith(positions,confirmed),[positions,confirmed]);
  const [home,chooseHome]=useMyApartment(origins);
  const [hereMsg,setHereMsg]=useState("");
  const [flash,setFlash]=useState("");
  const favourites=useFavourites();
  useEffect(()=>{ // a hero pick or mini-map dot: bring that card into view and light it up briefly
    if(!flash) return;
    const card=document.querySelector<HTMLElement>(`[data-place="${CSS.escape(flash)}"]`);
    card?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});
    const t=setTimeout(()=>setFlash(""),2200); return ()=>clearTimeout(t);
  },[flash]);
  useEffect(()=>{ if(focus){setExpanded(true);setFlash(focus.id);} },[focus]);
  const pickHere=()=>{
    if(!("geolocation" in navigator)){setHereMsg(kn?"ಈ ಫೋನ್ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಲು ಆಗುವುದಿಲ್ಲ.":"This phone can't share its location.");return;}
    setHereMsg(kn?"ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…":"Finding your location…");
    navigator.geolocation.getCurrentPosition(p=>{
      setHereMsg(saveHere(p.coords.latitude,p.coords.longitude)?"":(kn?"ನೀವು ಬೆಂಗಳೂರಿನ ಹೊರಗೆ ಇದ್ದೀರಿ; ಪ್ರದೇಶವನ್ನು ಹೆಸರಿನಿಂದ ಆರಿಸಿ.":"You're outside Bengaluru; choose an area by name instead."));
    },()=>setHereMsg(kn?"ಈ ಸೈಟ್‌ಗೆ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.":"Allow location for this site, then try again."),{enableHighAccuracy:true,timeout:20000,maximumAge:60000});
  };
  const homeName=home.id===HERE_ID?(kn?"ನಿಮ್ಮ":"you"):home.name;
  const away=isAway(home); // anywhere else in Bengaluru: the whole-city list from the server
  const moved=home.id!==ANCHOR.id&&hasPosition(home);
  useFarPlaces(!away&&(radius>3||moved||!!term)); // places beyond 3 km of Sowmya Sankalp load only when this list can reach them
  // An apartment placed only by estimate makes every distance from it rough too.
  const homeRough=moved&&(positions[home.id]?.[2]??localRetail.find(r=>r.id===home.id)?.pos)==="estimate";
  const shift=moved?0:offset; // distances are from the chosen apartment itself
  const pickerEl=picker && <ApartmentPicker kn={kn} home={home} origins={origins.filter(o=>o.id!==ANCHOR.id&&(o.id===home.id||o.band<=radius*1000))}
    onHere={()=>{setExpanded(false);pickHere();}} onPick={id=>{setExpanded(false);setHereMsg("");chooseHome(id);}}
    onArea={l=>{setExpanded(false);setHereMsg("");saveArea(l);}}/>;
  if(away) return <CityRetail category={category} term={term} radius={radius} home={home as Placed} kn={kn} hero={hero} labels={labels} onRows={onRows} focus={focus}
    only={only as ((s:CityRow)=>boolean)|undefined} picker={<>{pickerEl}{hereMsg && <p className="small" role="status" data-testid="here-msg">{hereMsg}</p>}</>}/>;
  const candidates=fromOrigin(withPositions(localCandidates(category,term,confirmed).filter(s=>!only||only(s)),positions),home);
  const ranked=rankShops(engine,candidates,verified,term,radius,0,0,shift).map(hit=>hit.item);
  // Places re-measured from the chosen apartment first; those still measured from Sowmya Sankalp after them.
  const matches=[...ranked.filter(s=>!s.fromAnchor),...ranked.filter(s=>s.fromAnchor)];
  if(!matches.length) return null;
  const types=[...new Set(matches.map(s=>s.type))];
  const chosen=types.find(t=>t===kind);
  const typed=chosen ? matches.filter(s=>s.type===chosen) : matches;
  // Food chips (Pure veg, Non-veg, then the commonest kinds of food) where enough places say what they serve.
  const kindCount=new Map<string,number>();
  for(const s of typed) for(const k of foodOf(s.id)) kindCount.set(k,(kindCount.get(k)??0)+1);
  const foodChips=[...(typed.some(s=>dietOf(s.id)==="veg")?["veg"]:[]),...(typed.some(s=>matchesFood(s.id,"non-veg"))?["non-veg"]:[]),
    ...[...kindCount].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,7).map(([k])=>k)];
  const foodPick=foodChips.length>=3&&foodChips.includes(food)?food:"";
  const rows=foodPick ? typed.filter(s=>matchesFood(s.id,foodPick)) : typed;
  const mine=rows.filter(s=>favourites.includes(s.id)).sort((a,b)=>a.band-b.band).slice(0,8);
  const shown=rows.slice(0,expanded?undefined:4);
  // Distance headings (Next door / Short walk / Auto ride) when the list runs by distance and spans more than one.
  const sectioned=!term&&new Set(shown.map(s=>sectionOf(s.band))).size>1;
  const headed=new Set<Section>();
  const innerRadius=radius===5?3:1;
  // Within 1 km of the starting point (places not re-measured from it count only when it is Sowmya Sankalp itself).
  const nearCount=matches.filter(s=>s.band<=1000&&(!moved||!s.fromAnchor)).length;
  const askNear=isShopKind(category)&&!term&&nearCount<NEAR_FEW;
  const outerCount=rows.filter(s=>s.band/1000+shift>innerRadius).length;
  return <>
    {onRows && <ReportRows rows={rows} onRows={onRows}/>}
    {hero && !term && <CategoryHero category={category} rows={matches} radius={radius} kn={kn}
      centre={hasPosition(home)?home:ANCHOR} centreLabel={home.id===HERE_ID?(kn?"ನೀವು":"You"):hasPosition(home)?home.name:"Sowmya Sankalp"}
      typeLabel={t=>labels[t]?.[kn?1:0]??t} onPick={id=>{setKind("");setExpanded(true);setFlash(id);}}/>}
  <section className="near-retail" data-engine={engine?"rust":"js"} aria-label={kn?"ಸ್ಥಳೀಯ ನಕ್ಷೆ ಫಲಿತಾಂಶಗಳು":"Local map results"}>
    <header><Pin/><strong>{kn?homeName+" ಸುತ್ತಮುತ್ತ":"Around "+homeName}</strong><span>{rows.length}</span></header>
    {pickerEl}
    {hereMsg && <p className="small" role="status" data-testid="here-msg">{hereMsg}</p>}
    <CoverageStrip category={category} kn={kn}/>
    {!hasPosition(home) && <div className="apartment-unplaced" data-testid="apartment-unplaced">
      <p>{kn?`${home.name} ಸ್ಥಾನ ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ; ದೂರಗಳು ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ.`
        :`${home.name} isn't placed on the map yet, so distances are from Sowmya Sankalp.`}</p>
      {editor && <ImHere key={home.id} id={home.id} name={home.name} kn={kn} located={false}/>}
    </div>}
    {types.length>6 ? <label className="retail-origin">{kn?"ಸ್ಥಳದ ಪ್ರಕಾರ":"Place type"}
      <select className="input" value={chosen??""} onChange={e=>{setKind(e.target.value);setExpanded(false)}}>
        <option value="">{kn?"ಎಲ್ಲ":"All"}</option>
        {types.map(type=><option key={type} value={type}>{labels[type]?.[kn?1:0]??type}</option>)}
      </select>
    </label> : types.length>1 && <div className="retail-types" role="group" aria-label={kn?"ಸ್ಥಳದ ಪ್ರಕಾರ":"Place type"}>
      {["",...types].map(type=><button type="button" key={type} className="chip"
        aria-pressed={(chosen??"")===type} onClick={()=>{setKind(type);setExpanded(false)}}>
        {type && <ShopIcon kind={type}/>}{type ? (labels[type]?.[kn?1:0]??type) : kn?"ಎಲ್ಲ":"All"}
      </button>)}
    </div>}
    {foodChips.length>=3 && <div className="retail-types food-chips" role="group" aria-label={kn?"ಆಹಾರದ ಪ್ರಕಾರ":"Type of food"} data-testid="food-chips">
      {["",...foodChips].map(k=><button type="button" key={k} className={"chip"+(k==="veg"||k==="non-veg"?" diet-chip is-"+k:"")}
        aria-pressed={foodPick===k} onClick={()=>{setFood(k);setExpanded(false)}}>
        {(k==="veg"||k==="non-veg") && <b className="diet-mark" aria-hidden="true"/>}
        {k==="" ? (kn?"ಎಲ್ಲ":"All") : k==="veg" ? DIET_TEXT.veg[kn?1:0] : k==="non-veg" ? DIET_TEXT["non-veg"][kn?1:0] : foodText(k,kn)}
      </button>)}
    </div>}
    {foodPick && <p className="small food-note" data-testid="food-note">{kn
      ?"ಏನು ಸಿಗುತ್ತದೆ ಎಂದು ತಿಳಿದಿರುವ ಸ್ಥಳಗಳು ಮಾತ್ರ (OpenStreetMap, Overture, ಅಥವಾ ಹೆಸರಿನಲ್ಲೇ ಇದ್ದರೆ)."
      :"Only places whose food is known (from OpenStreetMap, Overture, or the place's own name)."}</p>}
    <label className="retail-origin">{kn?"ನಡಿಗೆ ಮಾರ್ಗದ ಆರಂಭ":"Walking directions from"}
      <select className="input" value={origin} onChange={e=>setOrigin(e.target.value)}>
        <option value="">{kn?"ನಕ್ಷೆ ಮಾತ್ರ":"Map only"}</option>
        <option value="pilot">Sowmya Sankalp</option>
        {walkingOrigins.map(([name,id])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    {mine.length>0 && <div className="my-places" data-testid="my-places">
      <h3><span aria-hidden="true">★</span> {kn?"ನನ್ನ ಸ್ಥಳಗಳು":"My places"}</h3>
      <div>{mine.map(s=><button type="button" key={s.id} onClick={()=>{setExpanded(true);setFlash(s.id);}}>
        {s.name}<b>{isLocated(s)?travelTime(s.band,kn):roughDistance(s.band,kn)}</b></button>)}</div>
    </div>}
    <div className="near-retail-list">{shown.map(s=>{
      const band=s.band<1000?s.band+" m":s.band/1000+" km";
      // Measured from an estimated position (worked out from the address, about 200 m off): say "about".
      const rough=moved&&!s.fromAnchor&&s.id!==home.id&&(homeRough||s.pos==="estimate");
      // Not on the map yet: only a rough distance, so no travel time (it could be wrong by a section or more).
      const unplaced=!isLocated(s)&&s.id!==home.id&&s.id!==HERE_ID&&s.id!==ANCHOR.id;
      const far=s.fromAnchor?(kn?" · ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ":" · from Sowmya Sankalp"):"";
      const tint=shopTint(s.type);
      const near=s.band<=500?"near":s.band<=1500?"mid":"far";
      const sec=sectionOf(s.band), head=sectioned&&!headed.has(sec)&&(headed.add(sec),true);
      const fav=favourites.includes(s.id);
      const open=openNow(s.id,kn), phone=phoneOf(s.id), diet=dietOf(s.id), foods=foodOf(s.id);
      const typeText=labels[s.type]?.[kn?1:0]??s.type;
      // "Biryani · Andhra" says more than "Restaurant"; other places keep their type in front ("Cafe · Juice").
      const label=!foods.length?typeText:[...(s.type==="restaurant"?[]:[typeText]),...foods.map(k=>foodText(k,kn))].slice(0,2).join(" · ");
      return <Fragment key={s.id}>{head && <h3 className="near-section" data-testid="near-section">
        {SECTION_TEXT[sec][kn?2:0]} <small>{SECTION_TEXT[sec][kn?3:1]}</small></h3>}
      <article className={[editor&&"has-here",flash===s.id&&"is-flash"].filter(Boolean).join(" ")||undefined} data-near={near} data-place={s.id}
        style={{"--tint":tint.bg,"--ink":tint.ink} as CSSProperties}>
        <ShopIcon kind={s.type}/>
        <div className="shop-info"><small>{label}</small>{hero && <i className="pilot-local">{kn ? "ಸ್ಥಳೀಯ ಪಟ್ಟಿ" : "Local list"}</i>}
          {diet && <i className={"shop-diet is-"+diet} data-testid="diet"><b className="diet-mark" aria-hidden="true"/>{DIET_TEXT[diet][kn?1:0]}</i>}
          <strong>{s.name}</strong><span>{s.area}</span>
          {unplaced && <em className="shop-unplaced" data-testid="unplaced">{kn?"ನಕ್ಷೆಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ · ದೂರ ಅಂದಾಜು":"Not on the map yet · rough distance"}</em>}
          {open && <em className={"shop-open"+(open.open?" is-open":"")} data-testid="open-now">{open.text}</em>}</div>
        {editor && <ImHere id={s.id} name={s.name} kn={kn} located={isLocated(s)}/>}
        <div className="shop-tools">
          <span className="shop-band" title={kn?band+" ಒಳಗೆ":"Within "+band}><Walk auto={s.band>1500}/>{unplaced?roughDistance(s.band,kn):(rough?"≈ ":"")+travelTime(s.band,kn)}{far}</span>
        {phone && <a className="shop-call" href={"tel:"+phone} data-testid="call"
          aria-label={(kn?"ಕರೆ ಮಾಡಿ: ":"Call ")+s.name+" · "+phoneText(phone)} title={phoneText(phone)}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 2.8h2.6l1.3 3.6-1.8 1.2a9.5 9.5 0 0 0 4.8 4.8l1.2-1.8 3.6 1.3v2.6a1.8 1.8 0 0 1-2 1.8A14.5 14.5 0 0 1 3.7 4.8a1.8 1.8 0 0 1 1.8-2z"/></svg>
          <span>{kn?"ಕರೆ":"Call"}</span></a>}
        {hero && <ListingShare name={s.name} kn={kn} path={"/map?" + new URLSearchParams({
          pilot:"kodigehalli", view:"list", radius:"5", q:s.name, lang:kn?"kn":"en"
        })}/>}
        <a className="shop-map" target="_blank" rel="noreferrer" aria-label={(origin?(kn?"ನಡಿಗೆ ":"Walk to "):(kn?"ನಕ್ಷೆ ":"Map for "))+s.name+" · "+s.area}
          href={origin?walkingRoute(origin,s.name,s.id,exactSpot(s)):localMapUrl(s)} data-exact={exactSpot(s)?"":undefined}>
          {origin?(kn?"ನಡಿಗೆ":"Walk"):(kn?"ನಕ್ಷೆ" :"Map")} <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg></a>
        </div>
        <button type="button" className={"shop-fav"+(fav?" is-on":"")} aria-pressed={fav} onClick={()=>toggleFavourite(s.id)}
          aria-label={(kn?"ನನ್ನ ಸ್ಥಳಗಳಿಗೆ ಸೇರಿಸಿ: ":"Save to My places: ")+s.name}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill={fav?"currentColor":"none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M10 2.6l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.6 8l5.1-.7z"/></svg>
        </button>
        <CardMore id={s.id} name={s.name} kn={kn} extra={onRows && isLocated(s) && <TripButton menu kn={kn}
            stop={{id:s.id,name:s.name,kind:s.type,area:s.area,lat:s.lat,lon:s.lon,rough:s.pos==="estimate"}}/>}
          canReport={s.id!==home.id&&s.id!==HERE_ID&&!s.fromAnchor&&s.id!==ANCHOR.id}
          fixTo={"/contact?"+new URLSearchParams({type:"correction",shop:s.name,locality:s.area,mapRef:s.id})}/>
      </article></Fragment>;
    })}</div>
    {askNear && <NearHomeAsk category={category} near={nearCount} kn={kn}
      home={home.id===HERE_ID?(kn?"ನಿಮ್ಮ ಸ್ಥಳ":"you"):home.id===ANCHOR.id&&kn?"ಸೌಮ್ಯ ಸಂಕಲ್ಪ್":home.name}/>}
    <footer>{rows.length>4 && <button className="btn btn-small btn-quiet" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {expanded?(kn?"ಕಡಿಮೆ ತೋರಿಸಿ":"Show fewer"):(kn?"ಎಲ್ಲ "+rows.length+" ನೋಡಿ":"See all "+rows.length)}
    </button>}{(isShopKind(category)||category==="shops") && <Link className="near-add-shop" data-testid="add-shop-link" to={addLink("shop",term,category)}>
      {kn?"ಅಂಗಡಿ ಕಾಣೆಯಾಗಿದೆಯೇ? ಸೇರಿಸಿ":"Shop missing? Add it"}</Link>}<Link to="/contact?type=correction">{kn?"ತಿದ್ದುಪಡಿ ಸೂಚಿಸಿ":"Report a correction"}</Link></footer>
    {/* Counts, sources and the "not verified" note: kept under the list so the cards come first. */}
    <div className="near-credits" data-testid="near-credits">
      <p>{kn?"ನಕ್ಷೆಯ ಅಂದಾಜು ದೂರ. ಸ್ಥಳ ಮತ್ತು ಸಮಯವನ್ನು ಮನ ಊರು ಪರಿಶೀಲಿಸಿಲ್ಲ.":"Approximate range from the apartment pin. Locations and hours haven’t been verified by Mana Ooru."}</p>
      {rows.some(s=>s.id.startsWith("osm-")||s.pos==="estimate") && <p className="small muted">{kn?"ಕೆಲವು ಸ್ಥಳಗಳು: ":"Some places: "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>}
      {rows.some(s=>phoneOf(s.id)||openNow(s.id,kn)) && <p className="small muted">{kn
        ?"ಸಮಯ ಮತ್ತು ಫೋನ್: OpenStreetMap ಮತ್ತು Overture ನಿಂದ. ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."
        :"Hours and phone numbers come from OpenStreetMap and Overture. Call ahead to be sure."}</p>}
      {rows.some(s=>dietOf(s.id)||foodOf(s.id).length) && <p className="small muted" data-testid="food-credits">{kn
        ?"ಸಸ್ಯ/ಮಾಂಸಾಹಾರ ಮತ್ತು ಆಹಾರದ ಪ್ರಕಾರ: OpenStreetMap, Overture, ಅಥವಾ ಸ್ಥಳದ ಹೆಸರಿನಿಂದ (ಉದಾ. \"Pure Veg\"). ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಲು ಕೇಳಿ."
        :"Veg / non-veg and the type of food come from OpenStreetMap, Overture, or the place's own name (e.g. \"Pure Veg\"). Ask to be sure."}</p>}
      {rows.some(s=>s.pos==="overture") && <p className="small muted">{kn?"ಕೆಲವು ಸ್ಥಾನಗಳು: ":"Some positions: "}
        <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a> (CDLA-Permissive-2.0)</p>}
      {radius>1 && <p aria-live="polite">
        {kn ? `${innerRadius} ಕಿಮೀ ಒಳಗೆ ${rows.length-outerCount} · ${innerRadius} ರಿಂದ ${radius} ಕಿಮೀ ನಡುವೆ ${outerCount}`
            : `${rows.length-outerCount} within ${innerRadius} km · ${outerCount} between ${innerRadius} and ${radius} km`}
      </p>}
    </div>
  </section></>;
}
