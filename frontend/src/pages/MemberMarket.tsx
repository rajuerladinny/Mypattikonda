import { useEffect, useState } from "react";
import { ooruSlug } from "../ooru";
import "./member-market.css";

type T = (words:[string,string,string])=>string;
const trades = {
  sell:["Sell","అమ్మండి","ಮಾರಾಟ"], buy:["Buy","కొనండి","ಖರೀದಿ"],
  rent:["Rent","అద్దె","ಬಾಡಿಗೆ"], exchange:["Exchange","మార్పిడి","ವಿನಿಮಯ"],
} satisfies Record<string,[string,string,string]>;
const states = {
  available:["Available","అందుబాటులో ఉంది","ಲಭ್ಯವಿದೆ"],
  reserved:["Reserved","రిజర్వ్ అయింది","ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ"],
  closed:["Closed","ముగిసింది","ಮುಕ್ತಾಯ"],
} satisfies Record<string,[string,string,string]>;
const periods = {day:["Per day","రోజుకు","ದಿನಕ್ಕೆ"],month:["Per month","నెలకు","ತಿಂಗಳಿಗೆ"]} satisfies Record<string,[string,string,string]>;
type Trade=keyof typeof trades;
type Status=keyof typeof states;
export type Market={trade:Trade;title:string;price:number|null;period:keyof typeof periods|null;status:Status;has_photo:boolean};
export type OfferPost={id:number;market?:Market|null;body:string;can_remove:boolean};
export const emptyFilter={trade:"",status:"",term:"",max:""};
type Filters=typeof emptyFilter;

function options(table:Record<string,[string,string,string]>,T:T){
  return Object.entries(table).map(([key,label])=><option key={key} value={key}>{T(label)}</option>);
}

export function matchesMarket(p:OfferPost,f:Filters){
  const m=p.market;
  const legacy=p.body.match(/^\[(Buy|Sell|Rent|Exchange)\]/i)?.[1]?.toLowerCase();
  return (!f.trade || (m?.trade??legacy)===f.trade) && (!f.status || m?.status===f.status)
    && (!f.max || (m?.price!=null && m.price<=Number(f.max)))
    && [m?.title,p.body].some(v=>v?.toLowerCase().includes(f.term.trim().toLowerCase()));
}

export function MarketFilters({T,value,onChange}:{T:T;value:Filters;onChange:(v:Filters)=>void}){
  const set=(k:keyof Filters)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>onChange({...value,[k]:e.target.value});
  const search=T(["Find an item","వస్తువు వెతకండి","ವಸ್ತು ಹುಡುಕಿ"]);
  const max=T(["Max ₹","గరిష్ఠ ₹","ಗರಿಷ್ಠ ₹"]);
  return <div className="market-grid">
    <input className="input" type="search" aria-label={search} placeholder={search} value={value.term} onChange={set("term")}/>
    <input className="input" type="number" min="0" aria-label={max} placeholder={max} value={value.max} onChange={set("max")}/>
    <select className="input" aria-label={T(["Filter type","రకం","ಪ್ರಕಾರ"])} value={value.trade} onChange={set("trade")}>
      <option value="">{T(["All types","అన్ని రకాలు","ಎಲ್ಲ ಪ್ರಕಾರಗಳು"])}</option>{options(trades,T)}
    </select>
    <select className="input" aria-label={T(["Filter status","స్థితి","ಸ್ಥಿತಿ"])} value={value.status} onChange={set("status")}>
      <option value="">{T(["All statuses","అన్ని స్థితులు","ಎಲ್ಲ ಸ್ಥಿತಿಗಳು"])}</option>{options(states,T)}
    </select>
  </div>;
}

export function ListingFields({T}:{T:T}){
  const [rent,setRent]=useState(false);
  return <fieldset className="market-grid">
    <legend>{T(["Members only · Item details","సభ్యులకు మాత్రమే · వివరాలు","ಸದಸ್ಯರಿಗೆ ಮಾತ್ರ · ವಿವರಗಳು"])}</legend>
    <label>{T(["Listing type","రకం","ಪ್ರಕಾರ"])}
      <select name="trade" className="input" onChange={e=>setRent(e.target.value==="rent")}>{options(trades,T)}</select>
    </label>
    <label>{T(["Item","వస్తువు","ವಸ್ತು"])}<input className="input" name="title" required minLength={2} maxLength={80} pattern=".*\S.*"/></label>
    <label>{T(["Price or budget (₹)","ధర లేదా బడ్జెట్ (₹)","ಬೆಲೆ ಅಥವಾ ಬಜೆಟ್ (₹)"])}
      <input name="price" className="input" type="number" min="0" max="99999999" placeholder={T(["Optional","ఐచ్ఛికం","ಐಚ್ಛಿಕ"])}/>
    </label>
    {rent && <label>{T(["Rental period","అద్దె కాలం","ಬಾಡಿಗೆ ಅವಧಿ"])}
      <select name="period" className="input">{options(periods,T)}</select></label>}
    <label className="market-file">{T(["Photo · optional, up to 8 MB","ఫోటో · 8 MB వరకు","ಫೋಟೋ · 8 MB ವರೆಗೆ"])}
      <input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/>
    </label>
  </fieldset>;
}

export async function listingData(data:FormData,T:T){
  const price=data.get("price");
  const market={trade:data.get("trade"),title:data.get("title"),price:price?Number(price):null,period:data.get("period")};
  const file=data.get("photo");
  if(!(file instanceof File) || !file.size) return {market};
  const error=new Error(T(["Choose a JPEG, PNG or WebP up to 8 MB.","8 MB లోపు JPEG, PNG లేదా WebP ఎంచుకోండి.","8 MB ಒಳಗಿನ JPEG, PNG ಅಥವಾ WebP ಆಯ್ಕೆಮಾಡಿ."]));
  if(file.size>8*1024*1024 || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw error;
  const bitmap=await createImageBitmap(file).catch(()=>{throw error});
  try {
    const canvas=document.createElement("canvas");
    const scale=Math.min(1,800/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext("2d");
    if(!ctx) throw error;
    ctx.fillStyle="white";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return {market,photo:canvas.toDataURL("image/jpeg",.8).split(",")[1]};
  } finally {bitmap.close()}
}

function PrivatePhoto({id,title,who,T}:{id:number;title:string;who:Record<string,string>;T:T}){
  const [open,setOpen]=useState(false);
  const [url,setUrl]=useState("");
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    let objectUrl="";
    fetch("/api/society/space/posts/"+id+"/photo",{cache:"no-store",signal:controller.signal,headers:{...who,"X-Location":ooruSlug()}})
      .then(r=>r.ok?r.blob():Promise.reject())
      .then(blob=>{if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl)}})
      .catch(()=>{if(!controller.signal.aborted)setUrl("error")});
    return ()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl)};
  },[open,id,who]);
  return <>
    <button className="btn btn-small btn-quiet" aria-expanded={open} onClick={()=>{setUrl("");setOpen(!open)}}>
      {open?T(["Hide photo","ఫోటో దాచు","ಫೋಟೋ ಮರೆಮಾಡಿ"]):T(["View photo","ఫోటో చూడండి","ಫೋಟೋ ನೋಡಿ"])}
    </button>
    {open && (url==="error"?<span role="alert">{T(["Photo unavailable","ఫోటో అందుబాటులో లేదు","ಫೋಟೋ ಲಭ್ಯವಿಲ್ಲ"])}</span>:
      url?<img src={url} alt={title}/>:<span role="status">…</span>)}
  </>;
}

export function ListingCard({post,who,T,change,busy}:{post:OfferPost;who:Record<string,string>;T:T;change:(s:string)=>void;busy:boolean}){
  const m=post.market;
  if(!m)return null;
  return <div className="market-card">
    <small>{T(trades[m.trade])} · {T(states[m.status])}</small>
    <strong>{m.title}</strong>
    {m.price!=null && <b>₹{m.price.toLocaleString("en-IN")} {m.period?T(periods[m.period]):""}</b>}
    {post.can_remove && <label>{T(["Availability","లభ్యత","ಲಭ್ಯತೆ"])}
      <select className="input" disabled={busy} value={m.status} onChange={e=>change(e.target.value)}>{options(states,T)}</select>
    </label>}
    {m.has_photo && <PrivatePhoto id={post.id} title={m.title} who={who} T={T}/>}
  </div>;
}
