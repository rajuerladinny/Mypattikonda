import { usePhotos } from "../components/lowData";
import { NearbyRetail, labels as typeLabels, localCandidates } from "../components/NearbyRetail";
import { drawPins, mergeRows, toPins, type ResultPin } from "../components/resultPins";
import type { ResultRow } from "../components/resultRows";
import { SavedStarts, TripPanel } from "../components/TripPanel";
import { MAP_AREA, MAX_STOPS, toggleStop, useTrip } from "../components/tripPlan";
import { ShopIcon } from "../components/ShopIcon";
import "../components/result-pins.css";
import { fromOrigin, useConfirmedRows, usePositions, withPositions } from "../components/myApartment";
import { rankShops } from "../components/nearbyEngine";
import { openNow } from "../components/placeDetails";
import { CategoryPills, PILL_CATEGORIES, PopularNear, StartLine, useStart } from "../components/PilotStart";
import { ListingShare } from "../components/ListingShare";
import { farPlacesLoaded, useFarPlaces } from "../components/areaData";
import { ANCHOR, HERE_ID, forServer, hasPosition, inCity, isAway, metresBetween, roughly, saveArea, type Origin } from "../components/myApartment";
import { useCitySummary, useLocalities } from "../components/cityNearby";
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
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api, request, type Group, type PlaceCard as Place } from "../api";
import { OpenBadge } from "../components/OpenBadge";
import { GuidedTour, type Step } from "../components/WelcomeTour";
import { useLang, type Key } from "../i18n";
import { placePath, useTitle } from "../util";
import { useAreas } from "../components/AreaBar";
import { townPath, useOoru } from "../ooru";
import { shareLink } from "../components/shareLink";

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
function CategoryPicker({ value, onChange, tr, label, plain, extra }: { value: string; onChange: (id: string) => void; tr: (en: string, kn: string) => string;
  label?: string; plain?: boolean; extra?: (close: () => void) => ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const cur = plain ? undefined : lakeTypes.find(([id]) => id === value);
  const pick = (id: string) => { sheet.current?.close(); if (id !== value) onChange(id); };
  return <>
    <button type="button" data-testid="category-picker" data-value={value} aria-haspopup="dialog" className={"lake-cat" + (cur || label ? " is-set" : "")}
      onClick={() => sheet.current?.showModal()}>
      <Glyph d={cur ? cur[3] : "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"} />
      <span>{cur ? tr(cur[1], cur[2]) : label ?? tr("All categories", "ಎಲ್ಲಾ ವಿಭಾಗಗಳು")}</span>
      <Glyph d="m6 9 6 6 6-6" />
    </button>
    <dialog ref={sheet} className="cat-sheet" aria-labelledby="cat-sheet-title"
      onClick={e => { if (e.target === sheet.current) sheet.current.close(); }}>
      <div className="cat-sheet-head">
        <h2 id="cat-sheet-title">{tr("What are you looking for?", "ನಿಮಗೆ ಏನು ಬೇಕು?")}</h2>
        <button type="button" className="cat-close" aria-label={tr("Close", "ಮುಚ್ಚಿ")} onClick={() => sheet.current?.close()}>✕</button>
      </div>
      {extra?.(() => sheet.current?.close())}
      <div className="cat-grid">
        {lakeTypes.map(([id, en, kn, d]) => <button key={id} type="button" data-cat={id} aria-pressed={id === value} onClick={() => pick(id)}>
          <Glyph d={d} /><span>{tr(en, kn)}</span></button>)}
      </div>
      {cur && <button type="button" className="btn btn-quiet cat-all" onClick={() => pick("")}>{tr("Show all categories", "ಎಲ್ಲಾ ವಿಭಾಗಗಳು")}</button>}
    </dialog>
  </>;
}

/** On-demand tour of the Sowmya Sankalp page (English and Kannada); "Take a tour" replays it. */
const PILOT_TOUR: Step[] = [
  { en: ["Around your apartment", "Find shops, schools and services near your starting point. A quick tour?"],
    kn: ["ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸುತ್ತಮುತ್ತ", "ನಿಮ್ಮ ಹತ್ತಿರದ ಅಂಗಡಿಗಳು, ಶಾಲೆಗಳು ಮತ್ತು ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ. ಒಂದು ಚಿಕ್ಕ ಪರಿಚಯ ನೋಡುತ್ತೀರಾ?"] },
  { target: "radius", en: ["Where distances start", "Tap Change to measure from your apartment or where you stand. Then pick 1, 3 or 5 km."],
    kn: ["ದೂರ ಎಲ್ಲಿಂದ", "ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಅಥವಾ ನೀವು ಇರುವಲ್ಲಿಂದ ಅಳೆಯಲು ಬದಲಿಸಿ ಒತ್ತಿ. ನಂತರ 1, 3 ಅಥವಾ 5 ಕಿಮೀ ಆರಿಸಿ."] },
  { target: "search", en: ["Search by name", "Type the name of a shop, school or apartment."],
    kn: ["ಹೆಸರಿನಿಂದ ಹುಡುಕಿ", "ಅಂಗಡಿ, ಶಾಲೆ ಅಥವಾ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೆಸರು ಬರೆಯಿರಿ."] },
  { target: "category", en: ["Pick a category", "Swipe the row and tap what you need. \"All categories\" has the full list."],
    kn: ["ವಿಭಾಗ ಆರಿಸಿ", "ಸಾಲನ್ನು ಸರಿಸಿ ಬೇಕಾದುದನ್ನು ಒತ್ತಿ. \"ಎಲ್ಲಾ ವಿಭಾಗಗಳು\" ಪೂರ್ಣ ಪಟ್ಟಿ ತೋರಿಸುತ್ತದೆ."] },
  { target: "views", en: ["List or map", "Switch between the list and the map. ⋯ has the share link and this tour."],
    kn: ["ಪಟ್ಟಿ ಅಥವಾ ನಕ್ಷೆ", "ಪಟ್ಟಿ ಮತ್ತು ನಕ್ಷೆಯ ನಡುವೆ ಬದಲಿಸಿ. ⋯ ನಲ್ಲಿ ಹಂಚುವ ಲಿಂಕ್ ಮತ್ತು ಈ ಪರಿಚಯ ಇದೆ."] },
];

function PilotMap() {
  const area = useAreas().find(a => a.slug === "kodigehalli-kr-puram");
  const kn = useLang().lang === "kn";
  if (area?.latitude == null || area.longitude == null) return <div className="wrap py-6" role="status">
    {kn ? "ನಕ್ಷೆಯ ಕೇಂದ್ರ ಲಭ್ಯವಿಲ್ಲ." : "Waiting for the pilot centre."} <Link to="/map">{kn ? "ನಗರದ ನಕ್ಷೆ" : "City map"}</Link>
  </div>;
  return <DirectoryMap centre={{lat:area.latitude, lng:area.longitude}} />;
}

/** Locality centres are approximate. Use the existing city summary as a fallback,
 * never a category-specific card, so filtering does not rename the neighbourhood. */
function useMapHeading(start: Origin | undefined, radius: number, kn: boolean) {
  const gps = start?.id === HERE_ID && hasPosition(start) ? start : null;
  const areas = useLocalities(!!gps).data;
  const nearby = useCitySummary(gps && isAway(gps) ? gps : null, radius).data;
  if (!start || start.id === ANCHOR.id) return kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ · ಕೆಆರ್ ಪುರಂ" : "Kodigehalli · KR Puram";
  if (start.id !== HERE_ID) return kn ? start.name_local || start.name_kn || start.name : start.name;

  let name = "";
  if (gps) {
    // A distant locality centre can be in a different neighbourhood.
    let best = 1500;
    for (const area of areas ?? []) {
      const distance = metresBetween(gps, area);
      if (distance < best && area.name.trim()) {
        best = distance;
        name = kn ? area.name_local || area.name_kn || area.name : area.name;
      }
    }
    if (!name && nearby) {
      const closest = Object.values(nearby.nearest).filter(row => row.area?.trim() && row.dist <= 500)
        .sort((a,b) => a.dist - b.dist)[0];
      name = closest?.area?.trim() || "";
    }
  }
  return name ? (kn ? name + " ಹತ್ತಿರ" : "Near " + name) : (kn ? "ನಿಮ್ಮ ಸ್ಥಳದ ಹತ್ತಿರ" : "Near your location");
}

function DirectoryMap({centre}: {centre?:Centre}) {
  const { t, pick, lang } = useLang();
  const tr = (en:string, kn:string) => lang === "kn" ? kn : en;
  const { town } = useOoru();
  const [params, setParams] = useSearchParams();
  const categories = centre ? lakeCategories(params.get("category")) : undefined;
  const category = categories?.[0] ?? "";
  const open = Boolean(centre && params.get("open") === "1");
  const requestedGroup = params.get("group") as Group | null;
  const group = !categories && requestedGroup && Object.hasOwn(GROUP_COLOR, requestedGroup) ? requestedGroup : "";
  const retailCategory=category || (group==="shops" || group==="services" || group==="education" || group==="landmarks" || group==="movies" ? group : !group && (open || params.get("q")?.trim()) ? "all" : "");
  const osmKind=mapShopKind(retailCategory==="all"?"shops":retailCategory);
  const [geo, setGeo] = useState<Geo>({ state: "idle" });
  const requestedRadius = params.get("radius");
  const radius: number = requestedRadius === "1" ? 1 : requestedRadius === "5" ? 5 : 3;
  const nextRadius = radius === 1 ? 3 : 5;
  const list = Boolean(centre && params.get("view") === "list");
  const term = centre ? (params.get("q") ?? "").trim().slice(0,120) : "";
  const confirmedRows = useConfirmedRows();
  const [start, , origins] = useStart();
  const stops = useTrip();
  const heading = useMapHeading(centre ? start : undefined, radius, lang === "kn");
  const title = centre ? heading : t("map.title");
  useTitle(title);
  const defaultStart = start.id === ANCHOR.id;
  const scope = defaultStart
    ? tr("Pilot area · Local coverage up to 5 km around Sowmya Sankalp", "ಪ್ರಾಯೋಗಿಕ ಸೇವೆ · ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಸುತ್ತ 5 ಕಿಮೀ ವರೆಗೆ")
    : !hasPosition(start)
      ? tr("Using Sowmya Sankalp until this location is mapped", "ಈ ಸ್ಥಳ ನಕ್ಷೆಗೆ ಸೇರುವವರೆಗೆ ಸೌಮ್ಯ ಸಂಕಲ್ಪದಿಂದ ಅಳತೆ")
      : start.id === HERE_ID
        ? tr(`Within ${radius} km of your location`, `ನಿಮ್ಮ ಸ್ಥಳದಿಂದ ${radius} ಕಿಮೀ ಒಳಗೆ`)
        : tr(`Within ${radius} km of the selected starting point`, `ಆಯ್ಕೆ ಮಾಡಿದ ಸ್ಥಳದಿಂದ ${radius} ಕಿಮೀ ಒಳಗೆ`);
  const needFar = Boolean(centre) && (radius > 3 || !!term || (start.id !== ANCHOR.id && hasPosition(start)));
  const far = useFarPlaces(needFar);
  // The count under the map is final once the list has handed over its rows with the farther places in them. That happens
  // in the list's own effect, just before this one, so both reach the next drawing together.
  const [farIn, setFarIn] = useState(farPlacesLoaded);
  useEffect(() => { if (farPlacesLoaded()) setFarIn(true); }, [far]);
  const moreComing = needFar && !farIn;
  const positions = usePositions();
  // Refresh the filter and badges when a shop opens or closes while the list stays on screen.
  const [, setMinute] = useState(0);
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setMinute(m => m + 1), 60000);
    return () => window.clearInterval(timer);
  }, [open]);
  const onlyOpen = open ? (row: {id: string}) => openNow(row.id, false)?.open === true : undefined;
  const chosen=Boolean(category || group || term || open); // before anything is chosen the page shows "Popular near you"
  const [copy, setCopy] = useState<{url:string, ok:boolean}>();
  const filters = (id:string, km = radius, type = "", onlyOpen = open, search = term, listOnly = list) => new URLSearchParams({
    ...(centre ? {pilot:"kodigehalli", radius:String(km)} : {}), ...(id ? {group:id} : {}),
    ...(type ? {category:type} : {}), ...(onlyOpen ? {open:"1"} : {}),
    ...(search ? {q:search} : {}), ...(listOnly ? {view:"list"} : {}),
    ...(centre && params.has("lang") ? {lang} : {}),
  });
  const shareUrl = shareLink("/map?" + filters(group,radius,category), lang);
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setCopy({url:shareUrl,ok:true}); }
    catch { setCopy({url:shareUrl,ok:false}); }
  };
  // Everything on this page is measured from here: the verified places, both lists and the circle on the map.
  const moved = Boolean(centre) && !defaultStart && hasPosition(start);
  const fromLat = moved ? start.lat : centre?.lat, fromLng = moved ? start.lon : centre?.lng;
  const fromName = !moved ? tr("Sowmya Sankalp Apartment", "ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಅಪಾರ್ಟ್‌ಮೆಂಟ್") : start.id === HERE_ID ? tr("Your location", "ನಿಮ್ಮ ಸ್ಥಳ")
    : (lang === "kn" && (start.name_local || start.name_kn)) || start.name;
  const [listRows, setListRows] = useState<readonly ResultRow[]>([]);
  const [osmRows, setOsmRows] = useState<readonly ResultRow[]>([]);
  const [focus, setFocus] = useState<{id:string}>();
  // The phone's own position leaves the phone only rounded to about 100 m.
  const asked = moved ? forServer(start) : {lat:fromLat, lon:fromLng}, me = geo.state === "ok" ? roughly({lat:geo.lat!, lon:geo.lng!}) : null;
  const near = centre ? {q:term || undefined, near_lat:asked.lat, near_lng:asked.lon, radius_km:radius, verified:"true", category:categories, open_now:open ? "true" : undefined} : me ? { near_lat: me.lat, near_lng: me.lon } : {};
  const q = useQuery({
    queryKey: ["places", town.slug, { mapped: true, group, ...near }],
    staleTime: centre ? 30000 : 0,
    queryFn: () => api.places({ mapped: "true", group: group || undefined, limit: 100, ...near }),
  });
  const items = q.data?.items ?? [];
  // Count using the same home, corrected pins, opening status and duplicate rules as the cards.
  const localRows = centre && chosen ? localCandidates(retailCategory, term, confirmedRows) : [];
  const candidates = onlyOpen ? localRows.filter(onlyOpen) : localRows;
  const localCount = rankShops(null, fromOrigin(withPositions(candidates, positions), start), items, term, radius).length;
  const showLocal = localCount > 0;
  // Only a submitted search counts. Opening a shared URL or changing filters does not.
  const submission = useRef<string | undefined>(undefined);
  const setSubmitted = (key?: string) => { submission.current = key; };
  const navigation = useLocation().key;
  useEffect(() => {
    const submitted = submission.current;
    if (!submitted) return;
    if (submitted !== params.toString() || !term || q.isError) {
      submission.current = undefined;
      return;
    }
    if (!far || !q.data || q.isFetching) return;
    submission.current = undefined;
    void request("/guide-search", {body: {category: category || "other", radius,
      found: showLocal || q.data.total > 0}}).catch(() => {});
  }, [navigation, params, term, far, q.data, q.isFetching, q.isError, category, radius, showLocal]);

  const [tilesFailed, setTilesFailed] = useState(false);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meMarker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (list || !mapEl.current || map.current) return;
    setTilesFailed(false);
    map.current = L.map(mapEl.current, { scrollWheelZoom: false }).setView([town.latitude ?? 15.39542, town.longitude ?? 77.5014], 15);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; layer.current = null; };
  }, [list]);

  // Low data mode: the pins and the circle without the map's pictures, until the visitor asks for them.
  const pictures = usePhotos(!list);
  useEffect(() => {
    if (!pictures || !map.current) return;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).on("tileerror", () => setTilesFailed(true)).addTo(map.current);
  }, [list, pictures]);

  // Keep the boundary independent of result refreshes and tile errors.
  const lat = fromLat, lng = fromLng;
  useEffect(() => {
    const m = map.current;
    if (!m || lat == null || lng == null) return;
    const point = {lat, lng};
    const ring = L.circle(point, {radius:radius * 1000, color:"#086343", weight:2, fillOpacity:0.10}).addTo(m);
    const marker = L.circleMarker(point, {radius:7, weight:3, color:"white", fillColor:"#07553b", fillOpacity:1})
      .bindTooltip(fromName, {permanent:true, direction:"top", offset:[0,-8]}).addTo(m);
    const fit = () => m.fitBounds(ring.getBounds(), {padding:[10,10]});
    fit();
    m.on("resize", fit);
    return () => {
      m.off("resize", fit);
      marker.remove();
      ring.remove();
    };
  }, [lat, lng, radius, fromName, list]);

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

  // The trip, numbered and joined by dashed straight lines (never drawn as if it were a road).
  const stopIds = useRef<string[]>([]);
  stopIds.current = stops.map(s => s.id);
  useEffect(() => {
    const m = map.current;
    if (!m || !centre || !stops.length || lat == null || lng == null) return;
    const group = L.layerGroup().addTo(m);
    L.polyline([[lat, lng], ...stops.map(s => [s.lat, s.lon] as [number, number])], {color:"#a04a0c", weight:3, dashArray:"4 8", interactive:false}).addTo(group);
    stops.forEach((s, i) => L.marker([s.lat, s.lon], {icon:L.divIcon({className:"map-stop", html:String(i + 1), iconSize:[26,26], iconAnchor:[26,30]}),
      interactive:false, keyboard:false, zIndexOffset:1000}).addTo(group));
    return () => { group.remove(); };
  }, [stops, lat, lng, list, !!centre]);

  // "Search this area": offered once the middle of the map is well away from the starting point.
  const [viewed, setViewed] = useState<{lat:number; lon:number; km:number}>();
  useEffect(() => {
    const m = map.current;
    setViewed(undefined);
    if (!m || !centre || lat == null || lng == null) return;
    const look = () => {
      const c = m.getCenter(), b = m.getBounds(), at = {lat:c.lat, lon:c.lng};
      const half = Math.min(metresBetween({lat:b.getNorth(), lon:c.lng}, {lat:b.getSouth(), lon:c.lng}), metresBetween({lat:c.lat, lon:b.getWest()}, {lat:c.lat, lon:b.getEast()})) / 2000;
      setViewed(metresBetween({lat, lon:lng}, at) > radius * 350 && inCity(at) ? {...at, km: half <= 1.5 ? 1 : half <= 4 ? 3 : 5} : undefined);
    };
    m.on("dragend zoomend", look);
    return () => { m.off("dragend zoomend", look); };
  }, [lat, lng, radius, list, !!centre]);
  const searchHere = () => {
    if (!viewed) return;
    map.current?.closePopup();
    saveArea({name:MAP_AREA, name_kn:"ನಕ್ಷೆಯ ಪ್ರದೇಶ", lat:+viewed.lat.toFixed(5), lon:+viewed.lon.toFixed(5)});
    setParams(filters(group, viewed.km, category), {replace:true, preventScrollReset:true});
  };

  // The places in the lists below, as pins: the same rows after the same filters.
  const allRows = centre ? mergeRows(listRows, osmRows) : [];
  const pins = toPins(allRows);
  const pinKey = pins.map(p => p.id + p.lat + p.lon).join("|");
  const kinds = [...new Set(pins.map(p => p.kind))];
  const icons = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !pins.length || lat == null || lng == null) return;
    const kn = lang === "kn", inList = new Set(listRows.map(r => r.id));
    const show = (id: string) => { m.closePopup(); setFocus({id}); };
    const popup = (p: ResultPin) => {
      const el = document.createElement("div"), away = metresBetween({lat, lon:lng}, p);
      const add = (tag: string, text: string, to: HTMLElement = el) => { const x = document.createElement(tag); x.textContent = text; to.append(x); return x; };
      const far = away < 1000 ? Math.round(away / 10) * 10 + " m" : (away / 1000).toFixed(1) + " km";
      el.className = "map-pop";
      add("strong", p.name);
      add("small", typeLabels[p.kind]?.[kn ? 1 : 0] ?? p.kind);
      add("small", kn ? `${fromName} ಇಂದ ನೇರ ದೂರ ≈ ${far}. ರಸ್ತೆಯಲ್ಲಿ ಹೆಚ್ಚು.` : `≈ ${far} in a straight line from ${fromName}. Longer by road.`);
      if (p.rough) add("small", kn ? "ಸ್ಥಾನ ಅಂದಾಜು" : "Position is approximate");
      const row = add("div", ""); row.className = "map-pop-do";
      if (inList.has(p.id)) add("button", kn ? "ಪಟ್ಟಿಯಲ್ಲಿ ನೋಡಿ" : "Show in list", row).addEventListener("click", () => show(p.id));
      const trip = add("button", "", row) as HTMLButtonElement;
      const label = (on: boolean) => { trip.textContent = on ? (kn ? "✓ ಪ್ರಯಾಣದಲ್ಲಿದೆ" : "✓ In trip") : (kn ? "＋ ಪ್ರಯಾಣ" : "＋ Trip"); trip.setAttribute("aria-pressed", String(on)); };
      let on = stopIds.current.includes(p.id);
      label(on);
      trip.addEventListener("click", () => {
        if (toggleStop({id:p.id, name:p.name, kind:p.kind, area:p.area, lat:p.lat, lon:p.lon, rough:p.rough})) label(on = !on);
        else trip.textContent = kn ? `ಗರಿಷ್ಠ ${MAX_STOPS} ಸ್ಥಳಗಳು` : `${MAX_STOPS} stops at most`;
      });
      if (!p.rough) {
        const a = add("a", (kn ? "ರಸ್ತೆ ಮಾರ್ಗ" : "Road route") + " ↗", row) as HTMLAnchorElement;
        a.href = "https://www.google.com/maps/dir/?" + new URLSearchParams({api:"1", destination:p.lat.toFixed(6) + "," + p.lon.toFixed(6)});
        a.target = "_blank"; a.rel = "noreferrer";
      }
      return el;
    };
    return drawPins(m, pins, {
      popup, icon: kind => icons.current?.querySelector(`[data-kind="${CSS.escape(kind)}"]`)?.innerHTML ?? "",
      groupLabel: n => kn ? `${n} ಸ್ಥಳಗಳು, ಹತ್ತಿರದಿಂದ ನೋಡಿ` : `${n} places, zoom in`,
      groupPopup: group => {
        const el = document.createElement("div"), ul = document.createElement("ul");
        el.className = "map-pop";
        for (const p of group) { const li = document.createElement("li"); li.textContent = p.name; ul.append(li); }
        el.append(ul);
        return el;
      },
    });
  }, [pinKey, lat, lng, fromName, lang, list]); // eslint-disable-line react-hooks/exhaustive-deps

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
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  };

  return (
    <div className={centre ? "wrap lake-map" : "wrap"}>
      {centre && params.get("tour")==="1" && <GuidedTour steps={PILOT_TOUR} doneKey="mana-ooru-tour-kodigehalli-done" />}
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("map.title")}</nav>
      {centre ? <PilotHead {...{title, scope, tr, kn:lang==="kn", radius, list, term, category, open, group, filters, setParams, copyLink, copy, shareUrl, params, setSubmitted}}/> : <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{title}</h1>
        <button type="button" className="btn" onClick={locate} disabled={geo.state === "locating"}>📍 {t("map.nearMe")}</button>
      </div>
      <div className="seg" role="group" aria-label={t("shops.filters")} style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <Link key={f.id || "all"} to={{pathname:"/map",search:filters(f.id).toString()}} aria-current={group === f.id}
            onClick={(e) => { e.preventDefault(); setParams(filters(f.id), { replace:true, preventScrollReset:true }); }}>{t(f.key)}</Link>
        ))}
      </div></>}
      {!centre && <p className="small muted" aria-live="polite">
        {geo.state === "locating" ? t("map.locating") : geo.state === "denied" ? t("map.denied") : geo.state === "ok" ? t("map.privacy") : t("map.notOnMap")}
      </p>}
      {centre && chosen && <div className="pilot-counts" data-tour="results" aria-live="polite">
        {showLocal && <span>{tr(localCount===1 ? "1 place on our list" : localCount+" places on our list",localCount+" ಪಟ್ಟಿಯಲ್ಲಿನ ಸ್ಥಳಗಳು")}</span>}
        <span className={q.data?.total ? "has-verified" : ""}>{q.isError ? tr("Verified listings unavailable","ಪರಿಶೀಲಿಸಿದ ಪಟ್ಟಿ ಲಭ್ಯವಿಲ್ಲ") : !q.data ? t("loading") :
          tr(`Verified places within ${radius} km · ${q.data.total}`, `${radius} ಕಿಮೀ ಒಳಗಿನ ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳು · ${q.data.total}`) +
          (q.data.total > items.length ? tr(" · Nearest 100 shown", " · ಹತ್ತಿರದ 100 ಸ್ಥಳಗಳು") : "")}</span>
        {showLocal && <small>{tr("Local listings may be unverified. Only places marked Verified have been checked by our editors.", "ಸ್ಥಳೀಯ ಪಟ್ಟಿಯ ಎಲ್ಲ ವಿವರಗಳನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ. ಪರಿಶೀಲಿಸಲಾಗಿದೆ ಎಂಬ ಗುರುತಿರುವ ಸ್ಥಳಗಳನ್ನು ಮಾತ್ರ ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ.")}</small>}
      </div>}
      {centre && !chosen && <PopularNear kn={lang==="kn"} radius={radius} onPick={c=>setParams(filters("",radius,c,false,"",true),{preventScrollReset:true})}/>}
      {centre && !list && tilesFailed && <p role="status">{tr("Some map tiles could not load.", "ನಕ್ಷೆಯ ಕೆಲವು ಭಾಗಗಳು ಲೋಡ್ ಆಗಿಲ್ಲ.")}{" "}
        <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${centre.lat},${centre.lng}`}>{tr("Open Sowmya Sankalp map pin","ಸೌಮ್ಯ ಸಂಕಲ್ಪ ನಕ್ಷೆ ನೋಡಿ")} ↗</a></p>}
      <div className={list ? "" : "map-layout"}>
        {!list && <div>
          <div className="map-frame">
            <div ref={mapEl} className="map-box" role="region" aria-label={t("map.title")} />
            {viewed && <button type="button" className="map-search-here" onClick={searchHere}>{tr("Search this area", "ಈ ಪ್ರದೇಶದಲ್ಲಿ ಹುಡುಕಿ")}</button>}
          </div>
          {centre && chosen && allRows.length > 0 && <p className="map-agree" data-testid={moreComing ? "map-loading" : "map-agree"} aria-live="polite">
            {moreComing ? tr("Loading places farther away…", "ದೂರದ ಸ್ಥಳಗಳು ಲೋಡ್ ಆಗುತ್ತಿವೆ…") : ((all, on) => !on
              ? tr("None of these places is on the map yet, so they are only in the list. A wider distance may show some.",
                "ಈ ಸ್ಥಳಗಳು ನಕ್ಷೆಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ; ಅವು ಪಟ್ಟಿಯಲ್ಲಿ ಮಾತ್ರ. ದೂರ ಹೆಚ್ಚಿಸಿದರೆ ಕೆಲವು ಕಾಣಿಸಬಹುದು.")
              : all === on
              ? tr(`All ${all} listed places are on the map.`, `ಪಟ್ಟಿಯ ಎಲ್ಲ ${all} ಸ್ಥಳಗಳು ನಕ್ಷೆಯಲ್ಲಿವೆ.`)
              : tr(`${on} of ${all} listed places are on the map. The other ${all - on} aren't placed on the map yet, so they are only in the list.`,
                `ಪಟ್ಟಿಯ ${all} ರಲ್ಲಿ ${on} ಸ್ಥಳಗಳು ನಕ್ಷೆಯಲ್ಲಿವೆ. ಉಳಿದ ${all - on} ಸ್ಥಳಗಳು ನಕ್ಷೆಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ; ಅವು ಪಟ್ಟಿಯಲ್ಲಿ ಮಾತ್ರ.`))(allRows.length, pins.length)}
          </p>}
          <div hidden ref={icons}>{kinds.map(kind => <span key={kind} data-kind={kind}><ShopIcon kind={kind}/></span>)}</div>
        </div>}
        <div>
        {centre && <TripPanel home={start} homeName={fromName} origins={origins} kn={lang==="kn"}/>}
        {centre && chosen && <div className="mb-3 rounded-2xl border border-clay bg-white p-4">
          {open && <p className="mt-0">{tr("Only places with known hours are shown. Turn off Open now to see more.", "ಸಮಯ ತಿಳಿದಿರುವ ಸ್ಥಳಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸಲಾಗಿದೆ. ಇನ್ನಷ್ಟು ನೋಡಲು ಈಗ ತೆರೆದಿವೆ ಆಯ್ಕೆಯನ್ನು ತೆಗೆದುಹಾಕಿ.")}</p>}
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
          {items.map((p) => <MapListItem pilot={!!centre} key={p.slug} p={p} from={geo.state === "ok" ? {lat:geo.lat!, lon:geo.lng!} : undefined} />)}
        </ol>
        {centre && !open && (category==="kirana" || group==="shops" || (!category && !group && term.trim())) &&
          <ResidentShops term={term} verified={items}/>}
        {centre && (hasLocalResults(retailCategory) || showLocal) && <NearbyRetail hero picker={false} only={onlyOpen}
          key={"local-"+retailCategory+radius+term+"-"+open} category={retailCategory} radius={radius} term={term} verified={items}
          onRows={setListRows} focus={focus}/>}
        {/* Away from Kodigehalli the whole-city list already has the OpenStreetMap shops. */}
        {centre && !open && osmKind && !isAway(start) && <MapShops onRows={setOsmRows}
          key={category+group+radius+term} lat={fromLat!} lng={fromLng!} radius={radius} kind={osmKind} term={term} verified={items}/>}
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

type HeadProps = {
  title: string; scope: string;
  tr: (en: string, kn: string) => string; kn: boolean; radius: number; list: boolean; term: string; category: string; open: boolean;
  group: Group | ""; params: URLSearchParams; shareUrl: string; copy?: { url: string; ok: boolean }; copyLink: () => void;
  filters: (id: string, km?: number, type?: string, onlyOpen?: boolean, search?: string, listOnly?: boolean) => URLSearchParams;
  setSubmitted: (key: string | undefined) => void;
  setParams: ReturnType<typeof useSearchParams>[1];
};

/** The top of the Kodigehalli guide: where distances start, how far, search, and what to look for, in one block. */
function PilotHead({ title, scope, tr, kn, radius, list, term, category, open, group, params, shareUrl, copy, copyLink, filters, setParams, setSubmitted }: HeadProps) {
  const { t } = useLang();
  const [home, choose] = useStart();
  const go = (p: URLSearchParams, replace = false) => setParams(p, { replace, preventScrollReset: true });
  const more = useRef<HTMLDetailsElement>(null);
  const groupName = FILTERS.find(f => f.id && f.id === group);
  return <>
    <div data-testid="map-heading" aria-live="polite" aria-atomic="true">
      <h1 className="start-title">{title}</h1>
      <p className="pilot-scope">{scope}</p>
    </div>
    <section className="start-head" data-testid="pilot-radius" data-tour="radius">
      <div className="start-top">
        <StartLine kn={kn} radius={radius} />
          <details className="start-more" ref={more}>
            <summary aria-label={tr("More options", "ಇನ್ನಷ್ಟು ಆಯ್ಕೆಗಳು")}><span aria-hidden="true">⋯</span></summary>
            <div className="start-menu" onClick={e => { if ((e.target as HTMLElement).closest("a,button")) more.current?.removeAttribute("open"); }}>
              <button type="button" onClick={copyLink}>{tr("Copy link","ಲಿಂಕ್ ನಕಲಿಸಿ")}</button>
              <button type="button" onClick={() => { const n = new URLSearchParams(params); n.set("tour","1"); go(n, true); }}>🧭 {tr("Take a tour","ಪರಿಚಯ ನೋಡಿ")}</button>
              <Link to="/neighbourhood">{tr("My apartment page","ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಪುಟ")}</Link>
              <Link to="/map">{tr("City map","ನಗರದ ನಕ್ಷೆ")}</Link>
            </div>
          </details>
      </div>
      <SavedStarts home={home} choose={choose} kn={kn}/>
      <div className="start-row">
        <div className="start-km" role="group" aria-label={tr("How far", "ಎಷ್ಟು ದೂರ")}>
          {[1,3,5].map(km => <button key={km} type="button" aria-pressed={km === radius}
            onClick={() => go(filters(group,km,category), true)}>{km} {tr("km","ಕಿಮೀ")}</button>)}
        </div>
        <div className="start-view" role="group" aria-label={tr("View", "ನೋಟ")} data-tour="views">
          {[true,false].map(mode => <button key={String(mode)} type="button" aria-pressed={mode===list}
            onClick={() => go(filters(group,radius,category,open,term,mode))}>{mode ? tr("List","ಪಟ್ಟಿ") : tr("Map","ನಕ್ಷೆ")}</button>)}
        </div>
      </div>
      <form role="search" className="start-search" data-tour="search" onSubmit={e=>{
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("name") ?? "").trim();
        remember(value);
        const next = filters(group,radius,category,open,value);
        setSubmitted(value ? next.toString() : undefined);
        go(next);
      }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input key={term} type="search" name="name" maxLength={120} aria-label={tr("Place name","ಸ್ಥಳದ ಹೆಸರು")} defaultValue={term}
          placeholder={tr("Shop, school or apartment…","ಅಂಗಡಿ, ಶಾಲೆ, ಅಪಾರ್ಟ್‌ಮೆಂಟ್…")} />
        <button className="start-go">{tr("Search","ಹುಡುಕಿ")}</button>
      </form>
      <CategoryPills kn={kn} radius={radius} value={category} onPick={id => go(filters("",radius,id))}
        all={<CategoryPicker value={category} tr={tr} plain={PILL_CATEGORIES.includes(category as never)} label={groupName ? t(groupName.key) : undefined}
          onChange={id => go(filters("",radius,id))}
          extra={close => <div className="seg cat-types" role="group" aria-label={tr("Browse by type","ಪ್ರಕಾರದಿಂದ ನೋಡಿ")}>
            {FILTERS.map(f => <Link key={f.id || "all"} to={{pathname:"/map",search:filters(f.id).toString()}} aria-current={!category && group === f.id}
              onClick={e => { e.preventDefault(); close(); go(filters(f.id), true); }}>{t(f.key)}</Link>)}
          </div>} />} />
      {(category || group || term || open) && <div className="start-filters">
        <button type="button" data-tour="open" aria-pressed={open} className={open ? "btn btn-small" : "btn btn-small btn-quiet"}
          onClick={() => go(filters(group,radius,category,!open))}>
          {open && <span aria-hidden="true">✓ </span>}{tr("Open now","ಈಗ ತೆರೆದಿವೆ")}
        </button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => go(filters("",radius,"",false,""))}>
          {tr("Clear filters","ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ")}</button>
      </div>}
      {copy?.url === shareUrl && (copy.ok ? <p className="start-copied" role="status">{tr("Link copied","ಲಿಂಕ್ ನಕಲಾಗಿದೆ")}</p> :
        <input className="input" aria-label={tr("Search link","ಹುಡುಕಾಟದ ಲಿಂಕ್")} readOnly value={shareUrl} onFocus={e=>e.target.select()}/>)}
    </section>
  </>;
}

function MapListItem({ p, pilot, from }: { p: Place; pilot:boolean; from?:{lat:number; lon:number} }) {
  const saved = useResident().saved.some(x=>x.slug===p.slug);
  const kn = useLang().lang==="kn";
  const { t, pick } = useLang();
  // Measured here from the phone's exact position: the server only knows it to about 100 m.
  const d = from && p.latitude != null && p.longitude != null ? metresBetween(from, {lat:p.latitude, lon:p.longitude}) / 1000 : p.distance_km;
  return (
    <li>
      <span className="map-dot" style={{ background: GROUP_COLOR[p.category.group] }} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        <Link to={placePath(p)}><strong>{pick(p.name_en, p.name_te)}</strong></Link>
        {pilot && <div className="pilot-verified">
          <span>✓ {kn ? "ಪರಿಶೀಲಿಸಲಾಗಿದೆ" : "Verified"}</span>
          <ListingShare name={pick(p.name_en, p.name_te)} path={placePath(p)} kn={kn}/>
        </div>}
        {pilot && <button className="btn btn-quiet btn-small ml-2" aria-pressed={saved} onClick={()=>togglePlace(p)}>
          {saved ? (kn?"★ ಉಳಿಸಲಾಗಿದೆ":"★ Saved") : (kn?"☆ ಉಳಿಸಿ":"☆ Save")}</button>}
        <div className="small muted">{pick(p.category.name_en, p.category.name_te)}{p.landmark && ` · ${p.landmark}`}</div>
        <OpenBadge status={p.open_status} compact />
      </div>
      {d != null && <span className="map-dist">{d < 1 ? t("map.m", { d: Math.round(d * 1000) }) : t("map.km", { d: d.toFixed(1) })}</span>}
    </li>
  );
}
