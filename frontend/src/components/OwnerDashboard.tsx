import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { OwnerReport } from "./Promo";

interface Details {
  phone:string|null; whatsapp:string|null; summary:string|null; description:string|null;
  hours:{label:string;value:string}[];
}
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
  const focus=(id:string)=>{const el=document.getElementById(id);el?.focus();el?.scrollIntoView({block:"center"});};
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
        <div className="flex flex-wrap gap-2">{missing.map(x=><button key={x.id} className="rounded-full bg-white px-4 py-2 font-bold text-leaf-800" onClick={()=>focus(x.id)}>+ {x.label}</button>)}</div></>:
        <p>{t("All five details are published.","ಎಲ್ಲ ವಿವರಗಳು ಪ್ರಕಟವಾಗಿವೆ.","అన్ని వివరాలు ప్రచురించబడ్డాయి.")}</p>}
    </div>
    <div className="btn-row mt-4">
      <button className="btn" onClick={()=>focus("o-phone")}>{t("Edit profile","ವಿವರ ಬದಲಿಸಿ","వివరాలు మార్చండి")}</button>
      <Link className="btn btn-ghost" to="/advertise">{t("Compare plans","ಯೋಜನೆ ಹೋಲಿಸಿ","ప్లాన్లు పోల్చండి")} →</Link>
    </div>
    <OwnerReport ownerKey={ownerKey}/>
  </section>;
}
