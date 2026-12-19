import { useEffect, useRef, useState } from "react";

type Recognition = {
  lang:string;
  onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
  onerror:()=>void;
  onend:()=>void;
  start:()=>void;
  abort:()=>void;
};
type Engine = new()=>Recognition;

export function AskVoice({kn,fill}:{kn:boolean;fill:(value:string)=>void}){
  const api=window as Window & {SpeechRecognition?:Engine;webkitSpeechRecognition?:Engine};
  const Engine=api.SpeechRecognition??api.webkitSpeechRecognition;
  const [language,setLanguage]=useState(kn?"kn-IN":"en-IN");
  const [listening,setListening]=useState(false);
  const [message,setMessage]=useState("");
  const current=useRef<Recognition|null>(null);
  const t=(en:string,k:string)=>kn?k:en;
  useEffect(()=>()=>{const r=current.current;current.current=null;r?.abort();},[]);
  if(!Engine) return <small>{t("Voice unavailable here. Type in English, ಕನ್ನಡ or తెలుగు.","ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಟೈಪ್ ಮಾಡಿ.")}</small>;
  function cancel(){
    const r=current.current;
    current.current=null;
    r?.abort();
    setListening(false);
    setMessage("");
  }
  function listen(){
    if(!Engine)return;
    const failure=t("Voice input failed. Please type or retry.","ಧ್ವನಿ ಸಿಗಲಿಲ್ಲ. ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.");
    setMessage("");
    try {
      const session=new Engine();
      current.current=session;
      session.lang=language;
      session.onresult=e=>{
        if(current.current!==session)return;
        const value=e.results[0]?.[0]?.transcript.trim();
        if(!value||value.length>120){setMessage(t("Try a shorter question.","ಚಿಕ್ಕ ಪ್ರಶ್ನೆ ಕೇಳಿ."));return;}
        fill(value);
        setMessage(t("Check the words above, then tap Ask.","ಮೇಲಿನ ಪದಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ನಂತರ ಕೇಳಿ."));
      };
      session.onerror=()=>{if(current.current===session){cancel();setMessage(failure);}};
      session.onend=()=>{if(current.current===session){current.current=null;setListening(false);}};
      setListening(true);
      session.start();
    }catch{cancel();setMessage(failure);}
  }
  return <details onToggle={e=>{if(!e.currentTarget.open)cancel();}}>
    <summary className="cursor-pointer py-2 font-bold">{t("Voice search","ಧ್ವನಿ ಹುಡುಕಾಟ")}</summary>
    <small>{t("Your browser may process audio online. Start only when ready.","ನಿಮ್ಮ ಬ್ರೌಸರ್ ಧ್ವನಿಯನ್ನು ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಸಂಸ್ಕರಿಸಬಹುದು.")}</small>
    <div className="hg-chips">
      <select aria-label={t("Speech language","ಧ್ವನಿ ಭಾಷೆ")} disabled={listening} value={language} onChange={e=>setLanguage(e.target.value)}>
        <option value="en-IN">English</option><option value="kn-IN">ಕನ್ನಡ</option><option value="te-IN">తెలుగు</option>
      </select>
      <button onClick={listening?cancel:listen}>{listening?t("Listening · Cancel","ಆಲಿಸುತ್ತಿದೆ · ರದ್ದು"):t("Start speaking","ಮಾತನಾಡಿ")}</button>
    </div>
    {message&&<small role="status">{message}</small>}
  </details>;
}
