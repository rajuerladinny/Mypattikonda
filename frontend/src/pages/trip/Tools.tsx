import { Fragment, useEffect, useRef, useState } from "react";
import { clock, fromCentre, length, type Leg } from "./time";
import type { Stop, Text, Trip } from "./types";

type Translate = (v:Text)=>string;
export function DayPhoto({cover,title,heading,eyebrow,t}:{cover:Trip["covers"][number];title:string;heading:string;eyebrow:string;t:Translate}) {
  const {file,by,licence,url} = cover;
  return <figure className="hyd-photo">
    <img src={cover.src} alt={title}/>
    <figcaption><small className="hyd-eyebrow">{eyebrow}</small><h2>{heading}</h2>
      <small>{title}{" · "}<a target="_blank" rel="noreferrer" href={"https://commons.wikimedia.org/wiki/File:"+file}>{by}</a>
        {" · "}<a target="_blank" rel="noreferrer" href={url}>{licence}</a>
        {" · "}{t(["cropped","కత్తిరించబడింది","ಕತ್ತರಿಸಲಾಗಿದೆ"])}</small>
    </figcaption>
  </figure>;
}

export function MapPanel({stops,t}:{stops:Stop[];t:Translate}) {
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

export function RouteTools({legs,centre,t}:{legs:Leg[];centre:Trip["centre"];t:Translate}) {
  const [open,setOpen] = useState(false);
  const drive = legs.reduce((sum,l)=>sum+l.drive,0), km = Math.round(legs.reduce((sum,l)=>sum+l.km,0));
  const city = fromCentre(legs,centre);
  const from = legs[0].from, to = legs[legs.length-1].to;
  return <>
    <div className="hyd-sum">
      <div><small>{t(["The day","రోజు","ದಿನ"])}</small><b>{clock(from)} – {clock(to)}</b></div>
      <div><small>{t(["At the stops","స్టాప్‌లలో","ನಿಲ್ದಾಣಗಳಲ್ಲಿ"])}</small><b>{length(legs.reduce((sum,l)=>sum+l.stay,0),t)}</b></div>
      <div><small>{t(["Between stops","స్టాప్‌ల మధ్య","ನಿಲ್ದಾಣಗಳ ನಡುವೆ"])}</small><b>{drive ? <>≈ {length(drive,t)} · {Math.max(1,km)} {t(["km","కి.మీ","ಕಿಮೀ"])}</> : "–"}</b></div>
    </div>
    <p className="hyd-centre">🏨 {t([`From the city centre: leave by about ${clock(city.leave)}, back by about ${clock(city.back)}. ≈ ${Math.round(city.km)} km for the day.`,
      `నగర మధ్య నుంచి: సుమారు ${clock(city.leave)}కు బయలుదేరండి, సుమారు ${clock(city.back)}కు తిరిగి వస్తారు. రోజుకు ≈ ${Math.round(city.km)} కి.మీ.`,
      `ನಗರದ ಮಧ್ಯಭಾಗದಿಂದ: ಸುಮಾರು ${clock(city.leave)}ಕ್ಕೆ ಹೊರಡಿ, ಸುಮಾರು ${clock(city.back)}ಕ್ಕೆ ವಾಪಸ್. ದಿನಕ್ಕೆ ≈ ${Math.round(city.km)} ಕಿಮೀ.`])}</p>
    <div className="hyd-bar" aria-hidden="true">{legs.map((l,i)=><Fragment key={i}>
      {l.drive>0 && <i style={{flexGrow:l.drive}}/>}{l.free>0 && <i data-free="" style={{flexGrow:l.free}}/>}
      <span style={{flexGrow:l.stay}}>{l.stop.icon}</span></Fragment>)}</div>
    <div className="hyd-route">
      <small className="hyd-note">{t(["Driving times are rough. Traffic and parking vary.","డ్రైవింగ్ సమయాలు అంచనా మాత్రమే. ట్రాఫిక్, పార్కింగ్ మారవచ్చు.","ಚಾಲನೆಯ ಸಮಯ ಅಂದಾಜು ಮಾತ್ರ. ಸಂಚಾರ ಮತ್ತು ಪಾರ್ಕಿಂಗ್ ಬದಲಾಗಬಹುದು."])}</small>
      <button aria-expanded={open} onClick={()=>setOpen(!open)}>{open?t(["Hide map","దాచు","ಮರೆಮಾಡಿ"]):t(["Route map","మార్గం","ಮಾರ್ಗ"])}</button>
    </div>
    {open && <MapPanel stops={legs.map(l=>l.stop)} t={t}/>}
  </>;
}

const fields:Text[] = [
  ["Travellers","యాత్రికులు","ಪ್ರಯಾಣಿಕರು"],["Rooms × nights","గదులు × రాత్రులు","ಕೊಠಡಿಗಳು × ರಾತ್ರಿಗಳು"],
  ["Room / night ₹","గది / రాత్రి ₹","ಕೊಠಡಿ / ರಾತ್ರಿ ₹"],["Food / person / day ₹","భోజనం / వ్యక్తి / రోజు ₹","ಊಟ / ವ್ಯಕ್ತಿ / ದಿನ ₹"],
  ["All transport ₹","మొత్తం ప్రయాణం ₹","ಒಟ್ಟು ಸಾರಿಗೆ ₹"],["Tickets & extras ₹","టికెట్లు, ఇతరాలు ₹","ಟಿಕೆಟ್ ಮತ್ತು ಇತರೆ ₹"]
];
// The planner's own words for the length of a trip.
const COUNTS:Text[] = [["one day","ఒక రోజు","ಒಂದು ದಿನ"],["two days","రెండు రోజులు","ಎರಡು ದಿನಗಳು"],["three days","మూడు రోజులు","ಮೂರು ದಿನಗಳು"],
  ["four days","నాలుగు రోజులు","ನಾಲ್ಕು ದಿನಗಳು"],["five days","ఐదు రోజులు","ಐದು ದಿನಗಳು"]];
export const dayCount = (n:number):Text => COUNTS[n-1];

export function Budget({t,days,nights:away=days-1,km,route,note,tickets}:{t:Translate;days:number;nights?:number;km:number;route?:string;note:Text;tickets:NonNullable<Stop["ticket"]>[]}) {
  const initial = ["4",String(away),"","","",""];
  const count = t(dayCount(days));
  const [values,setValues] = useState(initial);
  const [rate,setRate] = useState("");
  const [children,setChildren] = useState("");
  const kids = Math.min(Math.max(0,Math.floor(Number(children) || 0)),Math.max(0,Number(values[0]) || 0));
  const ticketCost = tickets.reduce((sum,p)=>sum+p.adult*(Math.floor(Number(values[0]) || 0)-kids)+p.child*kids,0);
  const valid = values.every((v,i)=> (i>1 || v!=="") && Number.isInteger(+v) && +v>=(i===0?1:0) && +v<=(i<2?999:99999999));
  const [people,nights,room,food,transport,extras] = values.map(Number);
  const total = nights*room + food*people*days + transport + extras;
  const money = (n:number)=>"₹"+Math.round(n).toLocaleString("en-IN");
  return <details className="hyd-cab hyd-budget">
    <summary>{t(["Family budget","కుటుంబ బడ్జెట్","ಕುಟುಂಬದ ಬಜೆಟ್"])} {valid && total>0 && " · "+money(total)}</summary>
    <p>{away===0 ? t([`For ${count}. Blank costs count as zero. These entries stay off shared links and clear on reload.`,
      `${count}. ఖాళీ ఖర్చులు సున్నా. లింకులో ఇవి ఉండవు. రీలోడ్ చేస్తే తొలగుతాయి.`,
      `${count}. ಖಾಲಿ ವೆಚ್ಚ ಶೂನ್ಯ. ಲಿಂಕ್‌ನಲ್ಲಿ ಹಂಚಲಾಗುವುದಿಲ್ಲ. ಮರುಲೋಡ್ ಮಾಡಿದರೆ ಅಳಿಯುತ್ತದೆ.`]) : t([`For ${count}. Enter total room nights (2 rooms × ${away} nights = ${2*away}). Blank costs count as zero. These entries stay off shared links and clear on reload.`,
      `${count}. 2 గదులు × ${away} రాత్రులు = ${2*away}. ఖాళీ ఖర్చులు సున్నా. లింకులో ఇవి ఉండవు. రీలోడ్ చేస్తే తొలగుతాయి.`,
      `${count}. 2 ಕೊಠಡಿಗಳು × ${away} ರಾತ್ರಿಗಳು = ${2*away}. ಖಾಲಿ ವೆಚ್ಚ ಶೂನ್ಯ. ಲಿಂಕ್‌ನಲ್ಲಿ ಹಂಚಲಾಗುವುದಿಲ್ಲ. ಮರುಲೋಡ್ ಮಾಡಿದರೆ ಅಳಿಯುತ್ತದೆ.`])}</p>
    <div>{fields.map((field,i)=><label key={i}>{t(field)}
      <input type="number" min={i===0?1:0} max={i<2?999:99999999} inputMode="numeric" placeholder="0" value={values[i]}
        onChange={e=>setValues(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
    <div className="hyd-rate"><label>{t(["Cab rate ₹ / km","క్యాబ్ ₹ / కి.మీ","ಕ್ಯಾಬ್ ₹ / ಕಿಮೀ"])}
        <input type="number" min="0" max="999" inputMode="decimal" placeholder="0" value={rate} onChange={e=>{
          const next=e.target.value; setRate(next);
          setValues(values.map((v,j)=>j===4?(Number(next)>0?String(Math.round(Number(next)*km)):""):v));
        }}/></label>
      <small>{route ? route+" "+t(["Type your driver's rate to fill in transport. Tolls, parking and driver charges are extra.",
        "డ్రైవర్ రేటు రాస్తే ప్రయాణ ఖర్చు వస్తుంది. టోల్, పార్కింగ్, డ్రైవర్ ఛార్జీలు అదనం.","ಚಾಲಕರ ದರ ಬರೆದರೆ ಸಾರಿಗೆ ವೆಚ್ಚ ಬರುತ್ತದೆ. ಟೋಲ್, ಪಾರ್ಕಿಂಗ್, ಚಾಲಕರ ಶುಲ್ಕ ಹೆಚ್ಚುವರಿ."]) : t([`Your plan has ≈ ${km} km over ${count}, from the city centre and back each day. Type your driver's rate to fill in transport. Tolls, parking and driver charges are extra.`,
        `మీ ప్లాన్‌లో ${days} రోజులకు ≈ ${km} కి.మీ. (ప్రతి రోజూ నగర మధ్య నుంచి వెళ్లి రావడం కలిపి). డ్రైవర్ రేటు రాస్తే ప్రయాణ ఖర్చు వస్తుంది. టోల్, పార్కింగ్, డ్రైవర్ ఛార్జీలు అదనం.`,
        `ನಿಮ್ಮ ಯೋಜನೆಯಲ್ಲಿ ${days} ದಿನಕ್ಕೆ ≈ ${km} ಕಿಮೀ (ಪ್ರತಿದಿನ ನಗರದ ಮಧ್ಯಭಾಗದಿಂದ ಹೋಗಿ ಬರುವುದು ಸೇರಿ). ಚಾಲಕರ ದರ ಬರೆದರೆ ಸಾರಿಗೆ ವೆಚ್ಚ ಬರುತ್ತದೆ. ಟೋಲ್, ಪಾರ್ಕಿಂಗ್, ಚಾಲಕರ ಶುಲ್ಕ ಹೆಚ್ಚುವರಿ.`])}</small></div>
    {tickets.length>0 && <div className="hyd-rate"><label>{t(["Children among them","వారిలో పిల్లలు","ಅವರಲ್ಲಿ ಮಕ್ಕಳು"])}
        <input type="number" min="0" max={values[0] || 0} inputMode="numeric" placeholder="0" value={children} onChange={e=>setChildren(e.target.value)}/></label>
      <button type="button" className="hyd-fill" disabled={ticketCost<=0} onClick={()=>setValues(values.map((v,j)=>j===5?String(ticketCost):v))}>
        {t(["Fill tickets","టికెట్లు నింపు","ಟಿಕೆಟ್ ತುಂಬಿ"])} · {money(ticketCost)}</button></div>}
    {tickets.length>0 && <small>{t(note)}</small>}
    <section aria-live="polite">{valid?<><strong>{money(total)}</strong> · {money(total/people)} {t(["per person","ఒక్కొక్కరికి","ತಲಾ"])}</>:
      t(["Use whole numbers and at least one traveller.","పూర్ణ సంఖ్యలు, కనీసం ఒక యాత్రికుడు అవసరం.","ಪೂರ್ಣ ಸಂಖ್ಯೆಗಳು ಮತ್ತು ಕನಿಷ್ಠ ಒಬ್ಬ ಪ್ರಯಾಣಿಕರು ಅಗತ್ಯ."])}</section>
    <button onClick={()=>{setValues(initial);setRate("");}}>{t(["Reset budget","బడ్జెట్ రీసెట్","ಬಜೆಟ್ ಮರುಹೊಂದಿಸಿ"])}</button>
  </details>;
}
