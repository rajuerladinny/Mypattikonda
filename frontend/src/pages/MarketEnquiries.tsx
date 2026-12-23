import { HidePerson } from "../components/PostingRules";
import { MarketPickup, type Plan, type Decision } from "./MarketPickup";
import { useRef, useState } from "react";
import type { Market } from "./MemberMarket";

type Words=[string,string,string];
type Translate=(words:Words)=>string;
const questions={
  available:["Is this still available?","ఇది ఇంకా అందుబాటులో ఉందా?","ಇದು ಇನ್ನೂ ಲಭ್ಯವಿದೆಯೇ?"],
  negotiable:["Is the price negotiable?","ధర తగ్గించే అవకాశం ఉందా?","ಬೆಲೆ ಮಾತುಕತೆಗೆ ಅವಕಾಶವಿದೆಯೇ?"],
  viewing:["Can I see the item?","వస్తువును చూడవచ్చా?","ವಸ್ತುವನ್ನು ನೋಡಬಹುದೇ?"],
} satisfies Record<string,Words>;
const replies={yes:["Yes","అవును","ಹೌದು"],no:["No","కాదు","ಇಲ್ಲ"]} satisfies Record<string,Words>;
type Question=keyof typeof questions;
export type Enquiry={
  author?:string|null;id:number;post:number;title:string;status:Market["status"];sent:boolean;
  completed_at?:string|null;pickup?:Plan|null;question:Question;reply:keyof typeof replies|null;updated:string;
};
export type EnquiryAction=
  | {kind:"ask";id:number;question:Question}
  | {kind:"answer";id:number;reply:keyof typeof replies}
  | {kind:"pickup";id:number;data:Decision}
  | {kind:"withdraw";id:number};

type Props={T:Translate;busy:boolean;act:(a:EnquiryAction)=>void};

export function AskPrivately({T,busy,act,id,pending,error}:Props & {id:number;pending:boolean;error?:string}){
  const [choice,setChoice]=useState<Question>("available");
  if(pending)return <p className="market-note" role="status">{T(["Question sent. See Private enquiries.","ప్రశ్న పంపారు. వ్యక్తిగత ప్రశ్నలు చూడండి.","ಪ್ರಶ್ನೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಖಾಸಗಿ ಪ್ರಶ್ನೆಗಳನ್ನು ನೋಡಿ."])}</p>;
  return <details className="market-ask">
    <summary>{T(["Ask privately","వ్యక్తిగతంగా అడగండి","ಖಾಸಗಿಯಾಗಿ ಕೇಳಿ"])}</summary>
    <p>{T(["Only the listing author sees your question. Your number stays private.","ప్రకటన ఇచ్చిన వారికే ప్రశ్న కనిపిస్తుంది. ఫోన్ నంబర్ చూపించము.","ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಪ್ರಕಟಿಸಿದವರಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ಫೋನ್ ಸಂಖ್ಯೆ ಹಂಚಲಾಗುವುದಿಲ್ಲ."])}</p>
    <select className="input" aria-label={T(["Question","ప్రశ్న","ಪ್ರಶ್ನೆ"])} value={choice} onChange={e=>setChoice(e.target.value as Question)}>
      {(Object.keys(questions) as Question[]).map(k=><option key={k} value={k}>{T(questions[k])}</option>)}
    </select>
    <button className="btn btn-small" type="button" disabled={busy} onClick={()=>act({kind:"ask",id,question:choice})}>
      {T(["Send question","ప్రశ్న పంపండి","ಪ್ರಶ್ನೆ ಕಳುಹಿಸಿ"])}
    </button>
    {error && <p role="alert">{error}</p>}
  </details>;
}

export function EnquiryInbox({T,busy,act,rows,locale,error}:Props & {rows:Enquiry[];locale:string;error?:string}){
  const inboxRef=useRef<HTMLDetailsElement>(null);
  const [tab,setTab]=useState("all");
  const waiting=rows.filter(r=>r.sent ? r.pickup && !r.pickup.confirmed : !r.reply && r.status==="available").length;
  const pickups=rows.filter(r=>r.pickup?.confirmed).sort((a,b)=>Date.parse(a.pickup!.start)-Date.parse(b.pickup!.start));
  const completed=rows.filter(r=>r.completed_at);
  const items=tab==="pickups"?pickups:tab==="completed"?completed:rows.filter(r=>tab==="all" || (tab==="sent")===r.sent);
  const tabs=[["all",T(["All","అన్నీ","ಎಲ್ಲ"])],["received",T(["Received","వచ్చినవి","ಸ್ವೀಕರಿಸಿದ"])],["sent",T(["Sent","పంపినవి","ಕಳುಹಿಸಿದ"])]];
  const upcoming=T(["Upcoming pickups","రానున్న పికప్‌లు","ಮುಂಬರುವ ಪಿಕಪ್‌ಗಳು"]);
  const finished=T(["Completed","పూర్తయ్యాయి","ಪೂರ್ಣಗೊಂಡಿವೆ"]);
  const when=(iso:string)=>new Date(iso).toLocaleString(locale,{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST";
  if(pickups.length || tab==="pickups")tabs.push(["pickups",upcoming]);
  if(completed.length || tab==="completed")tabs.push(["completed",finished]);
  return <>
    {!!pickups.length && <button type="button" className="pickup-next" onClick={()=>{
      setTab("pickups");
      const inbox=inboxRef.current;
      if(!inbox)return;
      inbox.open=true;
      inbox.querySelector("summary")?.focus();
    }}>
      <span>{upcoming} ({pickups.length}) →</span>
      <strong>{pickups[0].title}</strong>
      <span>{when(pickups[0].pickup!.start)}</span>
    </button>}
    <details ref={inboxRef} className="market-inbox">
    <summary>{T(["Private enquiries","వ్యక్తిగత ప్రశ్నలు","ಖಾಸಗಿ ಪ್ರಶ್ನೆಗಳು"])} ({rows.length})
      {!!waiting && <span>{waiting} {T(["to answer","జవాబివ్వాలి","ಉತ್ತರಿಸಬೇಕಿದೆ"])}</span>}
    </summary>
    <div className="market-actions">
      {tabs.map(([id,label])=><button key={id} type="button" className={tab===id?"chip chip-on":"chip"} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}
    </div>
    <small>{T(["Pending questions and the latest 50 replies. Refreshes every minute.","పెండింగ్ ప్రశ్నలు, తాజా 50 జవాబులు. ప్రతి నిమిషం నవీకరణ.","ಬಾಕಿ ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಇತ್ತೀಚಿನ 50 ಉತ್ತರಗಳು. ಪ್ರತಿ ನಿಮಿಷ ನವೀಕರಣ."])}</small>
    {error && <p role="alert">{error}</p>}
    {!items.length && <p>{T(["No enquiries here yet.","ఇంకా ప్రశ్నలు లేవు.","ಇನ್ನೂ ಪ್ರಶ್ನೆಗಳಿಲ್ಲ."])}</p>}
    {items.map(r=><article key={r.id}>
      <small>{r.sent?tabs[2][1]:tabs[1][1]} · {new Date(r.updated).toLocaleString(locale,{dateStyle:"medium",timeStyle:"short"})}</small>
      <strong>{r.title}</strong>
      <div>{T(questions[r.question])}</div>
      {r.reply ? <b>{T(["Reply","జవాబు","ಉತ್ತರ"])} · {T(replies[r.reply])}</b> : <>
        {r.status!=="available" ? <small>{T(["Listing unavailable","ప్రస్తుతం అందుబాటులో లేదు","ಸದ್ಯ ಲಭ್ಯವಿಲ್ಲ"])}</small> :
          r.sent ? <small>{T(["Waiting for a reply","జవాబు కోసం వేచి ఉంది","ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ"])}</small> :
          <div className="market-actions">{(["yes","no"] as const).map(reply=>
            <button type="button" className={reply==="yes"?"btn btn-small":"btn btn-small btn-quiet"} key={reply}
              disabled={busy} onClick={()=>act({kind:"answer",id:r.id,reply})}>{T(replies[reply])}</button>)}</div>}
        {r.sent && <button type="button" className="btn btn-small btn-quiet" disabled={busy}
          onClick={()=>act({kind:"withdraw",id:r.id})}>{T(["Withdraw question","ప్రశ్న వెనక్కి తీసుకోండి","ಪ್ರಶ್ನೆ ಹಿಂಪಡೆಯಿರಿ"])}</button>}
      </>}
      {r.completed_at && <strong role="status">{finished} · {when(r.completed_at)}</strong>}
      {!r.completed_at && r.reply==="yes" && r.status!=="closed" && (r.pickup || !rows.some(x=>x.post===r.post && x.pickup)) &&
        <MarketPickup T={T} locale={locale} plan={r.pickup} sent={r.sent} busy={busy}
          send={data=>act({kind:"pickup",id:r.id,data})}/>}
      {!r.sent && <HidePerson author={r.author}/>}
    </article>)}
  </details></>;
}
