import type { Text } from "../types";
import { clocks, driveMinutes, newTrip, roadKm, type Item, type MyTrip, type Point, type Spot } from "./plan";
import { tooLong } from "./order";

/* Trips to start from. Only places on our lists; a trip is offered when every place is there and no day is too long
   from the family's town. `near`: the place has no map position, so its drive is estimated from that town's centre. */
type Start = { id:string; title:Text; days:{id:string;near?:string}[][] };
const STARTS:Start[] = [
  {id:"kurnool",title:["Kurnool and Alampur in one day","ఒక రోజులో కర్నూలు, అలంపురం","ಒಂದು ದಿನದಲ್ಲಿ ಕರ್ನೂಲು, ಆಲಂಪುರ"],days:[[{id:"p-konda-reddy-fort",near:"kurnool"},{id:"p-jogulamba-alampur"}]]},
  {id:"gooty-yaganti",title:["Gooty Fort and Yaganti","గుత్తి కోట, యాగంటి","ಗುತ್ತಿ ಕೋಟೆ, ಯಾಗಂಟಿ"],days:[[{id:"p-gooty-fort"},{id:"p-yaganti"}]]},
  {id:"mantralayam",title:["Mantralayam and Adoni","మంత్రాలయం, ఆదోని","ಮಂತ್ರಾಲಯ, ಆದೋನಿ"],days:[[{id:"p-mantralayam"},{id:"p-adoni-lakshmamma-avva"}]]},
  {id:"nallamala",title:["Yaganti, Mahanandi and Ahobilam in two days","రెండు రోజుల్లో యాగంటి, మహానంది, అహోబిలం","ಎರಡು ದಿನಗಳಲ್ಲಿ ಯಾಗಂಟಿ, ಮಹಾನಂದಿ, ಅಹೋಬಿಲ"],days:[[{id:"p-yaganti"},{id:"p-mahanandi"}],[{id:"p-ahobilam"}]]},
  {id:"tadipatri",title:["Tadipatri and Gooty Fort","తాడిపత్రి, గుత్తి కోట","ತಾಡಿಪತ್ರಿ, ಗುತ್ತಿ ಕೋಟೆ"],days:[[{id:"p-gooty-fort"},{id:"p-tadipatri-bugga-ramalingeswara"}]]},
  {id:"srisailam",title:["Srisailam and Mahanandi in two days","రెండు రోజుల్లో శ్రీశైలం, మహానంది","ಎರಡು ದಿನಗಳಲ್ಲಿ ಶ್ರೀಶೈಲ, ಮಹಾನಂದಿ"],days:[[{id:"p-srisailam"}],[{id:"p-mahanandi"}]]},
  {id:"lepakshi",title:["Lepakshi and Ghati Subramanya","లేపాక్షి, ఘాటి సుబ్రహ్మణ్య","ಲೇಪಾಕ್ಷಿ, ಘಾಟಿ ಸುಬ್ರಹ್ಮಣ್ಯ"],days:[[{id:"p-ghati-subramanya"},{id:"p-lepakshi"}]]},
  {id:"annavaram",title:["Annavaram and Simhachalam","అన్నవరం, సింహాచలం","ಅನ್ನವರಂ, ಸಿಂಹಾಚಲಂ"],days:[[{id:"viz-simhachalam-temple"},{id:"p-annavaram-satyanarayana"}]]},
  {id:"nandi",title:["Nandi temple and Ghati Subramanya","నంది ఆలయం, ఘాటి సుబ్రహ్మణ్య","ನಂದಿ ದೇವಸ್ಥಾನ, ಘಾಟಿ ಸುಬ್ರಹ್ಮಣ್ಯ"],days:[[{id:"p-ghati-subramanya"},{id:"blr-bhoga-nandeeshwara-temple"}]]},
  {id:"melukote",title:["Srirangapatna and Melukote","శ్రీరంగపట్నం, మేలుకోటే","ಶ್ರೀರಂಗಪಟ್ಟಣ, ಮೇಲುಕೋಟೆ"],days:[[{id:"blr-ranganathaswamy-temple"},{id:"p-melukote-cheluvanarayana"}]]},
  {id:"kondapalli",title:["Mangalagiri, Undavalli and Kondapalli","మంగళగిరి, ఉండవల్లి, కొండపల్లి","ಮಂಗಳಗಿರಿ, ಉಂಡವಳ್ಳಿ, ಕೊಂಡಪಲ್ಲಿ"],days:[[{id:"vja-mangalagiri-temple"},{id:"vja-undavalli-caves"},{id:"vja-kondapalli-fort"}]]},
];
const SHOWN = 4;

export type Ready = { id:string; title:Text; trip:MyTrip; places:Spot[]; drive:number };
export function readyTrips(from:string,towns:{slug:string;latitude?:number|null;longitude?:number|null}[],byId:Map<string,Spot>):Ready[] {
  const centre = (slug:string):Point|undefined => { const t = towns.find(x=>x.slug===slug); return t?.latitude!=null && t.longitude!=null ? [t.latitude,t.longitude] : undefined; };
  const home = centre(from);
  if(!home) return [];
  return STARTS.flatMap(({id,title,days})=>{
    if(days.flat().some(x=>!byId.has(x.id) || (x.near && !byId.get(x.id)!.point && !centre(x.near)))) return [];
    let here:Point = home, blind = false;
    const trip:MyTrip = {...newTrip(from),days:days.map(list=>({items:list.map(({id:place,near}):Item=>{
      const spot = byId.get(place)!, at = spot.point ?? centre(near!)!;
      const guess = blind || !spot.point ? driveMinutes(roadKm(here,at)) : undefined;
      here = at; blind = !spot.point;
      return {id:place,stay:spot.stay,...(guess===undefined?{}:{drive:guess})};
    })}))};
    const timed = clocks(trip,home,item=>byId.get(item.id)!);
    return timed.some(tooLong) ? [] : [{id,title,trip,places:days.flat().map(x=>byId.get(x.id)!),drive:timed.reduce((sum,d)=>sum+d.drive,0)}];
  }).sort((a,b)=>a.drive-b.drive).slice(0,SHOWN);
}
