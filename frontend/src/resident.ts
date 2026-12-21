import { ooruSlug } from "./ooru";
import { useSyncExternalStore } from "react";
import { placePath } from "./util";
import type { PlaceCard } from "./api";

type Saved = {slug:string; name:string; path:string};
type Preferences = { shortcuts:string[]; rememberViews:boolean; viewed:Saved[]; home:string; saved:Saved[]; recent:string[]; coupons:number[]; topics:string[]; schools:string[] };
const key = `mana-ooru:${ooruSlug()}:resident-v1`;
const empty: Preferences = {shortcuts:[], rememberViews:false, viewed:[], home:"", saved:[], recent:[], coupons:[], topics:["power","water","road"], schools:[]};
function read(): Preferences {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    if (!v || typeof v.home !== "string") return empty;
    const strings = (a:unknown) => Array.isArray(a) ? a.filter(x=>typeof x==="string") : [];
    const places = (a: unknown): Saved[] => Array.isArray(a) ? a.filter((x:Saved) =>
      typeof x?.slug === "string" && typeof x.name === "string" && typeof x.path === "string" &&
      /^\/(shops|places|temples|education|cinemas|visit)\/[\w-]+\/?$/.test(x.path) &&
      x.path.split("/")[2] === x.slug) : [];
    return {home:v.home, saved:places(v.saved), shortcuts:[...new Set<string>(strings(v.shortcuts))].slice(0,4),
      rememberViews:v.rememberViews === true, viewed:v.rememberViews === true ? places(v.viewed).slice(0,6) : [],
      recent:strings(v.recent), coupons:Array.isArray(v.coupons) ? v.coupons.filter(Number.isInteger) : [],
      topics:strings(v.topics), schools:strings(v.schools)};
  } catch { return empty; }
}
let state=read();
const subs=new Set<()=>void>();
function subscribe(fn:()=>void) { subs.add(fn); return ()=>{subs.delete(fn);}; }
window.addEventListener("storage",e=>{ if (!e.key || e.key===key) {state=read(); subs.forEach(fn=>fn());}});
export function useResident() {return useSyncExternalStore(subscribe,()=>state);}
export function update(patch:Partial<Preferences>) {
  state={...state,...patch};
  try { localStorage.setItem(key,JSON.stringify(state)); } catch { /* session only */ }
  subs.forEach(fn=>fn());
}
export function remember(term:string) {
  if(term) update({recent:[term,...state.recent.filter(s=>s.toLowerCase()!==term.toLowerCase())].slice(0,6)});
}
export function togglePlace(p:PlaceCard) {
  const rest=state.saved.filter(x=>x.slug!==p.slug);
  update({saved:rest.length===state.saved.length ? [{slug:p.slug,name:p.name_en,path:placePath(p)},...rest] : rest});
}
export function toggle<T>(a:T[],v:T){return a.includes(v)?a.filter(x=>x!==v):[...a,v];}

/** Explicit opt-in, successful directory pages only. No query text or coordinates. */
export function rememberView(place: PlaceCard) {
  if (!state.rememberViews || state.viewed[0]?.slug === place.slug) return;
  const item = { slug: place.slug, name: place.name_en, path: placePath(place) };
  update({ viewed: [item, ...state.viewed.filter(x => x.slug !== place.slug)].slice(0, 6) });
}
