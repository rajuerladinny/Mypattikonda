import { useEffect, useRef, useState } from "react";
import type { Stop, Text } from "./hyderabadStops";

import fort from "./hyderabad/day-1.webp";
import cinema from "./hyderabad/day-2.webp";
import temple from "./hyderabad/day-3.webp";
import markets from "./hyderabad/day-4.webp";

const covers = [fort,cinema,temple,markets];

type Translate = (v:Text)=>string;
const photos = [
  ["Golconda_Fort_Hyderabad.jpg", "Adityarajdatla", "3.0"],
  ["Ramoji_Film_City.jpg", "Shillika", "3.0"],
  ["Yadagirigutta_temple_main_Gopuram.jpg", "Adityamadhav83/Wikimedia Commons", "4.0"],
  ["Charminar,_Hyderabad,_Telangana,_India.jpg", "Craftofolio.media", "4.0"],
];

export function DayPhoto({index,title,t}:{index:number;title:string;t:Translate}) {
  const [file,author,version] = photos[index];
  return <figure className="hyd-photo">
    <img src={covers[index]} alt={title}/>
    <figcaption><span>{title}</span>
      <small><a target="_blank" rel="noreferrer" href={"https://commons.wikimedia.org/wiki/File:"+file}>{author}</a>
        {" · "}<a target="_blank" rel="noreferrer" href={"https://creativecommons.org/licenses/by-sa/"+version+"/"}>CC BY-SA {version}</a>
        {" · "}{t(["cropped","కత్తిరించబడింది","ಕತ್ತರಿಸಲಾಗಿದೆ"])}</small>
    </figcaption>
  </figure>;
}

// Planning heuristic only. Approximate the road detour and allow for local traffic.
export function minutes(a:Stop,b:Stop) {
  const km = Math.hypot((a.point[0]-b.point[0])*111,(a.point[1]-b.point[1])*106);
  return drivingMinutes(km);
}

export function drivingMinutes(km:number) {
  const mid = km*1.35*60/(km>12?35:20);
  return Math.max(5,Math.round(mid/5)*5);
}

function MapPanel({stops,t}:{stops:Stop[];t:Translate}) {
  const ref = useRef<HTMLDivElement>(null);
  const focusStop = useRef<(index:number)=>void>(()=>{});
  const [failed,setFailed] = useState(false);
  const names = JSON.stringify(stops.map(s=>[...s.point,t(s.name)]));
  useEffect(()=>{
    let disposed = false;
    let remove: (()=>void) | undefined;
    setFailed(false);
    Promise.all([import("leaflet"),import("leaflet/dist/leaflet.css")]).then(([L])=>{
      if (disposed || !ref.current) return;
      const map = L.map(ref.current,{scrollWheelZoom:false});
      remove=()=>map.remove();
      const pins: [number,number,string][] = JSON.parse(names);
      const points = pins.map(([lat,lon]):[number,number]=>[lat,lon]);
      map.fitBounds(points,{padding:[30,30],maxZoom:16});
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
        maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      L.polyline(points,{color:"#12685d",weight:3,dashArray:"6 6"}).addTo(map);
      const markers = points.map((point,i)=>{
        const title = pins[i][2];
        const icon = L.divIcon({className:"hyd-pin",html:String(i+1),iconSize:[30,30]});
        return L.marker(point,{icon,title,zIndexOffset:-i*500}).addTo(map).bindPopup(title);
      });
      // Dense areas can overlap at city scale. Every stop can be focused independently.
      focusStop.current = (i)=>{
        if(i<0){map.closePopup();map.fitBounds(points,{padding:[30,30],maxZoom:16});return;}
        map.setView(points[i],17,{animate:false});
        markers[i].openPopup();
      };
    }).catch(()=>{if(!disposed)setFailed(true);});
    return ()=>{disposed=true;focusStop.current=()=>{};remove?.();};
  },[names]);
  return <>
    <div ref={ref} className="hyd-map" hidden={failed}/>
    {!failed && <select className="hyd-focus" aria-label={t(["Focus map","మ్యాప్‌లో చూడండి","ನಕ್ಷೆಯಲ್ಲಿ ನೋಡಿ"])}
      value="" onChange={e=>focusStop.current(Number(e.target.value))}>
      <option disabled value="">{t(["Zoom to a stop…","స్టాప్ ఎంచుకోండి…","ನಿಲ್ದಾಣ ಆರಿಸಿ…"])}</option>
      <option value="-1">{t(["All stops","అన్ని స్టాప్‌లు","ಎಲ್ಲ ನಿಲ್ದಾಣಗಳು"])}</option>
      {stops.map((s,i)=><option key={i} value={i}>{i+1} · {t(s.name)}</option>)}
    </select>}
    <p>{failed?t(["Map unavailable. Use the links below.","మ్యాప్ అందుబాటులో లేదు. దిగువ లింకులు వాడండి.","ನಕ್ಷೆ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗಿನ ಲಿಂಕ್ ಬಳಸಿ."]):
      t(["Approximate pins in visit order. Tap a pin for its name. Use Maps for road directions.",
      "సుమారు స్థానాలు. పేరు కోసం గుర్తును నొక్కండి. దారి కోసం మ్యాప్స్ వాడండి.",
      "ಅಂದಾಜು ಸ್ಥಳಗಳು. ಹೆಸರಿಗಾಗಿ ಗುರುತನ್ನು ಒತ್ತಿ. ದಾರಿಗೆ ಮ್ಯಾಪ್ಸ್ ಬಳಸಿ."])}</p>
  </>;
}

export function RouteTools({stops,t}:{stops:Stop[];t:Translate}) {
  const [open,setOpen] = useState(false);
  const total = stops.reduce((sum,s,i)=>i?sum+minutes(stops[i-1],s):0,0);
  return <>
    <div className="hyd-route">
      <div><b>{stops.length} {t(["stops","స్టాప్‌లు","ನಿಲ್ದಾಣಗಳು"])}</b>
        {total>0 && <span> · ≈ {total} {t(["min by car","నిమి కారులో","ನಿಮಿಷ ಕಾರಿನಲ್ಲಿ"])}</span>}</div>
      <button aria-expanded={open} onClick={()=>setOpen(!open)}>{open?t(["Hide map","దాచు","ಮರೆಮಾಡಿ"]):t(["Route map","మార్గం","ಮಾರ್ಗ"])}</button>
    </div>
    {total>0 && <small className="hyd-note">{t(["Rough driving time between stops only. Traffic and parking vary.","స్టాప్‌ల మధ్య అంచనా సమయం మాత్రమే. ట్రాఫిక్, పార్కింగ్ మారవచ్చు.","ನಿಲ್ದಾಣಗಳ ನಡುವಿನ ಅಂದಾಜು ಸಮಯ ಮಾತ್ರ. ಸಂಚಾರ ಮತ್ತು ಪಾರ್ಕಿಂಗ್ ಬದಲಾಗಬಹುದು."])}</small>}
    {open && <MapPanel stops={stops} t={t}/>}
  </>;
}

const fields:Text[] = [
  ["Travellers","యాత్రికులు","ಪ್ರಯಾಣಿಕರು"],["Rooms × nights","గదులు × రాత్రులు","ಕೊಠಡಿಗಳು × ರಾತ್ರಿಗಳು"],
  ["Room / night ₹","గది / రాత్రి ₹","ಕೊಠಡಿ / ರಾತ್ರಿ ₹"],["Food / person / day ₹","భోజనం / వ్యక్తి / రోజు ₹","ಊಟ / ವ್ಯಕ್ತಿ / ದಿನ ₹"],
  ["All transport ₹","మొత్తం ప్రయాణం ₹","ಒಟ್ಟು ಸಾರಿಗೆ ₹"],["Tickets & extras ₹","టికెట్లు, ఇతరాలు ₹","ಟಿಕೆಟ್ ಮತ್ತು ಇತರೆ ₹"]
];
const initial = ["4","3","","","",""];
export function Budget({t}:{t:Translate}) {
  const [values,setValues] = useState(initial);
  const valid = values.every((v,i)=> (i>1 || v!=="") && Number.isInteger(+v) && +v>=(i===0?1:0) && +v<=(i<2?999:99999999));
  const [people,nights,room,food,transport,extras] = values.map(Number);
  const total = nights*room + food*people*4 + transport + extras;
  const money = (n:number)=>"₹"+Math.round(n).toLocaleString("en-IN");
  return <details className="hyd-cab hyd-budget">
    <summary>{t(["Family budget","కుటుంబ బడ్జెట్","ಕುಟುಂಬದ ಬಜೆಟ್"])} {valid && total>0 && " · "+money(total)}</summary>
    <p>{t(["Four days. Enter total room nights (2 rooms × 3 nights = 6). Blank costs count as zero. These entries stay off shared links and clear on reload.",
      "నాలుగు రోజులు. 2 గదులు × 3 రాత్రులు = 6. ఖాళీ ఖర్చులు సున్నా. లింకులో ఇవి ఉండవు. రీలోడ్ చేస్తే తొలగుతాయి.",
      "ನಾಲ್ಕು ದಿನಗಳು. 2 ಕೊಠಡಿಗಳು × 3 ರಾತ್ರಿಗಳು = 6. ಖಾಲಿ ವೆಚ್ಚ ಶೂನ್ಯ. ಲಿಂಕ್‌ನಲ್ಲಿ ಹಂಚಲಾಗುವುದಿಲ್ಲ. ಮರುಲೋಡ್ ಮಾಡಿದರೆ ಅಳಿಯುತ್ತದೆ."])}</p>
    <div>{fields.map((field,i)=><label key={i}>{t(field)}
      <input type="number" min={i===0?1:0} max={i<2?999:99999999} inputMode="numeric" placeholder="0" value={values[i]}
        onChange={e=>setValues(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
    <section aria-live="polite">{valid?<><strong>{money(total)}</strong> · {money(total/people)} {t(["per person","ఒక్కొక్కరికి","ತಲಾ"])}</>:
      t(["Use whole numbers and at least one traveller.","పూర్ణ సంఖ్యలు, కనీసం ఒక యాత్రికుడు అవసరం.","ಪೂರ್ಣ ಸಂಖ್ಯೆಗಳು ಮತ್ತು ಕನಿಷ್ಠ ಒಬ್ಬ ಪ್ರಯಾಣಿಕರು ಅಗತ್ಯ."])}</section>
    <button onClick={()=>setValues(initial)}>{t(["Reset budget","బడ్జెట్ రీసెట్","ಬಜೆಟ್ ಮರುಹೊಂದಿಸಿ"])}</button>
  </details>;
}
