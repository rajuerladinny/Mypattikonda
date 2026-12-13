import { downloadPickup } from "./pickupCalendar";
import { useState } from "react";

type Labels=[string,string,string];
const areas={
  gate:["Main gate","ప్రధాన గేటు","ಮುಖ್ಯ ಗೇಟ್"],
  lobby:["Lobby","లాబీ","ಲಾಬಿ"],
  clubhouse:["Clubhouse","క్లబ్ హౌస్","ಕ್ಲಬ್ ಹೌಸ್"],
} satisfies Record<string, Labels>;
type Area=keyof typeof areas;
export type Plan={version:string;start:string;area:Area;confirmed:boolean;started?:boolean;author_done?:boolean;asker_done?:boolean};
export type Decision={action:"propose";day:string;hour:number;area:Area} |
  {action:"confirm"|"decline"|"cancel"|"handover";version:string};

const zone="Asia/Kolkata";
const isoDay=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"});
const time=(hour:number)=>String(hour).padStart(2,"0")+":00–"+(hour+1)+":00 IST";

export function MarketPickup({T,locale,plan,sent,send,busy}:{
  T:(labels:Labels)=>string;locale:string;plan?:Plan|null;sent:boolean;send:(d:Decision)=>void;busy:boolean;
}){
  const [expired,setExpired]=useState(false);
  const [area,setArea]=useState<Area>("gate");
  const [hour,setHour]=useState(18);
  const [choice,setChoice]=useState("");
  const dateLabel=new Intl.DateTimeFormat(locale,{timeZone:zone,weekday:"short",day:"numeric",month:"short"});
  if(plan){
    const mine=sent?plan.asker_done:plan.author_done;
    const theirs=sent?plan.author_done:plan.asker_done;
    const start=new Date(plan.start);
    const slot=Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:zone}).format(start));
    return <div className="pickup-box">
      <strong>{plan.confirmed?T(["Pickup confirmed","సేకరణ ఖరారైంది","ಪಿಕಪ್ ಖಚಿತವಾಗಿದೆ"]):
        T(["Proposed pickup","సూచించిన సమయం","ಸೂಚಿಸಿದ ಪಿಕಪ್"])}</strong>
      <span>{dateLabel.format(start)} · {time(slot)}</span>
      <span>{T(areas[plan.area])}</span>
      {plan.confirmed && plan.started && <div className="handover">
        <small>{T(["Confirm only after the item changes hands. Both people must confirm during this hour.",
          "వస్తువు అందించిన తర్వాతే ఇద్దరూ ఈ గంటలో నిర్ధారించండి.",
          "ವಸ್ತು ಹಸ್ತಾಂತರಿಸಿದ ನಂತರ ಈ ಗಂಟೆಯಲ್ಲೇ ಇಬ್ಬರೂ ದೃಢೀಕರಿಸಿ."])}</small>
        {theirs && <b>{T(["Other person confirmed","అవతలి వ్యక్తి నిర్ధారించారు","ಇನ್ನೊಬ್ಬರು ದೃಢೀಕರಿಸಿದ್ದಾರೆ"])}</b>}
        {mine ? <b role="status">{T(["You confirmed · Waiting for the other person","మీరు నిర్ధారించారు · జవాబు కోసం వేచి ఉంది","ನೀವು ದೃಢೀಕರಿಸಿದ್ದೀರಿ · ಇನ್ನೊಬ್ಬರಿಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ"])}</b> :
          <button className="btn btn-small" disabled={busy} type="button"
            onClick={()=>send({action:"handover",version:plan.version})}>
            {T(["Confirm handover","అందజేత నిర్ధారించండి","ಹಸ್ತಾಂತರ ದೃಢೀಕರಿಸಿ"])}</button>}
      </div>}
      {plan.confirmed && !plan.started && <>
        <button className="btn btn-small" type="button" onClick={()=>setExpired(!downloadPickup(plan))}>
          {T(["Download calendar file","క్యాలెండర్ ఫైల్ పొందండి","ಕ್ಯಾಲೆಂಡರ್ ಫೈಲ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ"])}
        </button>
        <small>{T(["If you cancel, remove the event from your calendar manually.",
          "రద్దు చేస్తే మీ క్యాలెండర్‌లో కూడా తొలగించండి.","ರದ್ದು ಮಾಡಿದರೆ ಕ್ಯಾಲೆಂಡರ್‌ನಿಂದಲೂ ತೆಗೆದುಹಾಕಿ."])}</small>
        {expired && <small role="alert">{T(["Pickup window ended.","సమయం ముగిసింది.","ಸಮಯ ಮುಗಿದಿದೆ."])}</small>}
      </>}
      {!plan.confirmed && !sent && <small>{T(["Waiting for confirmation","నిర్ధారణ కోసం వేచి ఉంది","ದೃಢೀಕರಣಕ್ಕೆ ಕಾಯಲಾಗುತ್ತಿದೆ"])}</small>}
      <div className="market-actions">
        {sent && !plan.confirmed ? <>
          <button className="btn btn-small" disabled={busy} onClick={()=>send({action:"confirm",version:plan.version})}>
            {T(["Confirm pickup","ఖరారు చేయండి","ಖಚಿತಪಡಿಸಿ"])}</button>
          <button className="btn btn-small btn-quiet" disabled={busy} onClick={()=>send({action:"decline",version:plan.version})}>
            {T(["Decline","వద్దు","ನಿರಾಕರಿಸಿ"])}</button>
        </> : <button className="btn btn-small btn-quiet" disabled={busy} onClick={()=>send({action:"cancel",version:plan.version})}>
          {T(["Cancel pickup","రద్దు చేయండి","ರದ್ದು ಮಾಡಿ"])}</button>}
      </div>
    </div>;
  }
  if(sent)return null;
  const now=Date.now();
  const days=Array.from({length:7},(_,i)=>new Date(now+(i+1)*86400000));
  const day=days.some(d=>isoDay.format(d)===choice)?choice:isoDay.format(days[0]);
  return <details className="pickup-box">
    <summary>{T(["Arrange pickup","సమయం సూచించండి","ಪಿಕಪ್ ನಿಗದಿಪಡಿಸಿ"])}</summary>
    <small>{T(["Choose a shared space in your apartment complex. Wait for the other resident to confirm.",
      "అందరికీ అందుబాటులో ఉండే చోటు ఎంచుకోండి. అవతలి వ్యక్తి నిర్ధారణ కోసం వేచి ఉండండి.",
      "ಸಾಮಾನ್ಯ ಸ್ಥಳ ಆಯ್ಕೆ ಮಾಡಿ. ಇನ್ನೊಬ್ಬ ನಿವಾಸಿಯ ದೃಢೀಕರಣಕ್ಕೆ ಕಾಯಿರಿ."])}</small>
    <label>{T(["Date","తేదీ","ದಿನಾಂಕ"])}
      <select className="input" value={day} onChange={e=>setChoice(e.target.value)}>
        {days.map(d=><option key={isoDay.format(d)} value={isoDay.format(d)}>{dateLabel.format(d)}</option>)}
      </select>
    </label>
    <label>{T(["Time","సమయం","ಸಮಯ"])}
      <select className="input" value={hour} onChange={e=>setHour(Number(e.target.value))}>
        {[9,13,18].map(h=><option key={h} value={h}>{time(h)}</option>)}
      </select>
    </label>
    <label>{T(["Meeting point","కలుసుకునే చోటు","ಭೇಟಿಯ ಸ್ಥಳ"])}
      <select className="input" value={area} onChange={e=>setArea(e.target.value as Area)}>
        {(Object.keys(areas) as Area[]).map(a=><option key={a} value={a}>{T(areas[a])}</option>)}
      </select>
    </label>
    <button className="btn btn-small" disabled={busy} onClick={()=>send({action:"propose",area,day,hour})}>
      {T(["Propose pickup","ప్రతిపాదించండి","ಸೂಚಿಸಿ"])}</button>
  </details>;
}
