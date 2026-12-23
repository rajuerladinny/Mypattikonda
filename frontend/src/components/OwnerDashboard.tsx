import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { OwnerReport } from "./Promo";

interface Details {
  phone:string|null; whatsapp:string|null; summary:string|null; description:string|null;
  hours:{label:string;value:string}[];
}
/** Before the page is on the site: three steps, and which of them are done or sent. */
export function OwnerSteps({current,pending,photos}:{current:Details;pending:Record<string,unknown>|null;photos:{live:boolean}[]}){
  const {lang,pick}=useLang();
  const t=(en:string,kn:string,te:string)=>lang==="kn"?kn:pick(en,te);
  const sent=(k:string)=>!!pending&&k in pending;
  const steps=[
    {to:"o-phone",label:t("Phone number customers can call","ಗ್ರಾಹಕರು ಕರೆ ಮಾಡುವ ಫೋನ್ ಸಂಖ್ಯೆ","కస్టమర్లు ఫోన్ చేసే నంబర్"),done:sent("phone")||!!current.phone},
    {to:"o-hours",label:t("Opening hours","ತೆರೆಯುವ ಸಮಯ","తెరిచే సమయాలు"),done:sent("hours")||current.hours.length>0},
    {to:"op-file",label:t("A photo of your shop","ನಿಮ್ಮ ಅಂಗಡಿಯ ಫೋಟೋ","మీ దుకాణం ఫోటో"),done:photos.length>0}
  ];
  const any=Object.keys(pending??{}).length>0||photos.some(x=>!x.live); // something waits for an editor
  return <section className="panel" aria-labelledby="owner-steps" data-testid="owner-not-live" style={{marginBottom:20}}>
    <h2 id="owner-steps" style={{marginTop:0}}>{any?t("We are checking your details","ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇವೆ","మీ వివరాలు పరిశీలిస్తున్నాం"):t("Your page isn't on the site yet","ನಿಮ್ಮ ಪುಟ ಇನ್ನೂ ಸೈಟ್‌ನಲ್ಲಿಲ್ಲ","మీ పేజీ ఇంకా సైట్‌లో లేదు")}</h2>
    <p>{any?t("Customers will see your page once we have checked them, usually within a day. You can still add what is missing.","ಪರಿಶೀಲಿಸಿದ ನಂತರ, ಸಾಮಾನ್ಯವಾಗಿ ಒಂದು ದಿನದಲ್ಲಿ, ಗ್ರಾಹಕರಿಗೆ ನಿಮ್ಮ ಪುಟ ಕಾಣುತ್ತದೆ. ಉಳಿದದ್ದನ್ನು ಈಗಲೂ ಸೇರಿಸಬಹುದು.","మేము పరిశీలించాక, సాధారణంగా ఒక రోజులో, కస్టమర్లకు మీ పేజీ కనిపిస్తుంది. మిగిలినవి ఇప్పుడు కూడా చేర్చవచ్చు.")
      :t("Three steps. One is enough to start. It is free.","ಮೂರು ಹಂತಗಳು. ಶುರು ಮಾಡಲು ಒಂದು ಸಾಕು. ಇದು ಉಚಿತ.","మూడు అంశాలు. మొదలుపెట్టడానికి ఒకటి చాలు. ఇది ఉచితం.")}</p>
    <ol style={{listStyle:"none",padding:0,margin:0,display:"grid",gap:8}}>{steps.map((x,i)=><li key={x.to} style={{display:"flex",gap:12,alignItems:"center"}}>
      <span aria-hidden="true" className={"grid h-8 w-8 flex-none place-items-center rounded-full font-bold "+(x.done?"bg-leaf-800 text-white":"bg-leaf-50 text-leaf-800")}>{x.done?"✓":i+1}</span>
      <a href={"#"+x.to} onClick={e=>{e.preventDefault();goTo(x.to);}}>{x.label}</a>
      {x.done&&<span className="small muted">{t("done","ಆಯಿತು","పూర్తి")}</span>}</li>)}</ol>
  </section>;
}

const goTo=(id:string)=>{const el=document.getElementById(id);el?.focus();el?.scrollIntoView({block:"center"});};

export function OwnerDashboard({ownerKey,current,pending}:{ownerKey:string;current:Details;pending:boolean}){
  const {lang,pick}=useLang();
  const t=(en:string,kn:string,te:string)=>lang==="kn"?kn:pick(en,te);
  const tasks=[
    {id:"o-phone",label:t("Phone","ಫೋನ್","ఫోన్"),done:current.phone?.trim()},
    {id:"o-whatsapp",label:"WhatsApp",done:current.whatsapp?.trim()},
    {id:"o-summary",label:t("Summary","ಸಾರಾಂಶ","సారాంశం"),done:current.summary?.trim()},
    {id:"o-desc",label:t("Description","ವಿವರಣೆ","వివరణ"),done:current.description?.trim()},
    {id:"o-hours",label:t("Opening hours","ಸಮಯ","సమయాలు"),done:current.hours.some(h=>h.value.trim())}
  ];
  const missing=tasks.filter(x=>!x.done);
  return <section aria-labelledby="owner-overview">
    <div className="rounded-3xl bg-leaf-800 p-5 text-white">
      <div className="flex items-center justify-between gap-3">
        <h2 id="owner-overview" className="m-0 !text-white">{t("Published profile","ಪ್ರಕಟಿತ ವಿವರಗಳು","ప్రచురించిన వివరాలు")}</h2>
        <strong>{tasks.length-missing.length}/{tasks.length}</strong>
      </div>
      <div className="my-3 flex gap-1" aria-hidden="true">
        {tasks.map((x,i)=><span key={x.id} className={"h-2 flex-1 rounded-full "+(i<tasks.length-missing.length?"bg-turmeric-400":"bg-white/30")}/>)}
      </div>
      {pending&&<p>{t("Changes awaiting review","ಬದಲಾವಣೆ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ","మార్పులు సమీక్షలో ఉన్నాయి")}</p>}
      {missing.length>0?<><p>{t("Complete these details","ಈ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ","ఈ వివరాలు చేర్చండి")}</p>
        <div className="flex flex-wrap gap-2">{missing.map(x=><button key={x.id} className="rounded-full bg-white px-4 py-2 font-bold text-leaf-800" onClick={()=>goTo(x.id)}>+ {x.label}</button>)}</div></>:
        <p>{t("All five details are published.","ಎಲ್ಲ ವಿವರಗಳು ಪ್ರಕಟವಾಗಿವೆ.","అన్ని వివరాలు ప్రచురించబడ్డాయి.")}</p>}
    </div>
    <div className="btn-row mt-4">
      <button className="btn" onClick={()=>goTo("o-phone")}>{t("Edit profile","ವಿವರ ಬದಲಿಸಿ","వివరాలు మార్చండి")}</button>
      <Link className="btn btn-ghost" to="/advertise">{t("Compare plans","ಯೋಜನೆ ಹೋಲಿಸಿ","ప్లాన్లు పోల్చండి")} →</Link>
    </div>
    <OwnerReport ownerKey={ownerKey}/>
  </section>;
}
