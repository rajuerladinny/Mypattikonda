import { clocks, isShut, type Item, type MyTrip, type Point, type Spot } from "./plan";

/* "Put in a good order": the order of one day's stops that ends soonest and misses the fewest opening hours, by our
   own rough driving times. The whole trip is timed, because a day's last stop decides where the next day starts. */

type SpotOf = (item:Item)=>Spot;
const LATE = 10_000; // missing opening hours is worse than any drive

function cost(trip:MyTrip,home:Point|undefined,spotOf:SpotOf) {
  return clocks(trip,home,spotOf).reduce((sum,d)=>sum+d.end-d.leave+d.legs.filter(l=>l.late).length*LATE+d.km/100,0);
}

/** Stops that must stay together. We don't know where a typed stop is, so it stays with the place before it; a drive
 *  the family timed keeps both its ends. */
function blocks(items:Item[],spotOf:SpotOf):Item[][] {
  const out:Item[][] = [];
  items.forEach((item,i)=>{
    const joined = i>0 && (!spotOf(item).point || (!spotOf(items[i-1]).point && item.drive!==undefined));
    if(joined) out.at(-1)!.push(item); else out.push([item]);
  });
  return out;
}

function* permutations<T>(list:T[]):Generator<T[]> {
  if(list.length<2) { yield list; return; }
  for(let i=0;i<list.length;i++) for(const rest of permutations([...list.slice(0,i),...list.slice(i+1)])) yield [list[i],...rest];
}

/** Moving one block elsewhere, or turning a stretch round. */
function* nearby<T>(list:T[]):Generator<T[]> {
  for(let i=0;i<list.length;i++) for(let j=0;j<list.length;j++) if(i!==j) {
    const next = [...list], [one] = next.splice(i,1); next.splice(j,0,one); yield next;
    if(i<j) yield [...list.slice(0,i),...list.slice(i,j+1).reverse(),...list.slice(j+1)];
  }
}

function parts(trip:MyTrip,at:number,spotOf:SpotOf) {
  const day = trip.days[at], weekday = trip.start ? new Date(Date.parse(trip.start+"T00:00:00Z")+at*86400000).getUTCDay() : undefined;
  const shut = day.items.filter(i=>isShut(spotOf(i),weekday)), all = blocks(day.items.filter(i=>!shut.includes(i)),spotOf);
  const first = all.length && !spotOf(all[0][0]).point && all[0][0].drive!==undefined ? all.splice(0,1) : [];
  const last = all.length && day.back!==undefined && !spotOf(all.at(-1)!.at(-1)!).point ? all.splice(-1) : [];
  return {shut,all,first,last};
}
export const canSort = (trip:MyTrip,at:number,spotOf:SpotOf) => parts(trip,at,spotOf).all.length>1;

export type Better = { items:Item[]; saved:number; fits:boolean };
/** A better order for day `at`; null when the order is good already or nothing can be moved. */
export function goodOrder(trip:MyTrip,at:number,home:Point|undefined,spotOf:SpotOf):Better|null {
  const {shut,all,first,last} = parts(trip,at,spotOf);
  if(all.length<2) return null;
  const whole = (middle:Item[][]) => [...first,...middle,...last].flat().concat(shut);
  const price = (middle:Item[][]) => cost({...trip,days:trip.days.map((d,i)=>i===at?{...d,items:whole(middle)}:d)},home,spotOf);
  const now = price(all);
  let best = all, least = now;
  const consider = (list:Item[][]) => { const p = price(list); if(p<least-.001) { best = list; least = p; return true; } return false; };
  if(all.length<=6) for(const list of permutations(all)) consider(list);
  else {
    // Too many orders to try them all on a phone: improve step by step, starting from each stop in turn.
    let found = all, foundPrice = now;
    for(let s=0;s<all.length;s++) {
      best = [all[s],...all.filter((_,i)=>i!==s)]; least = price(best);
      for(let better=true;better;) { better = false; for(const list of nearby(best)) if(consider(list)) { better = true; break; } }
      if(least<foundPrice-.001) { found = best; foundPrice = least; }
    }
    best = found; least = foundPrice;
  }
  const late = (p:number) => Math.floor(p/LATE), fits = late(least)<late(now), saved = Math.floor((now%LATE-least%LATE)/5)*5;
  return fits || saved>=5 ? {items:whole(best),saved,fits} : null;
}

// ---------- what to look out for ----------

export const LATE_HOME = 21*60+30, LONG_DRIVE = 8*60;
export const tooLong = (day:{end:number;drive:number}) => day.end>LATE_HOME || day.drive>LONG_DRIVE;
