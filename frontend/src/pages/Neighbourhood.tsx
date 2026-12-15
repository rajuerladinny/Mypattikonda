import { placeGroups } from "../components/localPlaces";
import { ShopGuide } from "../components/ShopGuide";
import { ShopIcon } from "../components/ShopIcon";
import { NearbyRetail } from "../components/NearbyRetail";
import { hasLocalResults, mapShopKind, localRetail, matchesLocalCategory } from "../components/localRetail";
import { ResidentShops } from "../components/ResidentShops";
import { MapShops } from "../components/MapShops";
import { ApartmentRequest } from "../components/ApartmentRequest";
import { LocationFirst } from "../components/LocationFirst";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api, request } from "../api";
import { useAreas } from "../components/AreaBar";
import { AskDirectory } from "../components/AskDirectory";
import { useLang } from "../i18n";
import { kmBetween, useOoru } from "../ooru";
import { toggle, togglePlace, update, useResident } from "../resident";
import { placePath, useTitle, formatShow } from "../util";
import type { Offer } from "./Business";
import "./neighbourhood.css";

const pilot = "kodigehalli-kr-puram";
const hub = "/map?pilot=kodigehalli&view=list";
const sections = [
  ["near","Nearby","ಹತ್ತಿರ"], ["saved","Saved","ಉಳಿಸಿದವು"], ["board","Community","ಸಮುದಾಯ"],
  ["offers","Offers","ಆಫರ್‌ಗಳು"], ["alerts","Alerts","ಸೂಚನೆಗಳು"], ["ask","Ask","ಕೇಳಿ"],
] as const;
const categories = [
  ["kirana","Groceries","ದಿನಸಿ"], ["bakeries","Bakeries & cakes","ಬೇಕರಿ ಮತ್ತು ಕೇಕ್"], ["fruit-veg-flowers","Fruit & veg","ಹಣ್ಣು ಮತ್ತು ತರಕಾರಿ"], ["shops","All shops","ಎಲ್ಲಾ ಅಂಗಡಿಗಳು"], ["pharmacies","Pharmacies","ಔಷಧಾಲಯಗಳು"],
  ["restaurants","Restaurants","ಉಪಾಹಾರ ಗೃಹಗಳು"], ["cafes-juice","Juice & cafés","ಜ್ಯೂಸ್ ಮತ್ತು ಕೆಫೆ"], ["salons","Salons","ಸಲೂನ್‌ಗಳು"], ["schools","Schools","ಶಾಲೆಗಳು"],
  ["tuition-preschools","Tuition & preschool","ಟ್ಯೂಷನ್ ಮತ್ತು ಪೂರ್ವಶಾಲೆ"],
  ["colleges","Colleges","ಕಾಲೇಜುಗಳು"], ["auto-repair","Mechanics","ಮೆಕ್ಯಾನಿಕ್‌ಗಳು"],
  ...Object.entries(placeGroups).map(([key,[en,kn]])=>[key,en,kn] as const),
] as const;

export function Neighbourhood() {
  return useOoru().town.slug === "bengaluru" ? <Dashboard/> : <Navigate replace to="/"/>;
}

function Dashboard() {
  const {lang,pick,locale}=useLang();
  const t=(en:string,kn:string)=>lang==="kn"?kn:en;
  useTitle(t("My apartment","ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್"));
  const prefs=useResident();
  const [params,setParams]=useSearchParams();
  const tab=sections.find(([id])=>params.get("tab")===id)?.[0] ?? "near";
  const [cat,setCat]=useState<string>("kirana");
  const [radius,setRadius]=useState(3);
  const area=useAreas().find(a=>a.slug===pilot);
  const apartments=useQuery({
    queryKey:["resident-apartments",area?.latitude,area?.longitude],
    enabled:area?.latitude!=null && area.longitude!=null,
    queryFn:()=>api.places({category:["apartments"],near_lat:area!.latitude!,near_lng:area!.longitude!,radius_km:5,mapped:"true",verified:"true",limit:100}),
    staleTime:300000,
  });
  const home=apartments.data?.items.find(a=>a.slug===prefs.home);
  const lat=home?.latitude ?? area?.latitude, lng=home?.longitude ?? area?.longitude;
  const areaSlug=home?.area?.slug ?? pilot;
  const nearby=useQuery({
    queryKey:["resident-near",lat,lng,cat,radius],
    enabled:tab==="near" && lat!=null && lng!=null && (!prefs.home || !!home),
    queryFn:()=>api.places({near_lat:lat!,near_lng:lng!,...(cat==="shops"?{group:"shops" as const}:{category:[cat]}),radius_km:radius,verified:"true",mapped:"true",limit:20}),
    staleTime:60000,
  });
  const notices=useQuery({queryKey:["resident-notices"],queryFn:api.notices,enabled:tab==="alerts",refetchInterval:300000});
  const relevant=[...(notices.data?.current??[]),...(notices.data?.upcoming??[])].filter(n=>
    prefs.topics.includes(n.kind) && (!n.town || n.town.slug===areaSlug));
  const offers=useQuery({queryKey:["resident-offers"],enabled:tab==="offers",
    queryFn:()=>request<Offer[]>("/offers"),refetchInterval:60000});
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
  const active=offers.data?.filter(o=>o.starts_on<=today && o.ends_on>=today)
    .sort((a,b)=>Number(prefs.coupons.includes(b.id))-Number(prefs.coupons.includes(a.id)));
  const retail=hasLocalResults(cat);
  const osmKind=mapShopKind(cat);
  const offset=lat!=null && lng!=null && area?.latitude!=null && area.longitude!=null
    ? kmBetween({latitude:lat,longitude:lng},{latitude:area.latitude,longitude:area.longitude}) : null;
  const education=["schools","colleges","tuition-preschools"].includes(cat);
  const unavailable=t("Could not refresh. Please check your connection.","ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ.");
  const ready=!prefs.home || !!home;
  const hasReferences=offset!=null && localRetail.some(s=>matchesLocalCategory(cat,s.category) && s.band/1000+offset<=radius);
  return <div className="resident wrap">
    <LocationFirst/>
    <section className="resident-hero">
      <span>{t("BENGALURU   /   KODIGEHALLI","ಬೆಂಗಳೂರು   /   ಕೊಡಿಗೇಹಳ್ಳಿ")}</span>
      <h1>{t("My apartment","ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್")}</h1>
      <label htmlFor="home-pin">{t("Measure distances from","ದೂರ ಅಳೆಯುವ ಸ್ಥಳ")}</label>
      <select className="input" id="home-pin" value={prefs.home} onChange={e=>update({home:e.target.value})}>
        <option value="">{t("Sowmya Sankalp · map pin","ಸೌಮ್ಯ ಸಂಕಲ್ಪ್ · ನಕ್ಷೆಯ ಬಿಂದು")}</option>
        {!ready && <option value={prefs.home}>{t("Saved apartment unavailable","ಉಳಿಸಿದ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಲಭ್ಯವಿಲ್ಲ")}</option>}
        {apartments.data?.items.map(a=><option key={a.slug} value={a.slug}>{pick(a.name_en,a.name_te)}</option>)}
      </select>
      <small>{t("Saved on this device. No flat number needed.","ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗುತ್ತದೆ. ಫ್ಲಾಟ್ ಸಂಖ್ಯೆ ಅಗತ್ಯವಿಲ್ಲ.")}</small>
      <ApartmentRequest/>
    </section>
    <nav className="resident-nav">{sections.map(([id,en,kn])=>
      <button key={id} aria-pressed={tab===id} onClick={()=>setParams({tab:id},{preventScrollReset:true})}>{t(en,kn)}</button>)}</nav>
    {tab==="near" && <>
      <section>
        <h2>{t("Near home","ಮನೆಯ ಹತ್ತಿರ")}</h2>
        <ShopGuide kn={lang==="kn"}>
        <div className="shop-shortcuts">
          {([["kirana","Groceries","ದಿನಸಿ"],["pharmacies","Pharmacy","ಔಷಧಾಲಯ"],["bakeries","Bakery","ಬೇಕರಿ"],["restaurants","Food","ಊಟ"],
            ["schools","Schools","ಶಾಲೆಗಳು"],["colleges","Colleges","ಕಾಲೇಜುಗಳು"],["tuition-preschools","Preschool & tuition","ಪೂರ್ವಶಾಲೆ"],["salons","Salons","ಸಲೂನ್‌ಗಳು"]] as const).map(([key,en,kn])=>
            <button key={key} type="button" aria-pressed={cat===key} onClick={()=>setCat(key)}>
              <ShopIcon kind={key}/>{t(en,kn)}
            </button>)}
        </div>
        <div className="resident-row resident-distance">
          <select className="input" aria-label={t("Nearby category","ವಿಭಾಗ")} value={cat} onChange={e=>setCat(e.target.value)}>
            {categories.map(([k,en,kn])=><option key={k} value={k}>{t(en,kn)}</option>)}
          </select>
          {[1,3,5].map(r=><button key={r} aria-pressed={radius===r} onClick={()=>setRadius(r)}>{r} km</button>)}
        </div>
        {education && <details><summary>{t("Admissions checklist","ಪ್ರವೇಶ ಪರಿಶೀಲನಾ ಪಟ್ಟಿ")}</summary>
          <p>{t("Confirm availability directly with each institution.","ಪ್ರವೇಶ ಲಭ್ಯತೆಯನ್ನು ಸಂಸ್ಥೆಯೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿ.")}</p>
          {[["dates","Dates & eligibility","ದಿನಾಂಕ ಮತ್ತು ಅರ್ಹತೆ"],["fees","Fees & transport","ಶುಲ್ಕ ಮತ್ತು ಸಾರಿಗೆ"],["visit","Campus visit","ಭೇಟಿ"]].map(([k,en,kn])=>
            <label key={k} className="block"><input type="checkbox" checked={prefs.schools.includes(cat+k)} onChange={()=>update({schools:toggle(prefs.schools,cat+k)})}/> {t(en,kn)}</label>)}
        </details>}
        {nearby.isError || apartments.isError || !ready && !apartments.isPending ? <p role="alert">{unavailable}</p> :
          lat==null || nearby.isPending ? <p role="status">{t("Finding places…","ಹುಡುಕಲಾಗುತ್ತಿದೆ…")}</p> :
          nearby.data.items.length===0 ? osmKind || hasReferences ? null : retail && radius<5 ? <button className="btn btn-small" onClick={()=>setRadius(radius===1?3:5)}>{t("No matches here. Search within ","ಇಲ್ಲಿ ಫಲಿತಾಂಶಗಳಿಲ್ಲ. ಹುಡುಕಿ ")}{radius===1?3:5} km</button> : <p>{t("No verified listings in this radius yet.","ಇಲ್ಲಿ ಇನ್ನೂ ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳಿಲ್ಲ. ದೂರ ಹೆಚ್ಚಿಸಿ ಅಥವಾ ಸ್ಥಳ ಸೂಚಿಸಿ.")}</p> :
          nearby.data.items.map(p=><div className="resident-item" key={p.slug}>
            <Link to={placePath(p)}>{pick(p.name_en,p.name_te)} · {p.distance_km} km</Link>
            <button aria-pressed={prefs.saved.some(x=>x.slug===p.slug)} onClick={()=>togglePlace(p)}>{prefs.saved.some(x=>x.slug===p.slug)?t("Saved","ಉಳಿಸಲಾಗಿದೆ"):t("Save","ಉಳಿಸಿ")}</button>
          </div>)}
        {(cat==="kirana" || cat==="shops") && !prefs.home && <ResidentShops verified={nearby.data?.items??[]}/>}
        {retail && ready && offset!=null && <NearbyRetail hero key={"local-"+cat+radius+prefs.home} category={cat}
          radius={radius} offset={offset} verified={nearby.data?.items??[]}/>}
        {osmKind && ready && lat!=null && lng!=null && <MapShops key={cat+radius+prefs.home} lat={lat} lng={lng}
          radius={radius} expand={setRadius} kind={osmKind} verified={nearby.data?.items??[]}/>}
        <div className="resident-row"><Link to={hub+"&radius="+radius+(cat==="shops"?"&group=shops":"&category="+cat)}>{t("Search from Sowmya Sankalp","ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ ಹುಡುಕಿ")} →</Link><Link to={retail && cat!=="shops"?"/add-place?category="+cat:"/add-place"}>{t("Suggest a place","ಸ್ಥಳ ಸೂಚಿಸಿ")}</Link></div>
        </ShopGuide>
      </section>
      <section>
        <h2>{t("Book a service","ಸೇವೆಯನ್ನು ಬುಕ್ ಮಾಡಿ")}</h2>
        <div className="resident-grid">{[["plumber","Plumber","ಪ್ಲಂಬರ್"],["electrician","Electrician","ಎಲೆಕ್ಟ್ರಿಷಿಯನ್"],["mechanic","Mechanic","ಮೆಕ್ಯಾನಿಕ್"]].map(([id,en,kn])=>
          <Link key={id} to={"/home-services?skill="+id+"&area="+encodeURIComponent(areaSlug)}>{t(en,kn)}</Link>)}</div>
        <Link to="/home-services?bookings=1#my-bookings">{t("My bookings","ನನ್ನ ಬುಕಿಂಗ್‌ಗಳು")}</Link>
      </section>
    </>}
    {tab==="saved" && <section>
      <h2>{t("Saved places","ಉಳಿಸಿದ ಸ್ಥಳಗಳು")}</h2>
      {!prefs.saved.length && <Link to={hub}>{t("Browse verified places","ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳನ್ನು ನೋಡಿ")} →</Link>}
      {prefs.saved.map(s=><div className="resident-item" key={s.slug}><Link to={s.path}>{s.name}</Link><button onClick={()=>update({saved:prefs.saved.filter(x=>x.slug!==s.slug)})}>{t("Remove","ತೆಗೆದುಹಾಕಿ")}</button></div>)}
      <h2>{t("Recent searches","ಇತ್ತೀಚಿನ ಹುಡುಕಾಟಗಳು")}</h2>
      {prefs.recent.map(s=><Link className="resident-item" key={s} to={hub+"&q="+encodeURIComponent(s)}>{s} ↗</Link>)}
      {prefs.recent.length ? <button onClick={()=>update({recent:[]})}>{t("Clear history","ಇತಿಹಾಸ ಅಳಿಸಿ")}</button>:<Link to={hub}>{t("Start searching","ಹುಡುಕಿ")}</Link>}
    </section>}
    {tab==="board" && <section>
      <h2>{t("Residents only","ನಿವಾಸಿಗಳಿಗೆ ಮಾತ್ರ")}</h2>
      <p>{t("Join with association approval to read announcements, find maintenance contacts or buy, sell, rent and exchange items.","ಪ್ರಕಟಣೆಗಳು, ನಿರ್ವಹಣೆ ಸಂಪರ್ಕ ಮತ್ತು ಖರೀದಿ, ಮಾರಾಟ, ಬಾಡಿಗೆ ಅಥವಾ ವಿನಿಮಯಕ್ಕಾಗಿ ಸಂಘದ ಅನುಮತಿ ಪಡೆಯಿರಿ.")}</p>
      <Link className="btn" to="/society/space?market=1">{t("Apartment marketplace","ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಮಾರುಕಟ್ಟೆ")} →</Link>
      <Link className="btn" to="/society/space">{t("Members space","ಸದಸ್ಯರ ಸ್ಥಳ")} →</Link>
      <p><Link to="/society">{t("Register an association","ಸಂಘ ನೋಂದಣಿ")}</Link></p>
      <Link to="/property">{t("Public property listings","ಸಾರ್ವಜನಿಕ ಆಸ್ತಿ ಪಟ್ಟಿಗಳು")}</Link>
    </section>}
    {tab==="offers" && <section>
      <h2>{t("Bengaluru offers","ಬೆಂಗಳೂರು ಆಫರ್‌ಗಳು")}</h2>
      {offers.isError ? unavailable : !active ? "…" : !active.length ? t("No active offers today.","ಇಂದು ಸಕ್ರಿಯ ಆಫರ್‌ಗಳಿಲ್ಲ.") : active.map(o=>{
        const code=o.details?.match(/^Coupon:\s*([A-Z0-9_-]{2,32})\s*$/im)?.[1];
        const saved=prefs.coupons.includes(o.id);
        return <article key={o.id}><h3>{pick(o.title,o.title_te)}</h3>
          <strong>{o.place.name_en}</strong> · {t("Until","ವರೆಗೆ")} {o.ends_on}
          <p>{o.details}</p>{code && <p>{t("Show at checkout","ಕೌಂಟರ್‌ನಲ್ಲಿ ತೋರಿಸಿ")} <code>{code}</code></p>}
          <button aria-pressed={saved} onClick={()=>update({coupons:toggle(prefs.coupons,o.id)})}>{saved?t("Saved","ಉಳಿಸಲಾಗಿದೆ"):t("Save offer","ಆಫರ್ ಉಳಿಸಿ")}</button></article>;
      })}
    </section>}
    {tab==="alerts" && <section>
      <h2>{t("Area alerts","ಪ್ರದೇಶದ ಸೂಚನೆಗಳು")}</h2>
      <div className="resident-row">{[["power","Power","ವಿದ್ಯುತ್"],["water","Water","ನೀರು"],["road","Roads","ರಸ್ತೆ"]].map(([id,en,kn])=>
        <button key={id} aria-pressed={prefs.topics.includes(id)} onClick={()=>update({topics:toggle(prefs.topics,id)})}>{t(en,kn)}</button>)}</div>
      {notices.isError || !ready ? unavailable : notices.isPending ? "…" : !prefs.topics.length ? t("Choose a topic.","ವಿಷಯ ಆರಿಸಿ.") : !relevant.length ? <p>{t("No matching notices posted.","ಹೊಂದುವ ಸೂಚನೆಗಳಿಲ್ಲ.")}</p> :
        relevant.map(n=><article key={n.id}><h3>{pick(n.title_en,n.title_te)}</h3>{formatShow(n.starts_at,locale)}<p>{pick(n.body_en??"",n.body_te)}</p></article>)}
      <p><Link to="/alerts">{t("Manage notifications","ಅಧಿಸೂಚನೆಗಳ ನಿರ್ವಹಣೆ")} →</Link></p>
    </section>}
    {tab==="ask" && ready && lat!=null && lng!=null && <AskDirectory area={areaSlug} lat={lat} lng={lng}/>}
    {tab==="ask" && (!ready || lat==null || lng==null) && <p>{unavailable}</p>}
  </div>;
}
