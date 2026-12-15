import { NearbyRetail, localCandidates } from "../components/NearbyRetail";
import { useConfirmedRows } from "../components/myApartment";
import { hasLocalResults, mapShopKind } from "../components/localRetail";
import { ResidentShops } from "../components/ResidentShops";
import { MapShops } from "../components/MapShops";
import { ApartmentRequest } from "../components/ApartmentRequest";
import { remember, togglePlace, useResident } from "../resident";
import { useQuery } from "@tanstack/react-query";
import { lakeTypes, lakeCategories, CommunityLinks } from "../components/LakeGuide";
import { AskDirectory } from "../components/AskDirectory";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Group, type PlaceCard as Place } from "../api";
import { OpenBadge } from "../components/OpenBadge";
import { GuidedTour, type Step } from "../components/WelcomeTour";
import { useLang, type Key } from "../i18n";
import { placePath, useTitle } from "../util";
import { useAreas } from "../components/AreaBar";
import { townPath, useOoru } from "../ooru";

const GROUP_COLOR: Record<Group, string> = { shops: "#174AC6", services: "#C23B22", education: "#3C7A4A", movies: "#7A1F4B", landmarks: "#B07A12", visit: "#E0782B" };
const FILTERS: { id: Group | ""; key: Key }[] = [
  { id: "", key: "map.all" }, { id: "shops", key: "cat.shops" }, { id: "services", key: "cat.services" },
  { id: "education", key: "cat.education" }, { id: "movies", key: "cat.movies" }, { id: "visit", key: "nav.visit" },
];

type Geo = { state: "idle" | "locating" | "ok" | "denied"; lat?: number; lng?: number };

export function MapPage() {
  const [params] = useSearchParams();
  const pilot = useOoru().town.slug === "bengaluru" && params.get("pilot") === "kodigehalli";
  return pilot ? <PilotMap /> : <DirectoryMap />;
}

type Centre = { lat: number; lng: number };

const Glyph = ({ d }: { d: string }) => <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"
  strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={d} /></svg>;

/** The category picker: a pill showing the chosen category (green once one is on) that opens a sheet
 *  of icon tiles. On phones the sheet rises from the bottom; on wider screens it opens in the middle. */
function CategoryPicker({ value, onChange, tr }: { value: string; onChange: (id: string) => void; tr: (en: string, kn: string) => string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const cur = lakeTypes.find(([id]) => id === value);
  const pick = (id: string) => { sheet.current?.close(); if (id !== value) onChange(id); };
  return <>
    <button type="button" data-tour="category" data-testid="category-picker" data-value={value} aria-haspopup="dialog" className={"lake-cat" + (cur ? " is-set" : "")}
      onClick={() => sheet.current?.showModal()}>
      <Glyph d={cur ? cur[3] : "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"} />
      <span>{cur ? tr(cur[1], cur[2]) : tr("Choose a category", "ವಿಭಾಗ ಆರಿಸಿ")}</span>
      <Glyph d="m6 9 6 6 6-6" />
    </button>
    <dialog ref={sheet} className="cat-sheet" aria-labelledby="cat-sheet-title"
      onClick={e => { if (e.target === sheet.current) sheet.current.close(); }}>
      <div className="cat-sheet-head">
        <h2 id="cat-sheet-title">{tr("What are you looking for?", "ನಿಮಗೆ ಏನು ಬೇಕು?")}</h2>
        <button type="button" className="cat-close" aria-label={tr("Close", "ಮುಚ್ಚಿ")} onClick={() => sheet.current?.close()}>✕</button>
      </div>
      <div className="cat-grid">
        {lakeTypes.map(([id, en, kn, d]) => <button key={id} type="button" data-cat={id} aria-pressed={id === value} onClick={() => pick(id)}>
          <Glyph d={d} /><span>{tr(en, kn)}</span></button>)}
      </div>
      {cur && <button type="button" className="btn btn-quiet cat-all" onClick={() => pick("")}>{tr("Show all categories", "ಎಲ್ಲಾ ವಿಭಾಗಗಳು")}</button>}
    </dialog>
  </>;
}

/** First-visit tour of the Sowmya Sankalp page (English and Kannada); "Take a tour" replays it. */
const PILOT_TOUR: Step[] = [
  { en: ["Around your apartment", "Find shops, schools and services near Sowmya Sankalp. A quick tour?"],
    kn: ["ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸುತ್ತಮುತ್ತ", "ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಹತ್ತಿರದ ಅಂಗಡಿಗಳು, ಶಾಲೆಗಳು ಮತ್ತು ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ. ಒಂದು ಚಿಕ್ಕ ಪರಿಚಯ ನೋಡುತ್ತೀರಾ?"] },
  { target: "radius", en: ["How far to look", "Pick 1, 3 or 5 km. Distance is a straight line from the apartment's map pin."],
    kn: ["ಎಷ್ಟು ದೂರ ನೋಡಬೇಕು", "1, 3 ಅಥವಾ 5 ಕಿಮೀ ಆರಿಸಿ. ದೂರವನ್ನು ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ನಕ್ಷೆಯ ಬಿಂದುವಿನಿಂದ ನೇರವಾಗಿ ಅಳೆಯಲಾಗುತ್ತದೆ."] },
  { target: "search", en: ["Search by name", "Type the name of a shop, school or apartment."],
    kn: ["ಹೆಸರಿನಿಂದ ಹುಡುಕಿ", "ಅಂಗಡಿ, ಶಾಲೆ ಅಥವಾ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೆಸರು ಬರೆಯಿರಿ."] },
  { target: "views", en: ["List or map", "Switch between the list and the map, open your apartment page, or copy a link to share this search."],
    kn: ["ಪಟ್ಟಿ ಅಥವಾ ನಕ್ಷೆ", "ಪಟ್ಟಿ ಮತ್ತು ನಕ್ಷೆಯ ನಡುವೆ ಬದಲಿಸಿ, ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಪುಟ ತೆರೆಯಿರಿ, ಅಥವಾ ಈ ಹುಡುಕಾಟದ ಲಿಂಕ್ ನಕಲಿಸಿ ಹಂಚಿಕೊಳ್ಳಿ."] },
  { target: "category", en: ["Pick a category", "Choose what you need, such as salons or pharmacies. The box turns green while a category is on."],
    kn: ["ವಿಭಾಗ ಆರಿಸಿ", "ಸಲೂನ್, ಔಷಧಾಲಯ ಹೀಗೆ ನಿಮಗೆ ಬೇಕಾದುದನ್ನು ಆರಿಸಿ. ವಿಭಾಗ ಆರಿಸಿದಾಗ ಈ ಪೆಟ್ಟಿಗೆ ಹಸಿರಾಗುತ್ತದೆ."] },
  { target: "open", en: ["Open now", "Show only places open right now, among those whose hours we have."],
    kn: ["ಈಗ ತೆರೆದಿವೆ", "ಸಮಯ ಗೊತ್ತಿರುವ ಸ್ಥಳಗಳಲ್ಲಿ, ಈಗ ತೆರೆದಿರುವವನ್ನು ಮಾತ್ರ ತೋರಿಸುತ್ತದೆ."] },
  { target: "groups", en: ["Browse by type", "Shops, offices and services, education, movies and places to visit."],
    kn: ["ಪ್ರಕಾರದಿಂದ ನೋಡಿ", "ಅಂಗಡಿಗಳು, ಕಚೇರಿಗಳು ಮತ್ತು ಸೇವೆಗಳು, ಶಿಕ್ಷಣ, ಸಿನಿಮಾ ಮತ್ತು ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು."] },
  { target: "results", en: ["The results", "How many places match, by distance. Many locations and hours aren't verified yet, so call before you go."],
    kn: ["ಫಲಿತಾಂಶಗಳು", "ಎಷ್ಟು ಸ್ಥಳಗಳು ಸಿಕ್ಕಿವೆ, ದೂರದ ಪ್ರಕಾರ. ಹಲವು ಸ್ಥಳ ಮತ್ತು ಸಮಯ ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ, ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ."] },
];

function PilotMap() {
  const area = useAreas().find(a => a.slug === "kodigehalli-kr-puram");
  const kn = useLang().lang === "kn";
  if (area?.latitude == null || area.longitude == null) return <div className="wrap py-6" role="status">
    {kn ? "ನಕ್ಷೆಯ ಕೇಂದ್ರ ಲಭ್ಯವಿಲ್ಲ." : "Waiting for the pilot centre."} <Link to="/map">{kn ? "ನಗರದ ನಕ್ಷೆ" : "City map"}</Link>
  </div>;
  return <DirectoryMap centre={{lat:area.latitude, lng:area.longitude}} />;
}

function DirectoryMap({centre}: {centre?:Centre}) {
  const { t, pick, lang } = useLang();
  const tr = (en:string, kn:string) => lang === "kn" ? kn : en;
  const { town } = useOoru();
  const title = centre ? tr("Kodigehalli · KR Puram", "ಕೊಡಿಗೇಹಳ್ಳಿ · ಕೆಆರ್ ಪುರಂ") : t("map.title");
  useTitle(title);
  const [params, setParams] = useSearchParams();
  const categories = centre ? lakeCategories(params.get("category")) : undefined;
  const category = categories?.[0] ?? "";
  const open = Boolean(centre && params.get("open") === "1");
  const requestedGroup = params.get("group") as Group | null;
  const group = !categories && requestedGroup && Object.hasOwn(GROUP_COLOR, requestedGroup) ? requestedGroup : "";
  const retailCategory=category || (group==="shops" || group==="services" || group==="education" || group==="landmarks" || group==="movies" ? group : !group && params.get("q")?.trim() ? "all" : "");
  const osmKind=mapShopKind(retailCategory==="all"?"shops":retailCategory);
  const [geo, setGeo] = useState<Geo>({ state: "idle" });
  const requestedRadius = params.get("radius");
  const radius: number = requestedRadius === "1" ? 1 : requestedRadius === "5" ? 5 : 3;
  const nextRadius = radius === 1 ? 3 : 5;
  const list = Boolean(centre && params.get("view") === "list");
  const term = centre ? (params.get("q") ?? "").trim().slice(0,120) : "";
  const confirmedRows = useConfirmedRows();
  const localCount=centre && !open ? localCandidates(retailCategory,term,confirmedRows).filter(s=>s.band<=radius*1000).length : 0;
  const showLocal=localCount>0;
  const [copy, setCopy] = useState<{url:string, ok:boolean}>();
  const filters = (id:string, km = radius, type = "", onlyOpen = open, search = term, listOnly = list) => new URLSearchParams({
    ...(centre ? {pilot:"kodigehalli", radius:String(km)} : {}), ...(id ? {group:id} : {}),
    ...(type ? {category:type} : {}), ...(onlyOpen ? {open:"1"} : {}),
    ...(search ? {q:search} : {}), ...(listOnly ? {view:"list"} : {}),
    ...(centre && params.has("lang") ? {lang} : {}),
  });
  const shareUrl = new URL(townPath("/map") + "?" + filters(group,radius,category), window.location.origin).href;
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setCopy({url:shareUrl,ok:true}); }
    catch { setCopy({url:shareUrl,ok:false}); }
  };
  const near = centre ? {q:term || undefined, near_lat:centre.lat, near_lng:centre.lng, radius_km:radius, verified:"true", category:categories, open_now:open ? "true" : undefined} : geo.state === "ok" ? { near_lat: geo.lat, near_lng: geo.lng } : {};
  const q = useQuery({
    queryKey: ["places", town.slug, { mapped: true, group, ...near }],
    staleTime: centre ? 30000 : 0,
    queryFn: () => api.places({ mapped: "true", group: group || undefined, limit: 100, ...near }),
  });
  const items = q.data?.items ?? [];

  const [tilesFailed, setTilesFailed] = useState(false);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meMarker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (list || !mapEl.current || map.current) return;
    setTilesFailed(false);
    map.current = L.map(mapEl.current, { scrollWheelZoom: false }).setView([town.latitude ?? 15.4, town.longitude ?? 77.52], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).on("tileerror", () => setTilesFailed(true)).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; layer.current = null; };
  }, [list]);

  // Keep the boundary independent of result refreshes and tile errors.
  const lat = centre?.lat, lng = centre?.lng;
  useEffect(() => {
    const m = map.current;
    if (!m || lat == null || lng == null) return;
    const point = {lat, lng};
    const ring = L.circle(point, {radius:radius * 1000, color:"#086343", weight:2, fillOpacity:0.10}).addTo(m);
    const marker = L.circleMarker(point, {radius:7, weight:3, color:"white", fillColor:"#07553b", fillOpacity:1})
      .bindTooltip(lang === "kn" ? "ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಅಪಾರ್ಟ್‌ಮೆಂಟ್" : "Sowmya Sankalp Apartment", {permanent:true, direction:"top", offset:[0,-8]}).addTo(m);
    const fit = () => m.fitBounds(ring.getBounds(), {padding:[10,10]});
    fit();
    m.on("resize", fit);
    return () => {
      m.off("resize", fit);
      marker.remove();
      ring.remove();
    };
  }, [lat, lng, radius, lang, list]);

  useEffect(() => {
    const m = map.current, lg = layer.current;
    if (!m || !lg) return;
    lg.clearLayers();
    const bounds: L.LatLngExpression[] = [];
    items.forEach((p) => {
      if (p.latitude == null || p.longitude == null) return;
      const pos: L.LatLngExpression = [p.latitude, p.longitude];
      bounds.push(pos);
      const marker = L.circleMarker(pos, { radius: 9, color: "#fff", weight: 2, fillColor: GROUP_COLOR[p.category.group], fillOpacity: 1 });
      const a = document.createElement("a");
      a.href = townPath(placePath(p));
      a.textContent = pick(p.name_en, p.name_te);
      const wrap = document.createElement("div");
      wrap.append(a, document.createElement("br"), pick(p.category.name_en, p.category.name_te));
      marker.bindPopup(wrap).bindTooltip(pick(p.name_en, p.name_te));
      lg.addLayer(marker);
    });
    if (centre) return;
    if (geo.state === "ok" && geo.lat != null && geo.lng != null) bounds.push([geo.lat, geo.lng]);
    if (bounds.length > 1) m.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 17 });
    else if (bounds.length === 1) m.setView(bounds[0], 16);
  }, [items, geo, pick, centre, list]);

  const locate = () => {
    if (!navigator.geolocation) { setGeo({ state: "denied" }); return; }
    setGeo({ state: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setGeo({ state: "ok", lat: latitude, lng: longitude });
        if (map.current) {
          meMarker.current?.remove();
          meMarker.current = L.circleMarker([latitude, longitude], { radius: 8, color: "#174AC6", weight: 3, fillColor: "#fff", fillOpacity: 1 })
            .bindTooltip(t("map.nearMe")).addTo(map.current);
        }
      },
      () => setGeo({ state: "denied" }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  return (
    <div className={centre ? "wrap lake-map" : "wrap"}>
      {centre && <GuidedTour steps={PILOT_TOUR} doneKey="mana-ooru-tour-kodigehalli-done" />}
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("map.title")}</nav>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{title}</h1>
        {centre ? <Link to="/map">{tr("City map","ನಗರದ ನಕ್ಷೆ")} →</Link> :
        <button type="button" className="btn" onClick={locate} disabled={geo.state === "locating"}>📍 {t("map.nearMe")}</button>}
      </div>
      {centre && <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-leaf-900 p-4 text-white" data-testid="pilot-radius" data-tour="radius">
        <div>
          <strong>{tr("Sowmya Sankalp Apartment","ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಅಪಾರ್ಟ್‌ಮೆಂಟ್")}</strong>
          <div className="text-sm">{tr("Straight-line distance from the apartment map pin","ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ನಕ್ಷೆಯ ಬಿಂದುವಿನಿಂದ ನೇರ ದೂರ")}</div>
        </div>
        <div className="flex gap-1 rounded-full bg-white p-1">
          {[1,3,5].map(km => <button key={km} type="button" aria-pressed={km === radius}
            className={"min-h-10 cursor-pointer rounded-full border-0 px-4 font-semibold " + (km === radius ? "bg-leaf-900 text-white" : "bg-white text-leaf-900")}
            onClick={() => setParams(filters(group,km,category), {replace:true,preventScrollReset:true})}>{km} {tr("km","ಕಿಮೀ")}</button>)}
        </div>
      </section>}
      {centre && <>
        <form role="search" className="flex gap-2 mb-3" data-tour="search" onSubmit={e=>{
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("name") ?? "").trim();
          remember(value);
          setParams(filters(group,radius,category,open,value),{preventScrollReset:true});
        }}>
          <input key={term} className="input min-w-0 flex-1" type="search" name="name" maxLength={120}
            aria-label={tr("Place name","ಸ್ಥಳದ ಹೆಸರು")} defaultValue={term}
            placeholder={tr("Find an apartment, shop or school","ಅಪಾರ್ಟ್‌ಮೆಂಟ್, ಅಂಗಡಿ ಅಥವಾ ಶಾಲೆ ಹುಡುಕಿ")} />
          <button className="btn">{tr("Search","ಹುಡುಕಿ")}</button>
        </form>
        <div className="flex flex-wrap gap-2 mb-3" data-tour="views">
          {[true,false].map(mode=><button key={String(mode)} aria-pressed={mode===list}
            className={"btn btn-small" + (mode===list ? "" : " btn-quiet")}
            onClick={()=>setParams(filters(group,radius,category,open,term,mode),{preventScrollReset:true})}>
            {mode ? tr("List","ಪಟ್ಟಿ") : tr("Map","ನಕ್ಷೆ")}
          </button>)}
          <Link className="btn btn-small btn-quiet" to="/neighbourhood">{tr("My apartment","ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್")}</Link>
          <button className="btn btn-small btn-quiet" onClick={copyLink}>{tr("Copy link","ಲಿಂಕ್ ನಕಲಿಸಿ")}</button>
          <button type="button" className="btn btn-small btn-quiet" onClick={()=>{const n=new URLSearchParams(params); n.set("tour","1"); setParams(n,{replace:true,preventScrollReset:true});}}>🧭 {tr("Take a tour","ಪರಿಚಯ ನೋಡಿ")}</button>
          {copy?.url === shareUrl && (copy.ok ? <span role="status">{tr("Link copied","ಲಿಂಕ್ ನಕಲಾಗಿದೆ")}</span> :
            <input className="input" aria-label={tr("Search link","ಹುಡುಕಾಟದ ಲಿಂಕ್")} readOnly value={shareUrl} onFocus={e=>e.target.select()}/>)}
        </div>
      </>}
      {centre && <div className="lake-tools">
        <CategoryPicker value={category} tr={tr}
          onChange={id=>setParams(filters("",radius,id),{preventScrollReset:true})} />
        <button type="button" data-tour="open" aria-pressed={open} className={open ? "btn" : "btn btn-quiet"}
          onClick={()=>setParams(filters(group,radius,category,!open),{preventScrollReset:true})}>
          {open && <span aria-hidden="true">✓ </span>}{tr("Open now","ಈಗ ತೆರೆದಿವೆ")}
        </button>
        {(category || open || group || term) && <button className="btn btn-quiet btn-small" onClick={()=>setParams(filters("",radius,"",false,""),{preventScrollReset:true})}>
          {tr("Clear filters","ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ")}</button>}
      </div>}
      <div className="seg" data-tour={centre ? "groups" : undefined} role="group" aria-label={t("shops.filters")} style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <Link key={f.id || "all"} to={{pathname:"/map",search:filters(f.id).toString()}} aria-current={!category && group === f.id}
            onClick={(e) => { e.preventDefault(); setParams(filters(f.id), { replace:true, preventScrollReset:true }); }}>{t(f.key)}</Link>
        ))}
      </div>
      <p className="small muted" data-tour={centre ? "results" : undefined} aria-live="polite" style={{ margin: "0 0 8px" }}>
        {centre ? q.isError ? tr("Listings unavailable","ಪಟ್ಟಿಗಳು ಲಭ್ಯವಿಲ್ಲ") : !q.data ? t("loading") :
          (showLocal && !q.data.total ? tr(localCount+" local references · ",localCount+" ಸ್ಥಳೀಯ ಪಟ್ಟಿಗಳು · ") : "") +
          tr(`Verified places within ${radius} km · ${q.data.total}`, `${radius} ಕಿಮೀ ಒಳಗಿನ ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳು · ${q.data.total}`) +
          (q.data.total > items.length ? tr(" · Nearest 100 shown", " · ಹತ್ತಿರದ 100 ಸ್ಥಳಗಳು") : "") :
          geo.state === "locating" ? t("map.locating") : geo.state === "denied" ? t("map.denied") : geo.state === "ok" ? t("map.privacy") : t("map.notOnMap")}
      </p>
      {centre && !list && tilesFailed && <p role="status">{tr("Some map tiles could not load.", "ನಕ್ಷೆಯ ಕೆಲವು ಭಾಗಗಳು ಲೋಡ್ ಆಗಿಲ್ಲ.")}{" "}
        <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${centre.lat},${centre.lng}`}>{tr("Open Sowmya Sankalp map pin","ಸೌಮ್ಯ ಸಂಕಲ್ಪ ನಕ್ಷೆ ನೋಡಿ")} ↗</a></p>}
      <div className={list ? "" : "map-layout"}>
        {!list && <div ref={mapEl} className="map-box" role="region" aria-label={t("map.title")} />}
        <div>
        {centre && <div className="mb-3 rounded-2xl border border-clay bg-white p-4">
          {q.data?.total === 0 && !showLocal && <p className="mt-0">{tr("No verified pins match this search yet.", "ಈ ಹುಡುಕಾಟಕ್ಕೆ ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳು ಇನ್ನೂ ಇಲ್ಲ.")}</p>}
          {q.data?.total === 0 && (term || (!showLocal && category)) && <p>
            <a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent((term || lakeTypes.find(([id])=>id===category)?.[1]) + " near Sowmya Sankalp, Kodigehalli, KR Puram, Bengaluru")}>
              {tr("Search Google Maps (external)","Google Maps ನಲ್ಲಿ ಹುಡುಕಿ (ಬಾಹ್ಯ)")} ↗
            </a>
          </p>}
          {q.data?.total === 0 && radius < 5 && <button className="btn btn-small btn-quiet mb-2 mr-2"
            onClick={()=>setParams(filters(group,nextRadius,category),{preventScrollReset:true})}>{tr("Expand to "+nextRadius+" km",nextRadius+" ಕಿಮೀ ವರೆಗೆ ಹುಡುಕಿ")}</button>}
          {q.isError && <button className="btn btn-small btn-quiet mr-2" onClick={()=>q.refetch()}>{tr("Try again","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button>}
          {category==="apartments" ? <ApartmentRequest/> :
            <Link className="btn btn-small" to={hasLocalResults(category)?"/add-place?category="+category:"/add-place"}>{tr("Suggest a place","ಸ್ಥಳ ಸೂಚಿಸಿ")}</Link>}
        </div>}
        <ol className="map-list" aria-label={t("map.all")}>
          {items.map((p) => <MapListItem pilot={!!centre} key={p.slug} p={p} />)}
        </ol>
        {centre && !open && (category==="kirana" || group==="shops" || (!category && !group && term.trim())) &&
          <ResidentShops term={term} verified={items}/>}
        {centre && !open && hasLocalResults(retailCategory) && <NearbyRetail hero
          key={"local-"+retailCategory+radius+term} category={retailCategory} radius={radius} term={term} verified={items}/>}
        {centre && !open && osmKind && <MapShops
          key={category+group+radius+term} lat={centre.lat} lng={centre.lng} radius={radius} kind={osmKind} term={term} verified={items}/>}
        </div>
      </div>
      {centre && <>
        <details className="lake-ask">
          <summary>{tr("Ask a question about Kodigehalli","ಕೊಡಿಗೇಹಳ್ಳಿ ಬಗ್ಗೆ ಕೇಳಿ")}</summary>
          <AskDirectory area="kodigehalli-kr-puram" />
        </details>
        <CommunityLinks/>
      </>}
    </div>
  );
}

function MapListItem({ p, pilot }: { p: Place; pilot:boolean }) {
  const saved = useResident().saved.some(x=>x.slug===p.slug);
  const kn = useLang().lang==="kn";
  const { t, pick } = useLang();
  const d = p.distance_km;
  return (
    <li>
      <span className="map-dot" style={{ background: GROUP_COLOR[p.category.group] }} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        <Link to={placePath(p)}><strong>{pick(p.name_en, p.name_te)}</strong></Link>
        {pilot && <button className="btn btn-quiet btn-small ml-2" aria-pressed={saved} onClick={()=>togglePlace(p)}>
          {saved ? (kn?"★ ಉಳಿಸಲಾಗಿದೆ":"★ Saved") : (kn?"☆ ಉಳಿಸಿ":"☆ Save")}</button>}
        <div className="small muted">{pick(p.category.name_en, p.category.name_te)}{p.landmark && ` · ${p.landmark}`}</div>
        <OpenBadge status={p.open_status} compact />
      </div>
      {d != null && <span className="map-dist">{d < 1 ? t("map.m", { d: Math.round(d * 1000) }) : t("map.km", { d: d.toFixed(1) })}</span>}
    </li>
  );
}
