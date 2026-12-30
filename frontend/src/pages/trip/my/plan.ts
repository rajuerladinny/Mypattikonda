import type { Opening } from "../../../components/templeTrip";
import { STEP, hoursOn } from "../time";
import type { Stop, Text } from "../types";

/* A family's own trip: what it holds, how it travels in a shared link, and the clock of each day.
   The trip is kept on the phone. A shared link carries it after the "#", a part that browsers never send to a server. */

export type Spot = Omit<Stop,"point"|"period"> & {
  id:string;
  point?:[number,number]; // missing: the family says how long the drive takes
  group:string; // the city whose trip it is from, or the place's own area
  region:string; // added to the name in map searches
  rules?:Opening[]; // hours by weekday (Monday = 0), only from the place's own site
  page?:string;
};
export type Item = { id:string; stay:number; drive?:number; name?:string };
export type MyDay = { items:Item[]; back?:number };
export type MyTrip = { key:string; title:string; from:string; start:string; at:number; nights:"away"|"home"; days:MyDay[] };

export const OWN = "own";
export const MAX_DAYS = 5, MAX_STOPS = 10, NAME_LENGTH = 40, GUESS = 30, LEAVE = 7*60;
const LONGEST = 10*60;

export const newTrip = (from:string):MyTrip => ({key:Date.now().toString(36)+Math.random().toString(36).slice(2,6),title:"",from,start:"",at:LEAVE,nights:"away",days:[{items:[]}]});
export const hasStops = (trip:MyTrip) => trip.days.some(d=>d.items.length>0);
export const tidy = (text:string) => Array.from(text.replace(/[\p{Cc}\p{Cf}*_~`]/gu,c=>c==="\u200c"||c==="\u200d"?c:" ").replace(/\s+/g," ").trimStart()).slice(0,NAME_LENGTH).join("");

export function realDate(value:string) {
  const date = new Date(value+"T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : "";
}

// ---------- the shared link ----------

export function encode(trip:MyTrip):string {
  const q = new URLSearchParams({from:trip.from});
  if(trip.title.trim()) q.set("n",trip.title.trim());
  if(trip.start) q.set("start",trip.start);
  if(trip.at!==LEAVE) q.set("at",String(trip.at));
  if(trip.nights==="home") q.set("nights","home");
  trip.days.forEach(day=>{
    q.append("d",day.back===undefined?"":String(day.back));
    for(const item of day.items) {
      q.append("s",[item.id,item.stay,...(item.drive===undefined?[]:[item.drive])].join("."));
      if(item.id===OWN) q.append("o",item.name ?? "");
    }
  });
  return q.toString();
}

const whole = (value:string|undefined,least:number,most:number) => /^\d{1,4}$/.test(value ?? "") && +value!>=least && +value!<=most ? +value! : undefined;

/** Reads a link someone sent. Anything that isn't a trip gives null; a part that makes no sense is left out. */
export function decode(text:string):MyTrip|null {
  const q = new URLSearchParams(text);
  const from = q.get("from") ?? "";
  if(!/^[a-z][a-z0-9-]{1,39}$/.test(from)) return null;
  const trip:MyTrip = {...newTrip(from),title:tidy(q.get("n") ?? "").trim(),start:realDate(q.get("start") ?? ""),
    at:whole(q.get("at") ?? "",0,1439) ?? LEAVE,nights:q.get("nights")==="home"?"home":"away",days:[]};
  for(const [key,value] of q) {
    const day = trip.days.at(-1);
    if(key==="d" && trip.days.length<MAX_DAYS) trip.days.push({items:[],back:whole(value,5,1440)});
    else if(key==="d") break;
    else if(key==="s" && day && day.items.length<2*MAX_STOPS) {
      const [id,stay,drive] = value.split(".");
      if(!/^[a-z0-9-]{2,170}$/.test(id)) continue;
      day.items.push({id,stay:whole(stay,STEP,LONGEST) ?? 60,drive:whole(drive,5,1440)});
    } else if(key==="o" && day?.items.at(-1)?.id===OWN) day.items.at(-1)!.name = tidy(value).trim();
  }
  for(const day of trip.days) day.items = day.items.filter(i=>i.id!==OWN || i.name);
  return hasStops(trip) ? trip : null;
}

// ---------- kept on this phone ----------

const STORE = "mana:my-trips:v1";
export function readTrips():MyTrip[] {
  try {
    const saved:unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    // Read back through the same checks as a link, so an old or damaged entry can't break the page.
    return Array.isArray(saved) ? saved.flatMap((x:{key?:unknown;plan?:unknown})=>{
      const trip = typeof x?.plan==="string" ? decode(x.plan) : null;
      return trip && typeof x.key==="string" ? [{...trip,key:x.key}] : [];
    }) : [];
  } catch { return []; }
}
/** False when the phone refuses to keep it (private mode, full storage). */
export function keepTrips(trips:MyTrip[]):boolean {
  try {
    const full = trips.filter(hasStops);
    if(full.length) localStorage.setItem(STORE,JSON.stringify(full.map(x=>({key:x.key,plan:encode(x)}))));
    else localStorage.removeItem(STORE);
    return true;
  } catch { return false; }
}

// ---------- the clock ----------

/* Rough, like the city trips, but for longer roads too: 25% more than the straight line; the first 5 km as in a town,
   then district roads, then highway. */
export type Point = [number,number];
const straightKm = (a:Point,b:Point) => Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*111*Math.cos((a[0]+b[0])/2*Math.PI/180));
export const roadKm = (a:Point,b:Point) => straightKm(a,b)*1.25;
export function driveMinutes(km:number) {
  const part = (from:number,to:number,speed:number) => Math.max(0,Math.min(km,to)-from)*60/speed;
  return Math.max(5,Math.round((part(0,5,20)+part(5,40,35)+part(40,150,50)+part(150,Infinity,60))/5)*5);
}

/** Opening hours that day, in minutes. Without a date, only hours that are the same all week. */
export function openOn(spot:Spot,weekday?:number):[number,number][]|undefined {
  if(!spot.rules) return hoursOn(spot as unknown as Stop,weekday);
  const min = (v:string) => +v.slice(0,2)*60+ +v.slice(3,5);
  const on = (monday:number) => spot.rules!.filter(r=>r.days.includes(monday)).map((r):[number,number]=>[min(r.opens),min(r.closes)<=min(r.opens)?1440:min(r.closes)]).sort((a,b)=>a[0]-b[0]);
  if(weekday!==undefined) return on((weekday+6)%7);
  const week = [0,1,2,3,4,5,6].map(on);
  return week.every(d=>JSON.stringify(d)===JSON.stringify(week[0])) ? week[0] : undefined;
}
export function isShut(spot:Spot,weekday?:number) {
  return weekday!==undefined && (spot.closedOn===weekday || (!!spot.rules?.length && openOn(spot,weekday)!.length===0));
}

export type MyLeg = { item:Item; spot:Spot; index:number; drive:number; km:number; guessed:boolean; shut:boolean; arrive:number; from:number; to:number; late:boolean };
export type DayClock = { legs:MyLeg[]; leave:number; end:number; km:number; drive:number; back?:{drive:number;km:number;guessed:boolean}; startsAt:"home"|"near"; near?:Text };

/** Every day of the trip. Day 1 leaves from home. Later days start near the last stop, or from home when the family
 *  comes back each night. The last day always ends at home. */
export function clocks(trip:MyTrip,home:Point|undefined,spotOf:(item:Item)=>Spot):DayClock[] {
  // `exact` is false after a stop we can't place: the drive is then our guess from the last place we know.
  let night:{point?:Point;exact:boolean;name:Text}|undefined; // where the family slept, when not at home
  return trip.days.map((day,i)=>{
    const weekday = trip.start ? new Date(Date.parse(trip.start+"T00:00:00Z")+i*86400000).getUTCDay() : undefined;
    const startsAt = night ? "near" as const : "home" as const, near = night?.name;
    let here = night ? night.point : home, exact = night ? night.exact : true, time = trip.at, km = 0, drive = 0;
    const legs = day.items.map((item,index):MyLeg=>{
      const spot = spotOf(item), shut = isShut(spot,weekday);
      if(shut) return {item,spot,index,drive:0,km:0,guessed:false,shut,arrive:time,from:time,to:time,late:false};
      const known = exact && !!here && !!spot.point;
      const far = known ? roadKm(here!,spot.point!) : 0;
      const minutes = known ? driveMinutes(far) : item.drive ?? (here && spot.point ? driveMinutes(roadKm(here,spot.point)) : GUESS);
      const arrive = time+minutes, hours = openOn(spot,weekday), open = hours?.find(([,close])=>arrive<close);
      const from = Math.max(arrive,open?.[0] ?? 0), to = from+item.stay;
      here = spot.point ?? here; exact = !!spot.point; time = to; km += far; drive += minutes;
      return {item,spot,index,drive:minutes,km:far,guessed:!known,shut,arrive,from,to,late:!!hours?.length && (!open || to>open[1])};
    });
    const seen = legs.filter(l=>!l.shut), last = seen.at(-1);
    const goesHome = trip.nights==="home" || i===trip.days.length-1;
    let back:DayClock["back"];
    if(goesHome && (last || night)) {
      const known = exact && !!here && !!home, far = known ? roadKm(here!,home!) : 0;
      back = {drive:known?driveMinutes(far):day.back ?? (here && home ? driveMinutes(roadKm(here,home)) : GUESS),km:far,guessed:!known};
      time += back.drive; km += far; drive += back.drive;
    }
    if(goesHome) night = undefined;
    else if(last) night = {point:here,exact,name:last.spot.name};
    return {legs,leave:trip.at,end:time,km,drive,back,startsAt,near};
  });
}
