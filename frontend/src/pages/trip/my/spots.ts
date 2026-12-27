import type { Opening } from "../../../components/templeTrip";
import type { Day, Photo } from "../types";
import { days as bengaluru } from "../bengaluru/stops";
import { photos as bengaluruPhotos } from "../bengaluru/photoList";
import { days as hyderabad } from "../hyderabad/stops";
import { photos as hyderabadPhotos } from "../hyderabad/photoList";
import { days as vijayawada } from "../vijayawada/stops";
import { photos as vijayawadaPhotos } from "../vijayawada/photoList";
import { days as visakhapatnam } from "../visakhapatnam/stops";
import { photos as visakhapatnamPhotos } from "../visakhapatnam/photoList";
import type { Spot } from "./plan";

/* Everything a family can pick: the stops of the four city trips, then each town's places to visit from the server.
   An id stays the same as long as the English name does, because shared links carry it. */

export type ApiPlace = { slug:string; name:string; te:string|null; kn:string|null; kind:string; locality:string|null; state:string;
  latitude:number|null; longitude:number|null; hours:Opening[]; page:string };
export type PhotoSpot = Spot & { photo?:Photo };

const slug = (name:string) => name.toLowerCase().replace(/['’]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const CITIES:[string,string,Day[],Record<string,Photo>,string][] = [
  ["hyderabad","hyd",hyderabad,hyderabadPhotos,", Telangana"],
  ["visakhapatnam","viz",visakhapatnam,visakhapatnamPhotos,", Andhra Pradesh"],
  ["bengaluru","blr",bengaluru,bengaluruPhotos,", Karnataka"],
  ["vijayawada","vja",vijayawada,vijayawadaPhotos,", Andhra Pradesh"],
];
export const CITY_SPOTS:PhotoSpot[] = CITIES.flatMap(([city,code,days,photos,region])=>days.flatMap(d=>d.stops).map(
  ({period:_,optional:__,...stop})=>({...stop,id:code+"-"+slug(stop.name[0]),group:city,region,photo:photos[stop.name[0]]})));

const LOOK:Record<string,[string,number]> = { temples:["🛕",90], "forts-heritage":["🏰",90] }; // symbol, our suggested minutes
const COMMON = new Set(["temple","museum","swamy","sri","the","and","new"]);
const words = (name:string) => name.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>1 && !COMMON.has(w));
const near = (a:[number,number],b:[number,number]) => Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*106)<.8;

/** The same place under both lists would be confusing: the city trip's own entry, with photo and hours, is kept. */
export function cityTwin(place:ApiPlace) {
  const mine = words(place.name);
  return CITY_SPOTS.find(s=>{
    const other = words(s.name[0]);
    if(place.latitude!==null && place.longitude!==null) return near(s.point!,[place.latitude,place.longitude]) && mine.some(w=>other.includes(w));
    return mine.every(w=>other.includes(w)) || other.every(w=>mine.includes(w));
  });
}
export const townSpots = (places:ApiPlace[]):PhotoSpot[] => places.filter(p=>!cityTwin(p)).map(p=>({
  id:"p-"+p.slug,name:[p.name,p.te ?? p.name,p.kn ?? p.name],point:p.latitude!==null && p.longitude!==null?[p.latitude,p.longitude]:undefined,
  icon:LOOK[p.kind]?.[0] ?? "🌄",stay:LOOK[p.kind]?.[1] ?? 60,group:"towns",region:(p.locality && !p.name.includes(p.locality)?", "+p.locality:"")+", "+p.state,
  rules:p.hours.length?p.hours:undefined,page:p.page}));
