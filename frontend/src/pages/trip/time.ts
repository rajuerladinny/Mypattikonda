import type { Stop, Text } from "./types";

/* The clock for one day. All times are minutes after midnight. Stay times are our own suggestions, which the family
   can change; drives are the same rough estimate as before. Opening hours are shown only where an official page gives
   them. */

export const FIRST = 9*60;
export const STEP = 15;
const LONGEST = 10*60;
const PERIOD_START = [0,12*60,16*60,19*60]; // morning, afternoon, evening, night

// Planning heuristic only. Approximate the road detour and allow for local traffic.
// Beyond about 90 km the way is mostly highway (Bengaluru to Mysuru): fewer turns and faster.
const FAR = 90;
const straight = (a:Stop,b:Stop) => Math.hypot((a.point[0]-b.point[0])*111,(a.point[1]-b.point[1])*106);
const detour = (km:number) => km>FAR ? 1.15 : 1.35;
export const roadKm = (a:Stop,b:Stop) => straight(a,b)*detour(straight(a,b));
export function drivingMinutes(straightKm:number) {
  const mid = straightKm*detour(straightKm)*60/(straightKm>FAR?50:straightKm>12?35:20);
  return Math.max(5,Math.round(mid/5)*5);
}
export const minutes = (a:Stop,b:Stop) => drivingMinutes(straight(a,b));

export type Leg = { stop:Stop; drive:number; km:number; free:number; from:number; to:number; stay:number; late:boolean };

// Hotels differ, so trips out and back are counted from the middle of the city.
export function fromCentre(legs:Leg[],point:[number,number]) {
  const centre = {point} as Stop;
  const first = legs[0], last = legs[legs.length-1];
  return {leave:first.from-minutes(centre,first.stop),back:last.to+minutes(last.stop,centre),
    km:roadKm(centre,first.stop)+legs.reduce((sum,l)=>sum+l.km,0)+roadKm(last.stop,centre)};
}

// Some places keep other hours on Saturday and Sunday. Without a start date, the weekday hours count.
export const hoursOn = (s:Stop,weekday?:number) => weekday===0 && s.sunday ? s.sunday : s.weekend && (weekday===0 || weekday===6) ? s.weekend : s.hours;

export function schedule(stops:Stop[],first:number,stay:(s:Stop)=>number,weekday?:number):Leg[] {
  const legs:Leg[] = [];
  for(const stop of stops) {
    const before = legs.at(-1);
    const drive = before ? minutes(before.stop,stop) : 0;
    const arrive = before ? before.to+drive : first;
    let from = before ? Math.max(arrive,PERIOD_START[stop.period]) : arrive;
    const hours = hoursOn(stop,weekday);
    const open = hours?.find(([,close])=>from<close);
    if(open) from = Math.max(from,open[0]);
    const length = stay(stop);
    legs.push({stop,drive,km:before?roadKm(before.stop,stop):0,free:before?from-arrive:0,from,to:from+length,stay:length,
      late:!!hours && (!open || from+length>open[1])});
  }
  return legs;
}

export function clock(min:number) {
  const m = ((min%1440)+1440)%1440, h = Math.floor(m/60);
  return `${h%12||12}:${String(m%60).padStart(2,"0")} ${h<12?"am":"pm"}`;
}
export function length(min:number,t:(v:Text)=>string) {
  const h = Math.floor(min/60), m = min%60;
  return [h && h+" "+t(["h","గం","ಗಂ"]),(m || !h) && m+" "+t(["min","నిమి","ನಿಮಿ"])].filter(Boolean).join(" ");
}

// "9:30" typed in the time box or carried in a shared link.
export function readTime(value:string|null) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? "");
  return m ? Number(m[1])*60+Number(m[2]) : null;
}
export const typed = (min:number) => String(Math.floor(min/60)).padStart(2,"0")+":"+String(min%60).padStart(2,"0");

// Changed stays travel in the link as "stop.minutes" pairs: "0.180-3.45".
export function readStays(value:string|null,all:Stop[]) {
  const out:Record<number,number> = {};
  for(const pair of (value ?? "").split("-")) {
    const m = /^(\d{1,2})\.(\d{1,3})$/.exec(pair);
    if(m && all[+m[1]] && +m[2]>=STEP && +m[2]<=LONGEST && +m[2]%STEP===0) out[+m[1]] = +m[2];
  }
  return out;
}
export function changeStay(stays:Record<number,number>,index:number,all:Stop[],by:number) {
  const next = {...stays,[index]:Math.min(LONGEST,Math.max(STEP,(stays[index] ?? all[index].stay)+by))};
  if(next[index]===all[index].stay) delete next[index];
  return Object.entries(next).map(([i,m])=>i+"."+m).join("-");
}
