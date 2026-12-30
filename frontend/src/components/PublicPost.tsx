import { useState } from "react";
import { useLang } from "../i18n";
import { trackShare, type ShareCard } from "./shareCount";

export function PublicPost({caption,card,image}:{caption:string;card:ShareCard;image?:string}) {
  const {lang} = useLang();
  const t = (en:string,te:string,kn:string)=>lang==="te"?te:lang==="kn"?kn:en;
  const [copied,setCopied]=useState("");
  return <details className="public-post" style={{marginBlock:16}}>
    <summary style={{fontWeight:700,cursor:"pointer",paddingBlock:12}}>
      {t("Prepare a public post","పోస్ట్ సిద్ధం చేయండి","ಪೋಸ್ಟ್ ಸಿದ್ಧಪಡಿಸಿ")}
    </summary>
    {image && <img src={image} loading="lazy" width="1200" height="630" style={{width:"100%",maxWidth:500,height:"auto",borderRadius:16}} alt={t("Hyderabad trip card","హైదరాబాద్ యాత్ర కార్డు","ಹೈದರಾಬಾದ್ ಪ್ರವಾಸ ಕಾರ್ಡ್")}/>}
    <p style={{whiteSpace:"pre-line",overflowWrap:"anywhere",lineHeight:1.6}}>{caption}</p>
    <div className="btn-row">
      <button type="button" className="btn btn-primary" onClick={async()=>{
        try {await navigator.clipboard.writeText(caption);setCopied(caption);trackShare(card);}
        catch {setCopied("manual");}
      }}>{t("Copy caption","కాపీ చేయండి","ನಕಲಿಸಿ")}</button>
      {image && <a className="btn btn-secondary" download="mana-ooru-trip.jpg" href={image}>{t("Download card","కార్డు డౌన్‌లోడ్","ಕಾರ್ಡ್ ಡೌನ್‌ಲೋಡ್")}</a>}
    </div>
    <small role="status">{copied===caption?t("Copied","కాపీ అయింది","ನಕಲಿಸಲಾಗಿದೆ"):copied==="manual"?
      t("Select the text above to copy it.","పై వాక్యాలను ఎంచుకుని కాపీ చేయండి.","ಮೇಲಿನ ಪಠ್ಯವನ್ನು ಆರಿಸಿ ನಕಲಿಸಿ."):
      t("Review before sharing. Nothing posts automatically.","పంచుకునే ముందు చూడండి. స్వయంగా పోస్ట్ కాదు.","ಹಂಚುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ. ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಪ್ರಕಟವಾಗುವುದಿಲ್ಲ.")}</small>
  </details>;
}
