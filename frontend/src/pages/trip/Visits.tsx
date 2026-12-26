import { drivingMinutes } from "./time";
import { useEffect, useState } from "react";
import type { Stop, Text, Trip } from "./types";

type Translate = (v:Text)=>string;
const id = (s:Stop)=>s.name[0];

function readVisits(key:string,all:Stop[]) {
  try {
    const saved:unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? all.map(id).filter(name=>saved.includes(name)) : [];
  } catch { return []; }
}

// One checklist per start date. Never put location or visit state in shared URLs.
export function useVisits(trip:Trip,start:string) {
  const all = trip.days.flatMap(d=>d.stops);
  const key = `mana:${trip.store}:visits:v1:`+(start || "undated");
  const [state,setState] = useState(()=>({key,list:readVisits(key,all),temporary:false}));
  if(key!==state.key) setState({key,list:readVisits(key,all),temporary:false});
  function save(list:string[]) {
    let temporary = false;
    try {
      if(list.length) localStorage.setItem(key,JSON.stringify(list));
      else localStorage.removeItem(key);
    } catch { temporary=true; }
    setState({key,list,temporary});
  }
  const has = (s:Stop)=>state.list.includes(id(s));
  function toggle(s:Stop) {
    save(has(s)?state.list.filter(name=>name!==id(s)):[...state.list,id(s)]);
  }
  return {has,toggle,temporary:state.temporary,count:state.list.length,clear:()=>save([])};
}
type Visits = ReturnType<typeof useVisits>;

const messages: Record<string,Text> = {
  searching:["Checking your location…","స్థానం చూస్తున్నాం…","ಸ್ಥಳ ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇವೆ…"],
  denied:["Location permission is off. Mark visits manually below.","స్థాన అనుమతి లేదు. కింద మీరే గుర్తించండి.","ಸ್ಥಳ ಅನುಮತಿ ಇಲ್ಲ. ಕೆಳಗೆ ನೀವೇ ಗುರುತಿಸಿ."],
  error:["Location unavailable. Try again or mark visits below.","స్థానం దొరకలేదు. మళ్లీ ప్రయత్నించండి లేదా కింద గుర్తించండి.","ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಗುರುತಿಸಿ."],
  weak:["Location is too imprecise. Try outside or mark manually.","స్థానం స్పష్టంగా లేదు. బయట ప్రయత్నించండి లేదా మీరే గుర్తించండి.","ಸ್ಥಳ ನಿಖರವಾಗಿಲ್ಲ. ಹೊರಗೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ನೀವೇ ಗುರುತಿಸಿ."],
  far:["No stops from this day within 300 m. You can still mark a visit below.","ఈ రోజు స్టాప్‌లు 300 మీటర్లలో లేవు. కింద మీరే గుర్తించవచ్చు.","ಈ ದಿನದ ನಿಲ್ದಾಣಗಳು 300 ಮೀ ಒಳಗೆ ಇಲ್ಲ. ಕೆಳಗೆ ನೀವೇ ಗುರುತಿಸಬಹುದು."],
  found:["Nearby at last check · Tap to confirm a visit","దగ్గరలో · సందర్శనను నిర్ధారించండి","ಹತ್ತಿರದಲ್ಲಿದೆ · ಭೇಟಿಯನ್ನು ದೃಢಪಡಿಸಿ"],
};

export function VisitPanel({stops,visits,t,region,shut}:{stops:Stop[];visits:Visits;t:Translate;region:string;shut:(s:Stop)=>boolean}) {
  const [status,setStatus] = useState("");
  const [ranking,setRanking] = useState<{stop:Stop;km:number;near:boolean}[]>([]);
  useEffect(()=>{
    if(!ranking.length) return;
    const timer=window.setTimeout(()=>{setRanking([]);setStatus("");},300000);
    return ()=>window.clearTimeout(timer);
  },[ranking]);
  const eligible = (s:Stop)=>!visits.has(s) && !shut(s);
  const nearest = ranking.find(r=>eligible(r.stop));
  const next = nearest?.stop ?? stops.find(eligible);
  const matches = ranking.filter(r=>r.near).map(r=>r.stop);
  const [confirm,setConfirm] = useState(false);
  const count = stops.filter(visits.has).length;
  function locate(){
    setRanking([]);
    setStatus("searching");
    try {
      if(!navigator.geolocation){setStatus("error");return;}
      navigator.geolocation.getCurrentPosition(({coords})=>{
        if(!Number.isFinite(coords.accuracy)||coords.accuracy>100){setStatus("weak");return;}
        // Keep only rounded distances for this panel, never the device coordinates.
        const ranked = stops.map(stop=>({stop,km:Math.hypot(
          (coords.latitude-stop.point[0])*111,(coords.longitude-stop.point[1])*106
        )})).filter(r=>r.km<=50).sort((a,b)=>a.km-b.km);
        setRanking(ranked.map(({stop,km})=>({stop,km:Math.round(km*10)/10,near:km<=0.3})));
        setStatus(ranked.some(r=>r.km<=0.3)?"found":"far");
      },err=>setStatus(err.code===1?"denied":"error"),{enableHighAccuracy:true,maximumAge:0,timeout:12000});
    } catch {setStatus("error");}
  }
  return <section className="hyd-visits">
    <div className="hyd-visit-head">
      <strong>{t(["Visited","సందర్శించినవి","ಭೇಟಿ ನೀಡಿದ್ದು"])} · {count}/{stops.length}</strong>
      <button disabled={status==="searching"} onClick={locate}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
        </svg>{t(["Check nearby","దగ్గరలో","ಹತ್ತಿರ ನೋಡಿ"])}</button>
    </div>
    <div className="hyd-track" aria-hidden="true">{stops.map(s=><span key={id(s)} data-done={visits.has(s)}/>)}</div>
    <small>{t(["One location check within 300 m. Only confirmed visits are saved on this device per start date.",
      "ఒకసారి 300 మీ. పరిధిలో చూస్తాం. నిర్ధారించిన సందర్శనలు మాత్రమే ప్రారంభ తేదీ ప్రకారం ఈ పరికరంలో ఉంటాయి.",
      "ಒಮ್ಮೆ 300 ಮೀ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ನೋಡುತ್ತೇವೆ. ದೃಢಪಡಿಸಿದ ಭೇಟಿಗಳು ಮಾತ್ರ ಆರಂಭದ ದಿನಾಂಕದಂತೆ ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುತ್ತವೆ."])}</small>
    <div role="status">{status && t(messages[status])}</div>
    {matches.map(s=><button className="hyd-match" key={id(s)} disabled={visits.has(s)} onClick={()=>{
      visits.toggle(s);
    }}>{visits.has(s)?"✓ ": "+ "}{t(s.name)}</button>)}
    <div className="hyd-next" aria-live="polite">
      {next ? <>
        <div>
          <small>{nearest?t(["Nearest at last check","చివరి తనిఖీలో దగ్గరగా","ಕೊನೆಯ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಹತ್ತಿರ"]):t(["Next in your plan","తర్వాతి ప్రదేశం","ಮುಂದಿನ ಸ್ಥಳ"])}</small>
          <strong>{t(next.name)}</strong>
          {nearest && <small>{nearest.km<0.1?"<0.1":nearest.km} {t(["km straight-line","కి.మీ. నేరుగా","ಕಿಮೀ ನೇರವಾಗಿ"])}
            {" · ~"}{drivingMinutes(nearest.km)} {t(["min by car","నిమి. కారులో","ನಿಮಿಷ ಕಾರಿನಲ್ಲಿ"])}</small>}
        </div>
        <a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/dir/?api=1&travelmode=driving&destination="+encodeURIComponent(next.query ?? next.name[0]+region)}>
          {t(["Directions","దారి","ದಾರಿ"])} ↗
        </a>
      </>:count===stops.length?t(["All stops visited for this day","ఈ రోజు అన్ని ప్రదేశాలు చూశారు","ಇಂದಿನ ಎಲ್ಲಾ ಸ್ಥಳಗಳನ್ನು ನೋಡಿದ್ದೀರಿ"])
        :t(["The remaining stop is closed that day","మిగిలిన ప్రదేశం ఆ రోజు మూసివుంటుంది","ಉಳಿದ ಸ್ಥಳ ಆ ದಿನ ಮುಚ್ಚಿರುತ್ತದೆ"])}
    </div>
    {visits.temporary && <small>{t(["Storage unavailable. Changes may be lost on reload.","నిల్వ అందుబాటులో లేదు. మార్పులు పోవచ్చు.","ಸಂಗ್ರಹ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಾವಣೆಗಳು ಕಳೆದುಹೋಗಬಹುದು."])}</small>}
    {visits.count>0 && (confirm ? <div>
      <button onClick={()=>{visits.clear();setConfirm(false);setStatus("");setRanking([]);}}>{t(["Clear all four days","నాలుగు రోజులూ తొలగించు","ನಾಲ್ಕೂ ದಿನಗಳನ್ನು ಅಳಿಸಿ"])}</button>
      <button onClick={()=>setConfirm(false)}>{t(["Cancel","రద్దు","ರದ್ದು"])}</button>
    </div>:<button onClick={()=>setConfirm(true)}>{t(["Clear trip visits","సందర్శనలు తొలగించు","ಭೇಟಿಗಳನ್ನು ಅಳಿಸಿ"])}</button>)}
  </section>;
}

export function VisitButton({stop,visits,t}:{stop:Stop;visits:Visits;t:Translate}) {
  const done=visits.has(stop);
  const label=done?t(["✓ Visited · Undo","✓ సందర్శించాను · రద్దు","✓ ಭೇಟಿ ನೀಡಿದೆ · ರದ್ದು"]):t(["Mark visited","సందర్శించాను","ಭೇಟಿ ನೀಡಿದೆ"]);
  return <button className="hyd-mark" aria-pressed={done} aria-label={label+" · "+t(stop.name)}
    onClick={()=>visits.toggle(stop)}>{label}</button>;
}
