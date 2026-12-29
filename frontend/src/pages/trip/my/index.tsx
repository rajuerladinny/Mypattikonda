import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { request } from "../../../api";
import { ShareButton } from "../../../components/Share";
import { useLang } from "../../../i18n";
import { useOoru, type Ooru } from "../../../ooru";
import { useTitle } from "../../../util";
import { Budget, MapPanel } from "../Tools";
import { StopPhoto } from "../Photos";
import { STEP, clock, length, readTime, typed } from "../time";
import type { Stop, Text } from "../types";
import { Picker } from "./Picker";
import { MAX_DAYS, MAX_STOPS, OWN, NAME_LENGTH, clocks, decode, encode, hasStops, isShut, keepTrips, newTrip, openOn, readTrips, realDate, tidy,
  type Item, type MyDay, type MyLeg, type MyTrip } from "./plan";
import { LATE_HOME, canSort, goodOrder, tooLong } from "./order";
import { PrintPlan } from "./PrintPlan";
import { readyTrips } from "./ready";
import { CITY_SPOTS, cityTwin, townSpots, type ApiPlace, type PhotoSpot } from "./spots";
import "../trip.css";
import "./my.css";

const art = <svg className="hyd-art" viewBox="0 0 320 210" aria-hidden="true">
  <defs><linearGradient id="my-sun" x2="0" y2="1"><stop stopColor="#ffe8a4"/><stop offset="1" stopColor="#ff9d64"/></linearGradient></defs>
  <circle cx="190" cy="104" r="88" fill="url(#my-sun)"/>
  <path d="M112 62q8-4 17 1 10-6 18-3m92-20q8-3 13 1 7-5 13-3" fill="none" stroke="#ffe5b8" strokeWidth="2" strokeLinecap="round"/>
  <path fill="#bd6145" d="M40 170q30-62 66-56 30-34 62-10 30-30 70-4 40-8 82 70Z"/>
  <path d="M0 210q36-46 92-50h228v50Z" fill="#0c3324"/>
  <path d="M176 160h22l38 50h-96Z" fill="#23474a"/><path d="M187 166v8m0 8v9m0 8v11" stroke="#ffe8a4" strokeWidth="3"/>
  <g fill="#fff3dc"><path d="M124 150c0-14 22-14 22 0 0 9-11 21-11 21s-11-12-11-21Z"/><path d="M240 140c0-16 26-16 26 0 0 11-13 25-13 25s-13-14-13-25Z"/></g>
  <circle cx="135" cy="149" r="4" fill="#994822"/><circle cx="253" cy="139" r="5" fill="#994822"/>
</svg>;

/** A family's own trip: places from the city trips and every town's list, and stops they type. */
export default function MyTripPage() {
  const { lang, locale } = useLang();
  const t = (v:Text) => v[lang==="te"?1:lang==="kn"?2:0];
  const { town, towns: every } = useOoru();
  // From a city in the north, a day that starts in Andhra Pradesh makes no sense.
  const towns = town.second_lang === "hi" ? every.filter(x => x.second_lang === "hi") : every;
  const { hash } = useLocation();
  const navigate = useNavigate();
  useTitle(t(["My own trip","నా సొంత యాత్ర","ನನ್ನ ಸ್ವಂತ ಪ್ರವಾಸ"]));

  const [trips,setTrips] = useState(readTrips);
  const [mine,setMine] = useState<MyTrip>(()=>trips[0] ?? newTrip(town.slug));
  const [refused,setRefused] = useState(false);
  const sent = useMemo(()=>hash.length>1 ? decode(hash.slice(1)) : null,[hash]);
  const trip = sent ?? mine;
  const [at,setAt] = useState(0);
  const idx = Math.min(at,trip.days.length-1);
  const [picking,setPicking] = useState(false);
  const [ordering,setOrdering] = useState(false);
  const [map,setMap] = useState(false);
  const [ordered,setOrdered] = useState<{text:string;before?:Item[];after:Item[]}|null>(null);
  const [came,setCame] = useState("");
  useEffect(()=>{setAt(0);setPicking(false);setOrdering(false);setOrdered(null);setCame("");},[trip.key]);

  const store = (list:MyTrip[]) => { setTrips(list); setRefused(!keepTrips(list)); };
  const change = (part:Partial<MyTrip>) => {
    const next = {...mine,...part};
    setMine(next);
    store(hasStops(next) ? trips.some(x=>x.key===next.key) ? trips.map(x=>x.key===next.key?next:x) : [next,...trips] : trips.filter(x=>x.key!==next.key));
  };
  const changeDay = (part:Partial<MyDay>) => change({days:mine.days.map((d,i)=>i===idx?{...d,...part}:d)});
  const changeItem = (n:number,part:Partial<Item>) => changeDay({items:mine.days[idx].items.map((x,i)=>i===n?{...x,...part}:x)});
  const setDays = (count:number) => {
    const days = mine.days.slice(0,count);
    while(days.length<count) days.push({items:[]});
    // Fewer days: the stops of the days taken away move to the last one, so nothing is lost.
    const left = mine.days.slice(count).flatMap(d=>d.items);
    if(left.length) days[count-1] = {...days[count-1],items:[...days[count-1].items,...left]};
    change({days});
    setAt(Math.min(idx,count-1));
  };

  const list = useQuery({queryKey:["trip-places"],queryFn:()=>request<ApiPlace[]>("/trip-places"),staleTime:10*60_000});
  const spots = useMemo<PhotoSpot[]>(()=>[...CITY_SPOTS,...townSpots(list.data ?? [])],[list.data]);
  const byId = useMemo(()=>new Map(spots.map(s=>[s.id,s])),[spots]);
  const spotOf = (item:Item):PhotoSpot => byId.get(item.id) ?? {id:item.id,icon:"📌",stay:60,group:OWN,region:"",
    name:item.id===OWN ? [item.name!,item.name!,item.name!] : list.isLoading ? ["Loading…","లోడ్ అవుతోంది…","ಲೋಡ್ ಆಗುತ್ತಿದೆ…"]
    : list.isError ? ["This place didn't load","ఈ ప్రదేశం లోడ్ కాలేదు","ಈ ಸ್ಥಳ ಲೋಡ್ ಆಗಲಿಲ್ಲ"] : ["Place not on our list now","ఇప్పుడు మా జాబితాలో లేని ప్రదేశం","ಈಗ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲದ ಸ್ಥಳ"]};
  const home = towns.find(x=>x.slug===trip.from) ?? (town.slug===trip.from ? town : undefined);
  const homeName = home ? lang==="en" || (lang!==home.second_lang) ? home.name_en : home.name_te || home.name_en : trip.from;
  const homePoint = home?.latitude!=null && home.longitude!=null ? [home.latitude,home.longitude] as [number,number] : undefined;
  const days = clocks(trip,homePoint,spotOf);
  const day = days[idx], items = trip.days[idx].items;
  const date = (i:number) => trip.start ? new Date(Date.parse(trip.start+"T00:00:00Z")+i*86400000) : null;
  const stamp = (i:number) => date(i)?.toLocaleDateString(locale,{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}) ?? "";
  const label = (i:number) => t([`Day ${i+1}`,`${i+1}వ రోజు`,`ದಿನ ${i+1}`]);
  const title = trip.title.trim() || t(["My trip","నా యాత్ర","ನನ್ನ ಪ್ರವಾಸ"]);
  const km = (n:number) => Math.round(n)+"\u00a0"+t(["km","కి.మీ","ಕಿಮೀ"]);
  const time = (n:number) => clock(n)+(n>=1440?" "+t(["(next day)","(మరుసటి రోజు)","(ಮರುದಿನ)"]):"");
  const closedText = t(["Closed that day","ఆ రోజు మూసివేత","ಆ ದಿನ ಮುಚ್ಚಿರುತ್ತದೆ"]);
  const start = day.startsAt==="home" ? homeName : t(day.near!);
  const mapped = day.legs.filter(l=>l.spot.point && !l.shut);
  const total = Math.round(days.reduce((sum,d)=>sum+d.km,0));
  const guessed = days.some(d=>d.legs.some(l=>l.guessed) || d.back?.guessed);
  const missing = trip.days.some(d=>d.items.some(i=>i.id!==OWN && !byId.has(i.id)));
  const search = (l:MyLeg) => encodeURIComponent(l.spot.query ?? l.spot.name[0]+l.spot.region);

  const add = (item:Item) => {
    if(items.length<MAX_STOPS) changeDay({items:[...items,item]});
  };
  // "Add to my trip" on a place's own page brings its name in the address. It goes on the last day in use that has room.
  const [params] = useSearchParams();
  const wanted = params.get("add");
  useEffect(()=>{
    if(!wanted || sent || list.isLoading) return;
    const place = list.data?.find(p=>p.slug===wanted);
    const spot = place && (cityTwin(place) ?? byId.get("p-"+wanted));
    const name = spot ? t(spot.name) : "";
    const there = spot ? mine.days.findIndex(d=>d.items.some(i=>i.id===spot.id)) : -1;
    const room = mine.days.map((d,i)=>({i,n:d.items.length})).filter(d=>d.n<MAX_STOPS);
    const target = room.filter(d=>d.n>0).at(-1) ?? room[0];
    if(!spot) setCame(t(["We couldn't add that place. Choose it from the list below.","ఆ ప్రదేశాన్ని చేర్చలేకపోయాం. కింద జాబితా నుంచి ఎంచుకోండి.","ಆ ಸ್ಥಳವನ್ನು ಸೇರಿಸಲಾಗಲಿಲ್ಲ. ಕೆಳಗಿನ ಪಟ್ಟಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ."]));
    else if(there>=0) { setAt(there); setCame(t([`${name} is already in this trip.`,`${name} ఇప్పటికే ఈ యాత్రలో ఉంది.`,`${name} ಈಗಾಗಲೇ ಈ ಪ್ರವಾಸದಲ್ಲಿದೆ.`])); }
    else if(!target) setCame(t(["Every day of this trip is full. Add a day or take out a stop.","ఈ యాత్రలో అన్ని రోజులూ నిండాయి. ఒక రోజు పెంచండి లేదా ఒక స్టాప్ తీసేయండి.","ಈ ಪ್ರವಾಸದ ಎಲ್ಲಾ ದಿನಗಳು ತುಂಬಿವೆ. ಒಂದು ದಿನ ಸೇರಿಸಿ ಅಥವಾ ಒಂದು ನಿಲ್ದಾಣ ತೆಗೆಯಿರಿ."]));
    else {
      change({days:mine.days.map((d,i)=>i===target.i?{...d,items:[...d.items,{id:spot.id,stay:spot.stay}]}:d)});
      setAt(target.i);
      setCame(t([`${name} is added to your trip.`,`${name} మీ యాత్రకు చేర్చాం.`,`${name} ನಿಮ್ಮ ಪ್ರವಾಸಕ್ಕೆ ಸೇರಿಸಲಾಗಿದೆ.`]));
    }
    navigate("/trips/my",{replace:true}); // so a reload doesn't add it again
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each address, when the list has come
  },[wanted,list.isLoading]);
  const move = (from:number,to:number) => {
    const next = [...items]; const [one] = next.splice(from,1); next.splice(to,0,one); changeDay({items:next});
  };
  const toDay = (n:number,target:number) => change({days:mine.days.map((d,i)=>i===idx ? {...d,items:d.items.filter((_,x)=>x!==n)}
    : i===target ? {...d,items:[...d.items,items[n]]} : d)});
  const tidyUp = () => {
    const better = goodOrder(mine,idx,homePoint,spotOf);
    if(!better) { setOrdered({text:t(["This is already a good order.","ఇప్పటికే మంచి క్రమంలో ఉంది.","ಈಗಾಗಲೇ ಒಳ್ಳೆಯ ಕ್ರಮದಲ್ಲಿದೆ."]),after:items}); return; }
    changeDay({items:better.items});
    setOrdered({before:items,after:better.items,text:better.fits
      ? t(["Changed the order to fit more opening hours.","తెరిచే వేళలకు సరిపోయేలా క్రమం మార్చాం.","ತೆರೆಯುವ ಸಮಯಕ್ಕೆ ಹೊಂದುವಂತೆ ಕ್ರಮ ಬದಲಿಸಿದ್ದೇವೆ."])
      : t([`Changed the order. Saves about ${length(better.saved,t)}.`,`క్రమం మార్చాం. సుమారు ${length(better.saved,t)} ఆదా.`,`ಕ್ರಮ ಬದಲಿಸಿದ್ದೇವೆ. ಸುಮಾರು ${length(better.saved,t)} ಉಳಿತಾಯ.`])});
  };
  const canOrder = !sent && canSort(mine,idx,spotOf);
  const weekdayOf = (i:number) => date(i)?.getUTCDay();
  const openDay = (item:Item) => trip.days.findIndex((d,i)=>i!==idx && d.items.length<MAX_STOPS && !isShut(spotOf(item),weekdayOf(i)));
  // Too much for one day: its last stop goes to the start of the next one, which is added when there is none.
  const canPass = items.length>1 && (idx<trip.days.length-1 ? trip.days[idx+1].items.length<MAX_STOPS : trip.days.length<MAX_DAYS);
  const passOn = () => {
    const list = idx<mine.days.length-1 ? mine.days : [...mine.days,{items:[]}];
    change({days:list.map((d,i)=>i===idx ? {...d,items:items.slice(0,-1),back:undefined} : i===idx+1 ? {...d,items:[{...items.at(-1)!,drive:undefined},...d.items]} : d)});
  };
  const longDay = (d:typeof day) => d.end>LATE_HOME
    ? t([`This day ends at about ${time(d.end)}. Stay less, take out a stop, or use another day.`,`ఈ రోజు సుమారు ${time(d.end)}కు ముగుస్తుంది. తక్కువసేపు ఉండండి, ఒక స్టాప్ తీసేయండి, లేదా మరో రోజు వాడండి.`,`ಈ ದಿನ ಸುಮಾರು ${time(d.end)}ಕ್ಕೆ ಮುಗಿಯುತ್ತದೆ. ಕಡಿಮೆ ಸಮಯ ಇರಿ, ಒಂದು ನಿಲ್ದಾಣ ತೆಗೆಯಿರಿ, ಅಥವಾ ಇನ್ನೊಂದು ದಿನ ಬಳಸಿ.`])
    : t([`About ${length(d.drive,t)} of driving in one day. Think of a second driver, or use another day.`,`ఒకే రోజు సుమారు ${length(d.drive,t)} డ్రైవింగ్. ఇంకో డ్రైవర్ ఉంటే మంచిది, లేదా మరో రోజు వాడండి.`,`ಒಂದೇ ದಿನ ಸುಮಾರು ${length(d.drive,t)} ಚಾಲನೆ. ಇನ್ನೊಬ್ಬ ಚಾಲಕರಿದ್ದರೆ ಒಳ್ಳೆಯದು, ಅಥವಾ ಇನ್ನೊಂದು ದಿನ ಬಳಸಿ.`]);
  const settled = !(missing && (list.isLoading || list.isError)); // no warnings from places still loading
  const warned = (d:typeof day) => settled && (d.legs.some(l=>l.shut || l.late) || tooLong(d));
  const ready = !sent && !hasStops(mine) ? readyTrips(mine.from,home && !towns.includes(home)?[...towns,home]:towns,byId) : [];
  const fresh = () => { setMine(newTrip(town.slug)); };
  const saveSent = () => {
    if(!sent) return;
    setMine(sent); store([sent,...trips]);
    navigate("/trips/my",{replace:true});
  };
  const remove = () => {
    if(!window.confirm(t([`Delete "${title}" from this phone?`,`"${title}" ఈ ఫోన్ నుంచి తొలగించాలా?`,`"${title}" ಅನ್ನು ಈ ಫೋನ್‌ನಿಂದ ಅಳಿಸಬೇಕೇ?`]))) return;
    const rest = trips.filter(x=>x.key!==mine.key);
    store(rest); setMine(rest[0] ?? newTrip(town.slug));
  };

  const message = ["🧳 *"+title+"*",...days.map((d,i)=>trip.days[i].items.length ? ["*"+label(i)+(trip.start?" · "+stamp(i):"")+"*",
    ...d.legs.map(l=>"• "+(l.shut?"":clock(l.from)+" · ")+t(l.spot.name)+(l.shut?" — "+closedText:"")),
    ...(d.back ? ["🏠 ≈ "+time(d.end)] : [])].join("\n") : "").filter(Boolean)].join("\n\n");

  // How long a drive takes that we can't work out, because one end isn't on our map.
  const driveBox = (name:string,value:number,onChange:(v:number)=>void) => <span className="hyd-stay" role="group" aria-label={name}>
    <button aria-label={t(["Less","తక్కువ","ಕಡಿಮೆ"])+" · "+name} disabled={value<=5} onClick={()=>onChange(Math.max(5,value-(value>60?15:5)))}>−</button>
    <span aria-live="polite">{length(value,t)}</span>
    <button aria-label={t(["More","ఎక్కువ","ಹೆಚ್ಚು"])+" · "+name} disabled={value>=720} onClick={()=>onChange(Math.min(720,value+(value>=60?15:5)))}>+</button></span>;
  const driveIs = t(["How long is this drive?","ఈ ప్రయాణం ఎంతసేపు?","ಈ ಪ್ರಯಾಣ ಎಷ್ಟು ಹೊತ್ತು?"]);

  return <div className="wrap hyd my-trip">
    <Link className="hyd-back" to="/trips">← {t(["All family trips","అన్ని కుటుంబ యాత్రలు","ಎಲ್ಲಾ ಕುಟುಂಬ ಪ್ರವಾಸಗಳು"])}</Link>
    {sent && <section className="my-sent" aria-label={t(["Shared trip","పంపిన యాత్ర","ಹಂಚಿದ ಪ್ರವಾಸ"])}>
      <p><strong>{t(["Someone shared this trip with you.","ఈ యాత్రను మీకు పంపారు.","ಈ ಪ್ರವಾಸವನ್ನು ನಿಮಗೆ ಹಂಚಿದ್ದಾರೆ."])}</strong> {t(["Save a copy to change it. Your own trips stay as they are.",
        "మార్చాలంటే కాపీ సేవ్ చేసుకోండి. మీ సొంత యాత్రలు అలాగే ఉంటాయి.","ಬದಲಿಸಲು ಪ್ರತಿ ಉಳಿಸಿಕೊಳ್ಳಿ. ನಿಮ್ಮ ಸ್ವಂತ ಪ್ರವಾಸಗಳು ಹಾಗೆಯೇ ಇರುತ್ತವೆ."])}</p>
      <div><button className="my-main" onClick={saveSent}>{t(["Save my copy","నా కాపీ సేవ్ చేయి","ನನ್ನ ಪ್ರತಿ ಉಳಿಸಿ"])}</button>
        <Link to="/trips/my">{t(["My trips","నా యాత్రలు","ನನ್ನ ಪ್ರವಾಸಗಳು"])}</Link></div>
    </section>}
    {!sent && hash.length>1 && <p className="my-sent" role="alert">{t(["This link has no trip we can read. Ask for it again, or make your own below.",
      "ఈ లింక్‌లోని యాత్రను చదవలేకపోయాం. మళ్లీ పంపమనండి, లేదా కింద మీ సొంతది చేయండి.","ಈ ಲಿಂಕ್‌ನಲ್ಲಿನ ಪ್ರವಾಸ ಓದಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಕೇಳಿ, ಅಥವಾ ಕೆಳಗೆ ನಿಮ್ಮದೇ ಮಾಡಿ."])}</p>}
    <p className={came && !sent ? "my-came" : undefined} role="status">{!sent && came}</p>
    <section className="hyd-hero">
      {art}
      <div><span>{t(["MY OWN TRIP","నా సొంత యాత్ర","ನನ್ನ ಸ್ವಂತ ಪ್ರವಾಸ"])}</span>
        <h1>{title}</h1>
        {sent ? <p className="my-facts">{t(["From","బయలుదేరేది","ಹೊರಡುವುದು"])}: {homeName} · {clock(trip.at)}{trip.start?" · "+stamp(0):""}</p> : <div className="hyd-when my-when">
          <label className="my-wide">{t(["Trip name","యాత్ర పేరు","ಪ್ರವಾಸದ ಹೆಸರು"])}
            <input type="text" maxLength={NAME_LENGTH} value={trip.title} placeholder={t(["My trip","నా యాత్ర","ನನ್ನ ಪ್ರವಾಸ"])} onChange={e=>change({title:tidy(e.target.value)})}/></label>
          <label>{t(["Starting from","ఎక్కడి నుంచి","ಎಲ್ಲಿಂದ"])}
            <select value={trip.from} onChange={e=>change({from:e.target.value})}>
              {(towns.some((x:Ooru)=>x.slug===trip.from)?towns:[...(home?[home]:[]),...towns]).map((x:Ooru)=><option key={x.slug} value={x.slug}>{lang!=="en" && lang===x.second_lang && x.name_te || x.name_en}</option>)}
            </select></label>
          <label>{t(["Days","రోజులు","ದಿನಗಳು"])}
            <select value={trip.days.length} onChange={e=>setDays(+e.target.value)}>{Array.from({length:MAX_DAYS},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label>
          <label>{t(["Start date","ప్రారంభ తేదీ","ಆರಂಭದ ದಿನಾಂಕ"])}
            <input type="date" value={trip.start} onChange={e=>change({start:realDate(e.target.value)})}/></label>
          <label>{t(["Leave at","బయలుదేరే సమయం","ಹೊರಡುವ ಸಮಯ"])}
            <input type="time" step={900} value={typed(trip.at)} onChange={e=>{const v=readTime(e.target.value); if(v!==null) change({at:v});}}/></label>
        </div>}
      </div>
    </section>
    {trip.days.length>1 && <nav className="hyd-days" aria-label={title}>
      {trip.days.map((d,i)=><button key={i} aria-pressed={idx===i} onClick={()=>{setAt(i);setOrdering(false);}}>
        <b>{label(i)}{warned(days[i]) && <span role="img" aria-label={t(["something to check","చూడాల్సింది ఉంది","ಗಮನಿಸಬೇಕಾದದ್ದಿದೆ"])}> ⚠</span>}</b>{trip.start?stamp(i):t([`${d.items.length} stops`,`${d.items.length} స్టాప్‌లు`,`${d.items.length} ನಿಲ್ದಾಣ`])}</button>)}
    </nav>}
    <section className="hyd-board">
      {trip.days.length>1 && !sent && <fieldset className="my-nights"><legend>{t(["At night","రాత్రి","ರಾತ್ರಿ"])}</legend>
        {(["away","home"] as const).map(v=><label key={v}><input type="radio" name="nights" checked={trip.nights===v} onChange={()=>change({nights:v})}/>
          {v==="away"?t(["Stay near the last stop","చివరి స్టాప్ దగ్గర ఉంటాం","ಕೊನೆಯ ನಿಲ್ದಾಣದ ಬಳಿ ಉಳಿಯುತ್ತೇವೆ"]):t([`Come back to ${homeName}`,`${homeName}కు తిరిగి వస్తాం`,`${homeName}ಗೆ ವಾಪಸ್ ಬರುತ್ತೇವೆ`])}</label>)}</fieldset>}
      {items.length>0 && <div className="hyd-sum my-sum">
        <div><small>{label(idx)}{trip.start?" · "+stamp(idx):""}</small><b>{clock(day.leave)} – {time(day.end)}</b></div>
        <div><small>{t(["At the stops","స్టాప్‌లలో","ನಿಲ್ದಾಣಗಳಲ್ಲಿ"])}</small><b>{length(day.legs.reduce((s,l)=>s+l.to-l.from,0),t)}</b></div>
        <div><small>{t(["On the road","ప్రయాణంలో","ಪ್ರಯಾಣದಲ್ಲಿ"])}</small><b>≈ {length(day.drive,t)}{day.km>=1 && " · "+km(day.km)+(day.legs.some(l=>l.guessed) || day.back?.guessed?" +":"")}</b></div>
      </div>}
      <div className="hyd-top"><h3>{trip.days.length>1?label(idx):t(["Your day","మీ రోజు","ನಿಮ್ಮ ದಿನ"])}</h3>
        {!sent && items.length>0 && <button aria-pressed={ordering} onClick={()=>{setOrdering(!ordering);setPicking(false);}}>{ordering?t(["Done","పూర్తి","ಮುಗಿದಿದೆ"]):t(["Move or remove","మార్చండి, తీసేయండి","ಸರಿಸಿ, ತೆಗೆಯಿರಿ"])}</button>}</div>
      {warned(day) && <ul className="my-warn" aria-label={t(["Check these","ఇవి చూడండి","ಇವನ್ನು ಗಮನಿಸಿ"])}>
        {day.legs.filter(l=>l.shut).map(l=>{
          const other = openDay(l.item), name = t(l.spot.name);
          return <li key={l.index}><span>⚠ {t([`${name} is closed on this day.`,`${name} ఈ రోజు మూసి ఉంటుంది.`,`${name} ಈ ದಿನ ಮುಚ್ಚಿರುತ್ತದೆ.`])}
            {other<0 && trip.days.length>1 && " "+t(["No other day of the trip suits it.","ఈ యాత్రలో వేరే రోజు కుదరదు.","ಈ ಪ್ರವಾಸದ ಬೇರೆ ದಿನ ಹೊಂದುವುದಿಲ್ಲ."])}</span>
            {!sent && other>=0 && <button className="my-more" onClick={()=>toDay(l.index,other)}>{t([`Move to ${label(other)}`,`${label(other)}కు మార్చు`,`${label(other)}ಕ್ಕೆ ಸರಿಸಿ`])}</button>}</li>;
        })}
        {day.legs.filter(l=>l.late).map(l=><li key={l.index}><span>⚠ {t([`${t(l.spot.name)}: your visit runs past opening hours.`,`${t(l.spot.name)}: మీ సందర్శన తెరిచే వేళలు దాటుతోంది.`,`${t(l.spot.name)}: ನಿಮ್ಮ ಭೇಟಿ ತೆರೆದಿರುವ ಸಮಯ ಮೀರುತ್ತದೆ.`])}</span></li>)}
        {tooLong(day) && <li><span>⚠ {longDay(day)}</span>
          {!sent && canPass && <button className="my-more" onClick={passOn}>{t([`Move the last stop to ${label(idx+1)}`,`చివరి స్టాప్‌ను ${label(idx+1)}కు మార్చు`,`ಕೊನೆಯ ನಿಲ್ದಾಣವನ್ನು ${label(idx+1)}ಕ್ಕೆ ಸರಿಸಿ`])}</button>}</li>}
      </ul>}
      {canOrder && <div className="my-tidy"><button className="my-more" onClick={tidyUp}>✨ {t(["Put in a good order","మంచి క్రమంలో పెట్టు","ಒಳ್ಳೆಯ ಕ್ರಮದಲ್ಲಿ ಇಡಿ"])}</button>
        <span role="status">{ordered?.after===items && ordered.text}</span>
        {ordered?.after===items && ordered.before && <button className="my-more" onClick={()=>{changeDay({items:ordered.before!});setOrdered(null);}}>{t(["Undo","వెనక్కి","ಹಿಂದಿನಂತೆ"])}</button>}</div>}
      {ready.length>0 && !picking && <div className="my-ready"><h4>{t([`Ready trips from ${homeName}`,`${homeName} నుంచి సిద్ధమైన యాత్రలు`,`${homeName}ನಿಂದ ಸಿದ್ಧ ಪ್ರವಾಸಗಳು`])}</h4>
        <ul>{ready.map(r=><li key={r.id}><button onClick={()=>{change({title:tidy(t(r.title)),days:r.trip.days});setAt(0);}}><strong>{t(r.title)}</strong>
          <small>{r.places.map(p=>t(p.name)).join(" · ")}</small><small>🚗 {t([`≈ ${length(r.drive,t)} of driving in all`,`మొత్తం ≈ ${length(r.drive,t)} డ్రైవింగ్`,`ಒಟ್ಟು ≈ ${length(r.drive,t)} ಚಾಲನೆ`])}</small></button></li>)}</ul>
        <p>{t(["Or add your own places below. You can change everything.","లేదా కింద మీ ప్రదేశాలు కలపండి. అన్నీ మార్చుకోవచ్చు.","ಅಥವಾ ಕೆಳಗೆ ನಿಮ್ಮ ಸ್ಥಳಗಳನ್ನು ಸೇರಿಸಿ. ಎಲ್ಲವನ್ನೂ ಬದಲಿಸಬಹುದು."])}</p></div>}
      {items.length===0 && !(ready.length>0 && !picking) && <p>{sent?t(["Nothing planned for this day.","ఈ రోజుకు ఏమీ లేదు.","ಈ ದಿನಕ್ಕೆ ಏನೂ ಇಲ್ಲ."]):t(["Add the first place. We'll work out the times.","మొదటి ప్రదేశం కలపండి. సమయాలు మేం లెక్కిస్తాం.","ಮೊದಲ ಸ್ಥಳ ಸೇರಿಸಿ. ಸಮಯವನ್ನು ನಾವು ಲೆಕ್ಕ ಹಾಕುತ್ತೇವೆ."])}</p>}
      {ordering && !sent ? <ol className="hyd-list my-order">{items.map((item,n)=>{
        const name = t(spotOf(item).name);
        return <li key={n}><strong>{n+1}. {name}</strong><div>
          <button disabled={n===0} aria-label={t(["Move up","పైకి","ಮೇಲೆ"])+" · "+name} onClick={()=>move(n,n-1)}>↑</button>
          <button disabled={n===items.length-1} aria-label={t(["Move down","కిందికి","ಕೆಳಗೆ"])+" · "+name} onClick={()=>move(n,n+1)}>↓</button>
          {trip.days.length>1 && <select aria-label={t(["Move to another day","వేరే రోజుకు మార్చండి","ಬೇರೆ ದಿನಕ್ಕೆ ಸರಿಸಿ"])+" · "+name} value={idx} onChange={e=>toDay(n,+e.target.value)}>
            {trip.days.map((d,i)=><option key={i} value={i} disabled={i!==idx && d.items.length>=MAX_STOPS}>{label(i)}</option>)}</select>}
          <button className="my-drop" aria-label={t(["Remove","తీసేయి","ತೆಗೆಯಿರಿ"])+" · "+name} onClick={()=>changeDay({items:items.filter((_,i)=>i!==n)})}>✕</button></div></li>;
      })}</ol> : items.length>0 && <ol className="hyd-list">
        <li className="my-end">{day.startsAt==="home"?"🏠":"🌙"} {clock(day.leave)} · {start}</li>
        {day.legs.map(l=>{
          const s = l.spot as PhotoSpot, name = t(s.name), hours = openOn(s,date(idx)?.getUTCDay()), wait = l.from-l.arrive;
          return <li key={l.index}>
            {!l.shut && <div className="hyd-time">🚗 {l.guessed ? sent ? <>≈ {length(l.drive,t)}</> : <><span>{driveIs}</span> {driveBox(t(["Drive to","ప్రయాణం","ಪ್ರಯಾಣ"])+" · "+name,l.drive,v=>changeItem(l.index,{drive:v}))}</>
              : <>≈ {length(l.drive,t)}{l.km>=1 && " · "+km(l.km)}</>}</div>}
            <article className="hyd-card">
              <StopPhoto photo={s.photo} stop={s as unknown as Stop}/>
              <div className="hyd-info"><small>{l.shut?closedText:time(l.from)+" – "+time(l.to)}</small>
                <strong>{l.index+1}. {name}</strong>
                {wait>0 && <p>{t([`You arrive at ${clock(l.arrive)}: it opens at ${clock(l.from)}.`,`${clock(l.arrive)}కు చేరుకుంటారు: ${clock(l.from)}కు తెరుస్తారు.`,`${clock(l.arrive)}ಕ್ಕೆ ತಲುಪುತ್ತೀರಿ: ${clock(l.from)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ.`])}</p>}
                {s.note && <p>{t(s.note)}</p>}</div>
              {hours?.length ? <div className="hyd-open" data-late={l.late}>
                <a href={s.hoursFrom ?? s.page} target="_blank" rel="noreferrer">{l.late?"⚠ ":"🕘 "}{t(["Open","తెరిచే వేళలు","ತೆರೆದಿರುವ ಸಮಯ"])} {hours.map(h=>clock(h[0])+" – "+clock(h[1])).join(", ")} ↗</a>
                {l.late && <b>{t(["Your visit runs past this. Come earlier or stay less.","మీ సందర్శన ఈ సమయం దాటుతోంది. ముందుగా రండి లేదా తక్కువసేపు ఉండండి.","ನಿಮ್ಮ ಭೇಟಿ ಈ ಸಮಯ ಮೀರುತ್ತದೆ. ಬೇಗ ಬನ್ನಿ ಅಥವಾ ಕಡಿಮೆ ಸಮಯ ಇರಿ."])}</b>}</div>
                : l.item.id!==OWN && !isShut(s,date(idx)?.getUTCDay()) && <p className="my-check">{t(["We have no official hours: check before you go.","అధికారిక వేళలు మా దగ్గర లేవు: వెళ్లే ముందు నిర్ధారించుకోండి.","ಅಧಿಕೃತ ಸಮಯ ನಮ್ಮಲ್ಲಿಲ್ಲ: ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."])}
                  {s.page && <> <a href={s.page}>{t(["About this place","ఈ ప్రదేశం గురించి","ಈ ಸ್ಥಳದ ಬಗ್ಗೆ"])}</a></>}</p>}
              {s.ticket && <a className="hyd-info-link" href={s.source} target="_blank" rel="noreferrer">🎟️ {t([`Adult ₹${s.ticket.adult} · child ₹${s.ticket.child}`,`పెద్దలు ₹${s.ticket.adult} · పిల్లలు ₹${s.ticket.child}`,`ವಯಸ್ಕರು ₹${s.ticket.adult} · ಮಕ್ಕಳು ₹${s.ticket.child}`])}{s.ticket.onwards && " "+t(["onwards","నుంచి","ರಿಂದ"])} ↗</a>}
              <div className="hyd-acts">
                {!sent && !l.shut && <div className="hyd-stay" role="group" aria-label={t(["Time here","ఇక్కడ సమయం","ಇಲ್ಲಿನ ಸಮಯ"])+" · "+name}>
                  <button aria-label={t(["Less time","తక్కువ సమయం","ಕಡಿಮೆ ಸಮಯ"])+" · "+name} disabled={l.item.stay<=STEP} onClick={()=>changeItem(l.index,{stay:l.item.stay-STEP})}>−</button>
                  <span aria-live="polite">{length(l.item.stay,t)}</span>
                  <button aria-label={t(["More time","ఎక్కువ సమయం","ಹೆಚ್ಚು ಸಮಯ"])+" · "+name} disabled={l.item.stay>=600} onClick={()=>changeItem(l.index,{stay:l.item.stay+STEP})}>+</button></div>}
                {byId.has(l.item.id) && <a href={"https://www.google.com/maps/search/?api=1&query="+search(l)} target="_blank" rel="noreferrer" aria-label={name+" · Maps"}>📍</a>}
              </div>
            </article>
          </li>;
        })}
        {day.back && <li><div className="hyd-time">🚗 {day.back.guessed ? sent ? <>≈ {length(day.back.drive,t)}</> : <><span>{driveIs}</span> {driveBox(t(["Drive home","ఇంటికి ప్రయాణం","ಮನೆಗೆ ಪ್ರಯಾಣ"]),day.back.drive,v=>changeDay({back:v}))}</>
          : <>≈ {length(day.back.drive,t)}{day.back.km>=1 && " · "+km(day.back.km)}</>}</div><div className="my-end">🏠 ≈ {time(day.end)} · {homeName}</div></li>}
      </ol>}
      {!sent && !ordering && (picking
        ? <Picker t={t} spots={spots} loading={list.isLoading} failed={list.isError} retry={()=>void list.refetch()} here={mapped.at(-1)?.spot.point ?? homePoint} hereName={mapped.length?t(mapped.at(-1)!.spot.name):homeName}
            used={new Set(trip.days.flatMap(d=>d.items.map(i=>i.id)))} full={items.length>=MAX_STOPS} add={add} close={()=>setPicking(false)}/>
        : <button className="my-main my-add" onClick={()=>setPicking(true)}>＋ {t(["Add a place","ప్రదేశం కలపండి","ಸ್ಥಳ ಸೇರಿಸಿ"])}</button>)}
      {mapped.length>0 && <><div className="hyd-route"><small className="hyd-note">{t(["Driving times are rough. Traffic, breaks and parking are extra.","డ్రైవింగ్ సమయాలు అంచనా మాత్రమే. ట్రాఫిక్, విరామాలు, పార్కింగ్ అదనం.","ಚಾಲನೆಯ ಸಮಯ ಅಂದಾಜು ಮಾತ್ರ. ಸಂಚಾರ, ವಿರಾಮ, ಪಾರ್ಕಿಂಗ್ ಹೆಚ್ಚುವರಿ."])}</small>
        <button aria-expanded={map} onClick={()=>setMap(!map)}>{map?t(["Hide map","దాచు","ಮರೆಮಾಡಿ"]):t(["Route map","మార్గం","ಮಾರ್ಗ"])}</button></div>
        {map && <MapPanel stops={mapped.map(l=>l.spot as unknown as Stop)} t={t}/>}</>}
      {missing && list.isError && <p role="alert">{t(["Some places didn't load, so these times are not right yet.","కొన్ని ప్రదేశాలు లోడ్ కాలేదు, కాబట్టి ఈ సమయాలు ఇంకా సరిగ్గా లేవు.","ಕೆಲವು ಸ್ಥಳಗಳು ಲೋಡ್ ಆಗಲಿಲ್ಲ, ಆದ್ದರಿಂದ ಈ ಸಮಯ ಇನ್ನೂ ಸರಿಯಿಲ್ಲ."])} <button className="my-more" onClick={()=>void list.refetch()}>{t(["Try again","మళ్లీ ప్రయత్నించండి","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"])}</button></p>}
      {hasStops(trip) && !(missing && list.isLoading) && <>
        <Budget key={trip.key+trip.days.length+trip.nights} t={t} days={trip.days.length} nights={trip.nights==="home"?0:trip.days.length-1} km={total}
          route={t([`Your plan has ≈ ${total} km in all, from ${homeName} and back.`,`మీ ప్లాన్‌లో ${homeName} నుంచి వెళ్లి రావడం కలిపి మొత్తం ≈ ${total} కి.మీ.`,`${homeName}ನಿಂದ ಹೋಗಿ ಬರುವುದು ಸೇರಿ ನಿಮ್ಮ ಯೋಜನೆಯಲ್ಲಿ ಒಟ್ಟು ≈ ${total} ಕಿಮೀ.`])
            +(guessed?" "+t(["Drives you timed yourself are not in it.","మీరు సమయం రాసిన ప్రయాణాలు ఇందులో లేవు.","ನೀವೇ ಸಮಯ ಹಾಕಿದ ಪ್ರಯಾಣಗಳು ಇದರಲ್ಲಿಲ್ಲ."]):"")}
          note={["Only tickets with an official price. Other places may charge too.","అధికారిక ధర ఉన్న టికెట్లు మాత్రమే. ఇతర చోట్ల కూడా రుసుము ఉండవచ్చు.","ಅಧಿಕೃತ ದರ ಇರುವ ಟಿಕೆಟ್ ಮಾತ್ರ. ಬೇರೆ ಸ್ಥಳಗಳಲ್ಲೂ ಶುಲ್ಕ ಇರಬಹುದು."]}
          tickets={days.flatMap(d=>d.legs.flatMap(l=>l.shut?[]:l.spot.ticket ?? []))}/>
        <div className="hyd-foot"><ShareButton card="trip" text={message} path={"/trips/my#"+encode(trip)}/>
          <button className="my-more" onClick={()=>window.print()}>🖨️ {t(["Print","ప్రింట్","ಮುದ್ರಿಸಿ"])}</button></div>
        <small className="hyd-note">🔒 {t(["Your trip is kept only on this phone. Anyone you send the link to can see the plan, with the stops you typed.",
          "మీ యాత్ర ఈ ఫోన్‌లో మాత్రమే ఉంటుంది. మీరు లింక్ పంపిన వారు మీరు రాసిన స్టాప్‌లతో సహా ప్లాన్ చూడగలరు.",
          "ನಿಮ್ಮ ಪ್ರವಾಸ ಈ ಫೋನ್‌ನಲ್ಲಿ ಮಾತ್ರ ಇರುತ್ತದೆ. ನೀವು ಲಿಂಕ್ ಕಳುಹಿಸಿದವರು ನೀವು ಬರೆದ ನಿಲ್ದಾಣಗಳೊಂದಿಗೆ ಯೋಜನೆ ನೋಡಬಹುದು."])}</small></>}
      {refused && <p role="alert">{t(["This phone didn't let us keep the trip. Share the link with yourself to keep it.","ఈ ఫోన్ యాత్రను దాచనివ్వలేదు. దాచుకోవడానికి లింక్‌ను మీకే పంపుకోండి.","ಈ ಫೋನ್ ಪ್ರವಾಸವನ್ನು ಉಳಿಸಲು ಬಿಡಲಿಲ್ಲ. ಉಳಿಸಲು ಲಿಂಕ್ ಅನ್ನು ನಿಮಗೇ ಕಳುಹಿಸಿಕೊಳ್ಳಿ."])}</p>}
      {!sent && trips.length>0 && <div className="my-trips">
        {(trips.length>1 || !trips.some(x=>x.key===mine.key)) && <label>{t(["My trips","నా యాత్రలు","ನನ್ನ ಪ್ರವಾಸಗಳು"])}
          <select value={mine.key} onChange={e=>setMine(trips.find(x=>x.key===e.target.value) ?? mine)}>
            {!trips.some(x=>x.key===mine.key) && <option value={mine.key}>{t(["New trip","కొత్త యాత్ర","ಹೊಸ ಪ್ರವಾಸ"])}</option>}
            {trips.map((x,i)=><option key={x.key} value={x.key}>{x.title || t(["My trip","నా యాత్ర","ನನ್ನ ಪ್ರವಾಸ"])+" "+(trips.length-i)}</option>)}</select></label>}
        {hasStops(mine) && <><button onClick={fresh}>{t(["Start a new trip","కొత్త యాత్ర మొదలుపెట్టండి","ಹೊಸ ಪ್ರವಾಸ ಆರಂಭಿಸಿ"])}</button>
          <button onClick={remove}>{t(["Delete this trip","ఈ యాత్ర తొలగించు","ಈ ಪ್ರವಾಸ ಅಳಿಸಿ"])}</button></>}</div>}
      {hasStops(trip) && settled && <PrintPlan t={t} title={title} from={homeName} days={days.map((d,i)=>({...d,name:label(i)+(trip.start?" · "+stamp(i):""),weekday:weekdayOf(i),
        start:d.startsAt==="home"?homeName:t(d.near!)}))} time={time} km={km} closed={closedText}/>}
      <Credits t={t} spots={items.map(spotOf)}/>
    </section>
  </div>;
}

function Credits({spots,t}:{spots:PhotoSpot[];t:(v:Text)=>string}) {
  const shown = [...new Map(spots.filter(s=>s.photo).map(s=>[s.id,s])).values()];
  if(!shown.length) return null;
  return <details className="hyd-credits"><summary>{t(["Photo credits","ఫోటోల వివరాలు","ಫೋಟೋ ಕೃಪೆ"])}</summary>
    <ul>{shown.map(({id,name,photo})=><li key={id}>{t(name)}: <a target="_blank" rel="noreferrer" href={"https://commons.wikimedia.org/wiki/File:"+photo!.file}>{photo!.by}</a>
      {" · "}<a target="_blank" rel="noreferrer" href={photo!.url}>{photo!.licence}</a></li>)}</ul></details>;
}
