import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PublicPost } from "../components/PublicPost";
import { shareLink } from "../components/shareLink";
import { ooruSlug } from "../ooru";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { days, type Text } from "./hyderabadStops";
import { DayPhoto, RouteTools, Budget } from "./HyderabadTools";
import { FIRST, STEP, changeStay, clock, fromCentre, length, readStays, readTime, roadKm, schedule, typed } from "./hyderabadTime";
import { StopPhoto, PhotoCredits } from "./HyderabadPhotos";
import { VisitPanel, VisitButton, useVisits } from "./HyderabadVisits";
import "./hyderabad.css";

function Skyline() {
  return <svg className="hyd-art" viewBox="0 0 320 210" aria-hidden="true">
    <defs>
      <linearGradient id="hyd-sun" x2="0" y2="1"><stop stopColor="#ffe8a4"/><stop offset="1" stopColor="#ff9d64"/></linearGradient>
      <g id="hyd-tower" fill="currentColor">
        <path d="M-10 0h20L7-65h3v-5H7v-14h3v-5H7v-14h3v-5H6q8-8-6-20-14 12-6 20h-4v5h3v14h-3v5h3v14h-3v5h3Z"/>
        <path d="M0-125v-10" stroke="currentColor" strokeWidth="2"/>
        <path d="M-4-94h8m-8 18h8m-8 21h8" stroke="#ffc587" strokeWidth="4" strokeDasharray="2 2"/>
      </g>
    </defs>
    <circle cx="195" cy="107" r="93" fill="url(#hyd-sun)"/>
    <path d="M48 116q8-4 17 1 10-6 18-3m-9-23q8-3 13 1 7-5 13-3m164-63q6-2 11 2 6-5 12-3" fill="none" stroke="#ffe5b8" strokeWidth="2" strokeLinecap="round"/>
    <path fill="#bd6145" d="M74 200v-34h23v-12h19v-20q-6-14 17-25 23 11 17 25v20h80v-16h26v-8q-4-14 12-21 17 7 12 21v15h40v65H74Z"/>
    <g color="#753d39"><use href="#hyd-tower" transform="translate(169 179) scale(.88)"/><use href="#hyd-tower" transform="translate(227 179) scale(.88)"/></g>
    <g color="#143f40">
      <path fill="currentColor" fillRule="evenodd" d="M144 194V98h109v96Zm31 0v-31q0-19 23-34 23 15 23 34v31Z"/>
      <path d="M146 100h104m-103 22h103" stroke="#efaf71" strokeWidth="3"/>
      {Array.from({length:9},(_,n)=><path key={n} fill="#ffd497" d={`M${153+n*10.5} 116v-7q3-7 6 0v7Z`}/>)}
      <circle cx="198" cy="96" r="9" fill="#143f40"/><circle cx="198" cy="96" r="5" fill="#ffda9e"/>
      <use href="#hyd-tower" transform="translate(146 188) scale(1.12)"/><use href="#hyd-tower" transform="translate(251 188) scale(1.12)"/>
    </g>
    <path fill="#082f33" d="M0 210q28-18 65-19v-16h14v-14q-3-9 9-16 12 7 9 16v14h24v12h150v-24h15v-14h11v25h23v36Z"/>
    <path stroke="#eeb476" strokeWidth="3" strokeDasharray="4 8" d="M89 181h38m149 0h36"/>
  </svg>;
}

function CabCheck({t}:{t:(v:Text)=>string}) {
  const [limit,setLimit] = useState("");
  const [route,setRoute] = useState("");
  const diff = Math.round((Number(limit)-Number(route))*10)/10;
  return <details className="hyd-cab">
    <summary>{t(["Check cab kilometres","క్యాబ్ కిలోమీటర్లు చూడండి","ಕ್ಯಾಬ್ ಕಿಲೋಮೀಟರ್ ಪರಿಶೀಲಿಸಿ"])}</summary>
    <p>{t(["Include pickup, all stops and return. Confirm tolls, parking and overtime with your driver.",
      "పికప్, అన్ని స్టాప్‌లు, తిరుగు ప్రయాణం కలపండి. టోల్, పార్కింగ్, అదనపు సమయం గురించి డ్రైవర్‌ను అడగండి.",
      "ಪಿಕಪ್, ಎಲ್ಲ ನಿಲ್ದಾಣ ಮತ್ತು ವಾಪಸಿನ ದೂರ ಸೇರಿಸಿ. ಟೋಲ್, ಪಾರ್ಕಿಂಗ್ ಮತ್ತು ಹೆಚ್ಚುವರಿ ಸಮಯದ ದರ ಕೇಳಿ."])}</p>
    <div>{[limit,route].map((v,n)=><label key={n}>{n ? t(["Round trip (km)","మొత్తం (కి.మీ)","ಒಟ್ಟು (ಕಿಮೀ)"]) : t(["Included (km)","ప్యాకేజీ (కి.మీ)","ಪ್ಯಾಕೇಜ್ (ಕಿಮೀ)"])}
      <input type="number" inputMode="decimal" min="0" step="any" value={v} onChange={e=>(n?setRoute:setLimit)(e.target.value)}/></label>)}</div>
    <output>{Number(limit)>0 && Number(route)>0 && Number.isFinite(diff) &&
      (diff<0 ? t([`${-diff} km over the limit`,`${-diff} కి.మీ అదనం`,`${-diff} ಕಿಮೀ ಹೆಚ್ಚು`]) :
        t([`${diff} km remaining`,`${diff} కి.మీ మిగిలాయి`,`${diff} ಕಿಮೀ ಉಳಿದಿದೆ`]))}</output>
  </details>;
}

const periods: Text[] = [["Morning","ఉదయం","ಬೆಳಿಗ್ಗೆ"],["Afternoon","మధ్యాహ్నం","ಮಧ್ಯಾಹ್ನ"],["Evening","సాయంత్రం","ಸಂಜೆ"],["Night","రాత్రి","ರಾತ್ರಿ"]];
const rupees = (n:number) => n.toLocaleString("en-IN");
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function validDate(value:string) {
  const date = new Date(value+"T00:00:00Z");
  return datePattern.test(value) && Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : "";
}

export default function Hyderabad() {
  const {lang,locale} = useLang();
  const t = (v:Text) => v[lang==="te"?1:lang==="kn"?2:0];
  const [params,setParams] = useSearchParams();
  const city = t(["Hyderabad","హైదరాబాద్","ಹೈದರಾಬಾದ್"]);
  useTitle(city + " · " + t(["4-day trip","4 రోజుల యాత్ర","4 ದಿನಗಳ ಪ್ರವಾಸ"]));
  const idx = Math.max(0,days.findIndex((_,i)=>String(i+1)===params.get("day")));
  const start = validDate(params.get("start") ?? "");
  const visits = useVisits(start);
  const date = (i:number) => start ? new Date(Date.parse(start+"T00:00:00Z")+i*86400000) : null;
  const stamp = (i:number) => date(i)?.toLocaleDateString(locale,{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}) ?? "";
  const label = (i:number) => t([`Day ${i+1}`,`${i+1}వ రోజు`,`ದಿನ ${i+1}`]);
  const stops = days.flatMap(d=>d.stops);
  const raw = params.get("plan") ?? "";
  const defaults = stops.map(s=>s.optional?"0":"1").join("");
  const savedPlan = raw.length===stops.length && /^[01]+$/.test(raw) && days.every(d=>d.stops.some(s=>raw[stops.indexOf(s)]==="1")) ? raw : defaults;
  // Keep controlled inputs responsive while the router transitions to the new URL.
  const [plan,setPlan] = useState(savedPlan);
  useEffect(() => setPlan(savedPlan), [savedPlan]);
  const active = (s:typeof stops[number])=>plan[stops.indexOf(s)]==="1";
  const first = readTime(params.get("at")) ?? FIRST;
  const stays = readStays(params.get("stay"),stops);
  const stayParam = params.get("stay") && Object.keys(stays).length ? Object.entries(stays).map(([i,m])=>i+"."+m).join("-") : "";
  const stay = (s:typeof stops[number]) => stays[stops.indexOf(s)] ?? s.stay;
  const url = new URLSearchParams({trip:"hyderabad",day:String(idx+1),plan});
  if(start) url.set("start",start);
  if(first!==FIRST) url.set("at",typed(first));
  if(stayParam) url.set("stay",stayParam);
  const change = (key:string,value:string) => {
    if (key==="plan") setPlan(value || defaults);
    const next = new URLSearchParams(url);
    if(value) next.set(key,value); else next.delete(key);
    if(params.has("lang")) next.set("lang",lang);
    setParams(next,{replace:true,preventScrollReset:true});
  };
  const reset = () => {
    setPlan(defaults);
    const next = new URLSearchParams(url);
    for(const key of ["plan","stay","at"]) next.delete(key);
    if(params.has("lang")) next.set("lang",lang);
    setParams(next,{replace:true,preventScrollReset:true});
    setEditing(false);
  };
  const day = days[idx];
  const [swipe,setSwipe] = useState<[number,number]>();
  const chooseDay = (i:number) => {
    if (!days[i]) return;
    change("day",String(i+1));
    setEditing(false);
  };
  const [editing,setEditing] = useState(false);
  const selected = day.stops.filter(active);
  const closed = t(["Closed on Fridays","శుక్రవారం మూసివేత","ಶುಕ್ರವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"]);
  const friday = (i:number) => date(i)?.getUTCDay()===5;
  const isShut = (s:typeof stops[number],i:number) => !!s.fridayClosed && friday(i);
  // A place that is shut that day takes no time; the rest of the day closes up around it.
  const dayLegs = (i:number) => schedule(days[i].stops.filter(s=>active(s) && !isShut(s,i)),first,stay);
  const legs = dayLegs(idx);
  const tripKm = Math.round(days.reduce((sum,_,i)=>{const d=dayLegs(i); return sum+(d.length?fromCentre(d).km:0);},0));
  const isToday = !!start && date(idx)?.toISOString().slice(0,10)===new Date(Date.now()+330*60000).toISOString().slice(0,10); // India's date
  // A public post always starts with the default guide, never the active family's choices.
  const caption = [
    t(["Four days in Hyderabad","హైదరాబాద్‌లో నాలుగు రోజులు","ಹೈದರಾಬಾದ್‌ನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"]),
    ...days.map((d,i)=>label(i)+" · "+t(d.title)),
    t(["Pick your stops and plan your family budget.","ప్రదేశాలు ఎంచుకుని కుటుంబ బడ్జెట్ ప్లాన్ చేయండి.","ಸ್ಥಳಗಳನ್ನು ಆರಿಸಿ ಕುಟುಂಬದ ಬಜೆಟ್ ಯೋಜಿಸಿ."]),
    shareLink("/journey/hyderabad",lang)
  ].join("\n");
  const message = ["*"+city+"*",...days.map((d,i)=>[
    "*"+label(i)+" "+stamp(i)+" · "+t(d.title)+"*",
    ...d.stops.filter(active).map(s=>{
      const leg = dayLegs(i).find(l=>l.stop===s);
      return "• "+(leg?clock(leg.from)+" · ":"")+t(s.name)+(leg?"":" — "+closed);
    })
  ].join("\n"))].join("\n\n");
  const visitPanel = <VisitPanel key={idx+":"+start+":"+plan} friday={friday(idx)} stops={selected} visits={visits} t={t}/>;
  const link = (place:typeof stops[number])=>encodeURIComponent(place.query ?? place.name[0]+", Hyderabad, Telangana");

  return <div className="wrap hyd">
    <Link className="hyd-back" to="/journey">← {t(["Journey planner","ప్రయాణ ప్రణాళిక","ಪ್ರಯಾಣ ಯೋಜನೆ"])}</Link>
    <section className="hyd-hero">
      <Skyline/>
      <div><span>{t(["4 DAYS  /  CITY GUIDE","4 రోజులు  /  నగర గైడ్","4 ದಿನಗಳು  /  ನಗರ ಮಾರ್ಗದರ್ಶಿ"])}</span>
        <h1>{city}</h1>
        <div className="hyd-when">
          <label>{t(["Start date","ప్రారంభ తేదీ","ಆರಂಭದ ದಿನಾಂಕ"])}
            <input type="date" value={start} onChange={e=>change("start",validDate(e.target.value))}/></label>
          <label>{t(["At the first stop by","మొదటి స్టాప్‌కు","ಮೊದಲ ನಿಲ್ದಾಣಕ್ಕೆ"])}
            <input type="time" step={900} value={typed(first)} onChange={e=>{const at=readTime(e.target.value); if(at!==null) change("at",at===FIRST?"":typed(at));}}/></label>
        </div>
      </div>
    </section>
    <nav className="hyd-days" aria-label={city}>
      {days.map((d,i)=><button key={i} aria-pressed={idx===i} onClick={()=>chooseDay(i)}>
        <b>{label(i)}</b>{t(d.short)}{start && <small>{stamp(i)}</small>}
      </button>)}
    </nav>
    <section className="hyd-board"
      onTouchStart={e=>{const point=e.touches[0];setSwipe(e.touches.length===1 && !(e.target as Element).closest("button,input,a,summary,.hyd-map") ? [point.clientX,point.clientY] : undefined);}}
      onTouchEnd={e=>{
        if (!swipe || editing || e.touches.length) return;
        const dx=e.changedTouches[0].clientX-swipe[0], dy=e.changedTouches[0].clientY-swipe[1];
        if (Math.abs(dx)>70 && Math.abs(dx)>2*Math.abs(dy)) chooseDay(idx+(dx<0?1:-1));
        setSwipe(undefined);
      }}>
      <DayPhoto index={idx} title={t(day.stops[idx===1?1:0].name)} heading={t(day.title)}
        eyebrow={label(idx)+(start?" · "+stamp(idx):"")} t={t}/>
      <p>{t(day.tip)}</p>
      {!editing && isToday && visitPanel}
      {!editing && legs.length>0 && <RouteTools legs={legs} t={t}/>}
      <div className="hyd-top"><h3>{editing?t(["Pick your stops","స్టాప్‌లు ఎంచుకోండి","ನಿಲ್ದಾಣ ಆರಿಸಿ"]):t(["Your day","మీ రోజు","ನಿಮ್ಮ ದಿನ"])}</h3>
        <button aria-pressed={editing} onClick={()=>setEditing(!editing)}>{editing?t(["Done","పూర్తి","ಮುಗಿದಿದೆ"]):t(["Edit stops","మార్చండి","ಬದಲಿಸಿ"])}</button></div>
      {editing ? <ol className="hyd-list hyd-pick">{day.stops.map(s=>{
        const index=stops.indexOf(s);
        return <li key={index}><label>
          <input type="checkbox" aria-label={t(s.name)} checked={active(s)} disabled={active(s)&&selected.length===1}
            onChange={()=>change("plan",plan.slice(0,index)+(active(s)?"0":"1")+plan.slice(index+1))}/>
          <StopPhoto stop={s} small/>
          <span><small>{t(periods[s.period])}</small><strong>{t(s.name)}</strong></span></label></li>;
      })}</ol> : <ol className="hyd-list">{selected.map((s,n)=>{
        const leg = legs.find(l=>l.stop===s);
        const index = stops.indexOf(s);
        const prev = leg ? legs[legs.indexOf(leg)-1]?.stop : undefined;
        const map = prev ? "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin="+link(prev)+"&destination="+link(s)
          : "https://www.google.com/maps/search/?api=1&query="+link(s);
        return <li key={index}>
          {leg && leg.drive>0 && <span className="hyd-time">🚗 ≈ {leg.drive} {t(["min from previous stop","నిమి మునుపటి స్టాప్ నుంచి","ನಿಮಿಷ ಹಿಂದಿನ ನಿಲ್ದಾಣದಿಂದ"])}
            {prev && roadKm(prev,s)>=1 && <> · {Math.round(roadKm(prev,s))} {t(["km","కి.మీ","ಕಿಮೀ"])}</>}</span>}
          {leg && leg.free>=30 && <button className="hyd-free" onClick={()=>setEditing(true)}>
            ☕ {t([`${length(leg.free,t)} free for a meal or rest`,`${length(leg.free,t)} ఖాళీ: భోజనం లేదా విశ్రాంతి`,`${length(leg.free,t)} ಬಿಡುವು: ಊಟ ಅಥವಾ ವಿಶ್ರಾಂತಿ`])}
            {day.stops.some(o=>!active(o)) && <b>{t(["Add a stop","స్టాప్ కలపండి","ನಿಲ್ದಾಣ ಸೇರಿಸಿ"])}</b>}</button>}
          <article className="hyd-card" data-done={visits.has(s)}>
            <StopPhoto stop={s}/>
            <div className="hyd-info">
              <small>{leg ? clock(leg.from)+" – "+clock(leg.to) : t(periods[s.period])}</small>
              <strong>{n+1}. {t(s.name)}</strong>
              {!leg && <em>{closed}</em>}
              {s.note && <p>{t(s.note)}</p>}
            </div>
            {s.hours && <div className="hyd-open" data-late={leg?.late}>
              <a href={s.hoursFrom} target="_blank" rel="noreferrer">{leg?.late ? "⚠ " : "🕘 "}{t(["Open","తెరిచే వేళలు","ತೆರೆದಿರುವ ಸಮಯ"])} {s.hours.map(h=>clock(h[0])+" – "+clock(h[1])).join(", ")} ↗</a>
              {leg?.late && <b>{t(["Your visit runs past this. Come earlier or stay less.","మీ సందర్శన ఈ సమయం దాటుతోంది. ముందుగా రండి లేదా తక్కువసేపు ఉండండి.","ನಿಮ್ಮ ಭೇಟಿ ಈ ಸಮಯ ಮೀರುತ್ತದೆ. ಬೇಗ ಬನ್ನಿ ಅಥವಾ ಕಡಿಮೆ ಸಮಯ ಇರಿ."])}</b>}
            </div>}
            {s.source && <a className="hyd-info-link" href={s.source} target="_blank" rel="noreferrer">🎟️ {s.ticket
              ? t([`Adult ₹${rupees(s.ticket.adult)} · child ₹${rupees(s.ticket.child)}`,`పెద్దలు ₹${rupees(s.ticket.adult)} · పిల్లలు ₹${rupees(s.ticket.child)}`,`ವಯಸ್ಕರು ₹${rupees(s.ticket.adult)} · ಮಕ್ಕಳು ₹${rupees(s.ticket.child)}`])
                +(s.ticket.onwards?" "+t(["onwards","నుంచి","ರಿಂದ"]):"")
              : t(["Visitor info","సందర్శన వివరాలు","ಭೇಟಿ ಮಾಹಿತಿ"])} ↗</a>}
            <div className="hyd-acts">
              {leg && <div className="hyd-stay" role="group" aria-label={t(["Time here","ఇక్కడ సమయం","ಇಲ್ಲಿನ ಸಮಯ"])+" · "+t(s.name)}>
                <button aria-label={t(["Less time","తక్కువ సమయం","ಕಡಿಮೆ ಸಮಯ"])+" · "+t(s.name)} disabled={leg.stay<=STEP} onClick={()=>change("stay",changeStay(stays,index,stops,-STEP))}>−</button>
                <span aria-live="polite">{length(leg.stay,t)}</span>
                <button aria-label={t(["More time","ఎక్కువ సమయం","ಹೆಚ್ಚು ಸಮಯ"])+" · "+t(s.name)} disabled={leg.stay>=600} onClick={()=>change("stay",changeStay(stays,index,stops,STEP))}>+</button>
              </div>}
              <VisitButton stop={s} visits={visits} t={t}/>
              <a href={map} target="_blank" rel="noreferrer" title={t(["Map","మ్యాప్","ನಕ್ಷೆ"])} aria-label={t(s.name)+" · Maps"}>📍</a>
            </div>
          </article>
        </li>;
      })}</ol>}
      {!editing && <small className="hyd-note">{t(["Time at each stop is our suggestion: use − and + to change it. Opening hours are from the Hyderabad district website and ticket prices from each place's own site, read on 26 December 2026. Check before you go.",
        "ప్రతి స్టాప్‌లో సమయం మా సూచన మాత్రమే: − మరియు + తో మార్చండి. తెరిచే వేళలు హైదరాబాద్ జిల్లా వెబ్‌సైట్ నుంచి, టికెట్ ధరలు ఆయా ప్రదేశాల సొంత సైట్ల నుంచి, 26 డిసెంబర్ 2026న చూశాం. వెళ్లే ముందు నిర్ధారించుకోండి.",
        "ಪ್ರತಿ ನಿಲ್ದಾಣದ ಸಮಯ ನಮ್ಮ ಸಲಹೆ ಮಾತ್ರ: − ಮತ್ತು + ಬಳಸಿ ಬದಲಿಸಿ. ತೆರೆದಿರುವ ಸಮಯ ಹೈದರಾಬಾದ್ ಜಿಲ್ಲಾ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ, ಟಿಕೆಟ್ ದರ ಆಯಾ ಸ್ಥಳದ ಸ್ವಂತ ಸೈಟ್‌ನಿಂದ, 26 ಡಿಸೆಂಬರ್ 2026ರಂದು ನೋಡಿದ್ದು. ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."])}</small>}
      {!editing && !isToday && visitPanel}
      {idx===2 && <CabCheck t={t}/>}
      <Budget t={t} km={tripKm} tickets={stops.filter(active).flatMap(s=>s.ticket ?? [])}/>
      <div className="hyd-foot"><ShareButton card="trip" text={message} path={"/journey/hyderabad?"+url.toString()}/>
        <button onClick={reset}>{t(["Reset stops","మళ్లీ మొదటిలా","ಮರುಹೊಂದಿಸಿ"])}</button></div>
      <PhotoCredits t={t}/>
      <PublicPost caption={caption} card="trip" image={`/api/brand/${ooruSlug()}/share.png?card=hyderabad&lang=${lang}`}/>
    </section>
  </div>;
}
