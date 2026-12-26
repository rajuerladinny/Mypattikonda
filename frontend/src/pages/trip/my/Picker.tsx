import { useState, type FormEvent } from "react";
import { StopPhoto } from "../Photos";
import { TRIP_LIST } from "../list";
import type { Stop, Text } from "../types";
import { NAME_LENGTH, OWN, roadKm, tidy, type Item } from "./plan";
import type { PhotoSpot } from "./spots";

const SHOWN = 12;
const plain = (text:string) => text.toLowerCase().replace(/[\s\p{P}]/gu,"");

/** Choose places: nearest first, by city or by name, or type a stop of your own. */
export function Picker({t,spots,loading,failed,retry,here,hereName,used,full,add,close}:{t:(v:Text)=>string;spots:PhotoSpot[];loading:boolean;failed:boolean;retry:()=>void;
  here?:[number,number];hereName:string;used:Set<string>;full:boolean;add:(item:Item)=>void;close:()=>void}) {
  const [group,setGroup] = useState("");
  const [q,setQ] = useState("");
  const [more,setMore] = useState(false);
  const [name,setName] = useState("");
  const [stay,setStay] = useState(60);
  const [said,setSaid] = useState("");
  const far = (s:PhotoSpot) => here && s.point ? roadKm(here,s.point) : Infinity;
  const wanted = plain(q);
  const found = spots.filter(s=>(!group || s.group===group) && (!wanted || s.name.some(n=>plain(n).includes(wanted))))
    .map(s=>({s,km:far(s)})).sort((a,b)=>a.km===b.km?0:a.km-b.km);
  const groups:[string,Text][] = [["",["All, nearest first","అన్నీ, దగ్గరివి ముందు","ಎಲ್ಲಾ, ಹತ್ತಿರದವು ಮೊದಲು"]],...TRIP_LIST.map((x):[string,Text]=>[x.slug,x.name]),
    ["towns",["Temples, forts and more","ఆలయాలు, కోటలు, మరిన్ని","ದೇವಸ್ಥಾನ, ಕೋಟೆ, ಇನ್ನಷ್ಟು"]]];
  const put = (item:Item,label:string) => { add(item); setSaid(t(["Added","కలిపాం","ಸೇರಿಸಲಾಗಿದೆ"])+": "+label); };
  const own = (e:FormEvent) => {
    e.preventDefault();
    const text = tidy(name).trim();
    if(!text || full) return;
    put({id:OWN,name:text,stay},text); setName("");
  };
  return <section className="my-pick" aria-label={t(["Add a place","ప్రదేశం కలపండి","ಸ್ಥಳ ಸೇರಿಸಿ"])}>
    <div className="hyd-top"><h3>{t(["Add a place","ప్రదేశం కలపండి","ಸ್ಥಳ ಸೇರಿಸಿ"])}</h3><button onClick={close}>{t(["Done","పూర్తి","ಮುಗಿದಿದೆ"])}</button></div>
    <input type="search" value={q} aria-label={t(["Search places","ప్రదేశాలు వెతకండి","ಸ್ಥಳ ಹುಡುಕಿ"])} placeholder={t(["Search: Yaganti, zoo, beach…","వెతకండి: యాగంటి, జూ, బీచ్…","ಹುಡುಕಿ: ಯಾಗಂಟಿ, ಮೃಗಾಲಯ…"])} onChange={e=>{setQ(e.target.value);setMore(false);}}/>
    <div className="my-chips">{groups.map(([id,label])=><button key={id} aria-pressed={group===id} onClick={()=>{setGroup(id);setMore(false);}}>{t(label)}</button>)}</div>
    {full && <p role="alert">{t(["This day is full. Use another day.","ఈ రోజు నిండింది. మరో రోజు వాడండి.","ಈ ದಿನ ತುಂಬಿದೆ. ಬೇರೆ ದಿನ ಬಳಸಿ."])}</p>}
    <p className="my-said" role="status">{said}</p>
    <ul>{found.slice(0,more?undefined:SHOWN).map(({s,km})=><li key={s.id}><button disabled={full} onClick={()=>put({id:s.id,stay:s.stay},t(s.name))}>
      <StopPhoto photo={s.photo} stop={s as unknown as Stop} small/>
      <span><strong>{t(s.name)}</strong><small>{km<Infinity ? t([`≈ ${Math.max(1,Math.round(km))} km from ${hereName}`,`${hereName} నుంచి ≈ ${Math.max(1,Math.round(km))} కి.మీ`,`${hereName}ನಿಂದ ≈ ${Math.max(1,Math.round(km))} ಕಿಮೀ`])
        : t(["You set the driving time","ప్రయాణ సమయం మీరు రాయాలి","ಪ್ರಯಾಣದ ಸಮಯ ನೀವು ಹಾಕಬೇಕು"])}</small></span>
      <b aria-hidden="true">{used.has(s.id)?"✓":"＋"}</b></button></li>)}</ul>
    {!found.length && !loading && <p>{t(["Not on our list. Type it below as your own stop.","మా జాబితాలో లేదు. కింద మీ సొంత స్టాప్‌గా రాయండి.","ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲ. ಕೆಳಗೆ ನಿಮ್ಮ ಸ್ವಂತ ನಿಲ್ದಾಣವಾಗಿ ಬರೆಯಿರಿ."])}</p>}
    {!more && found.length>SHOWN && <button className="my-more" onClick={()=>setMore(true)}>{t([`Show all ${found.length}`,`మొత్తం ${found.length} చూపు`,`ಎಲ್ಲಾ ${found.length} ತೋರಿಸಿ`])}</button>}
    {failed && <p role="alert">{t(["The towns' places didn't load.","ఊళ్ల ప్రదేశాలు లోడ్ కాలేదు.","ಊರುಗಳ ಸ್ಥಳಗಳು ಲೋಡ್ ಆಗಲಿಲ್ಲ."])} <button className="my-more" onClick={retry}>{t(["Try again","మళ్లీ ప్రయత్నించండి","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"])}</button></p>}
    <form onSubmit={own}><h4>{t(["Your own stop","మీ సొంత స్టాప్","ನಿಮ್ಮ ಸ್ವಂತ ನಿಲ್ದಾಣ"])}</h4>
      <label>{t(["Name","పేరు","ಹೆಸರು"])}<input type="text" maxLength={NAME_LENGTH} value={name} placeholder={t(["Uncle's house, lunch…","మామయ్య ఇల్లు, భోజనం…","ಮಾವನ ಮನೆ, ಊಟ…"])} onChange={e=>setName(tidy(e.target.value))}/></label>
      <label>{t(["Time there","అక్కడ సమయం","ಅಲ್ಲಿನ ಸಮಯ"])}<select value={stay} onChange={e=>setStay(+e.target.value)}>{[30,60,90,120,180,240,360].map(m=><option key={m} value={m}>
        {m<60?t([`${m} min`,`${m} నిమి`,`${m} ನಿಮಿ`]):t([`${m/60} h`,`${m/60} గం`,`${m/60} ಗಂ`])}</option>)}</select></label>
      <button className="my-main" disabled={!name.trim() || full}>{t(["Add","కలపండి","ಸೇರಿಸಿ"])}</button></form>
  </section>;
}
