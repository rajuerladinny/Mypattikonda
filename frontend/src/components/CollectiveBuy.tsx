import {Savings} from "./Savings";
import {useState} from "react";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {request} from "../api";

type Words=[string,string,string];
type Props={who:Record<string,string>;admin:boolean;T:(words:Words)=>string};
type Terms={minimum_kg:number;paise_per_kg:number};
type Pool={week:string;through:string;mine:Record<string,number>;
  totals:Record<string,{kg:number;members:number}>;quotes:Record<string,Terms>};
const products:Record<string,Words>={
  tomato:["Tomatoes","టమాటాలు","ಟೊಮೇಟೊ"],onion:["Onions","ఉల్లిపాయలు","ಈರುಳ್ಳಿ"],
  potato:["Potatoes","బంగాళాదుంపలు","ಆಲೂಗಡ್ಡೆ"],carrot:["Carrots","క్యారెట్లు","ಕ್ಯಾರೆಟ್"],
  "rice-sona":["Sona Masoori rice","సోనా మసూరి బియ్యం","ಸೋನ ಮಸೂರಿ ಅಕ್ಕಿ"],
  "toor-dal":["Toor dal","కందిపప్పు","ತೊಗರಿ ಬೇಳೆ"],sugar:["Sugar","చక్కెర","ಸಕ್ಕರೆ"],atta:["Wheat atta","గోధుమ పిండి","ಗೋಧಿ ಹಿಟ್ಟು"]
};
const path="/society/space/pool";
const money=(p:number)=>"₹"+(p/100).toLocaleString("en-IN",{maximumFractionDigits:2});

export function CollectiveBuy(props:Props){
  const [open,setOpen]=useState(()=>["buy","savings"].includes(new URLSearchParams(location.search).get("show")??""));
  return <section className="panel my-4" aria-label="Collective buying">
    <button className="flex w-full items-center justify-between font-bold" aria-expanded={open} onClick={()=>setOpen(!open)}>
      {props.T(["Buy together","కలిసి కొందాం","ಒಟ್ಟಿಗೆ ಖರೀದಿಸಿ"])} <span>{open?"−":"+"}</span>
    </button>
    {open&&<WeeklyPool {...props}/>}
  </section>;
}

function WeeklyPool(props:Props){
  const {T,who}=props;
  const [product,setProduct]=useState("tomato");
  const q=useQuery({queryKey:["weekly-pool",who],queryFn:()=>request<Pool>(path,{headers:who}),
    retry:false,gcTime:0,refetchInterval:60000,refetchOnWindowFocus:"always"});
  if(q.isError)return <button className="btn" onClick={()=>q.refetch()}>{T(["Reload group","మళ్లీ ప్రయత్నించండి","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"])}</button>;
  if(!q.data)return <p>…</p>;
  const pool=q.data;
  return <>
    <p className="small">{T(["Interest only. No order or payment. Resets after Sunday.","ఆసక్తి మాత్రమే. చెల్లింపు లేదు. ఆదివారం వరకు.","ಆಸಕ್ತಿ ಮಾತ್ರ. ಪಾವತಿ ಇಲ್ಲ. ಭಾನುವಾರದವರೆಗೆ."])} · {pool.through} IST</p>
    <select aria-label={T(["Grocery","సరుకు","ದಿನಸಿ"])} className="input" value={product} onChange={e=>setProduct(e.target.value)}>
      {Object.entries(products).map(([key,words])=><option key={key} value={key}>{T(words)} · {pool.totals[key]?.kg??0} kg</option>)}
    </select>
    <PoolItem key={pool.week+product} {...props} pool={pool} product={product}/>
    {!props.admin && who["X-Member-Key"] && <Savings key={who["X-Member-Key"]} member={who["X-Member-Key"]} names={products} product={product} T={T}/>}
  </>;
}

function PoolItem({who,admin,T,pool,product}:Props&{pool:Pool;product:string}){
  const {kg,members}=pool.totals[product]??{kg:0,members:0};
  const mine=pool.mine[product]??0;
  const terms=pool.quotes[product];
  const [amount,setAmount]=useState(String(mine||1));
  const [rate,setRate]=useState("");
  const [minimum,setMinimum]=useState("");
  const [copied,setCopied]=useState("");
  const client=useQueryClient();
  const save=useMutation({
    mutationFn:(value:{kg:number}|{terms:Terms|null})=>request(path+("kg" in value?"/interest":"/quote"),{
      headers:who,body:{week:pool.week,product,...value}
    }),
    onSuccess:()=>{setMinimum("");setRate("");},
    onSettled:()=>client.invalidateQueries({queryKey:["weekly-pool",who]})
  });
  const wait=save.isPending;
  const left=terms?Math.max(0,terms.minimum_kg-kg):0;
  const draft=T([`Can you quote your price per kg for ${kg} kg of ${T(products[product])}? Please include delivery fees and validity. Enquiry only.`,
    `${T(products[product])} ${kg} kg ధర, డెలివరీ ఖర్చు, గడువు తెలపండి. విచారణ మాత్రమే.`,
    `${T(products[product])} ${kg} kg ಬೆಲೆ, ವಿತರಣಾ ವೆಚ್ಚ ಮತ್ತು ಅವಧಿ ತಿಳಿಸಿ. ವಿಚಾರಣೆ ಮಾತ್ರ.`]);
  return <>
    <div className="my-4 rounded-2xl bg-leaf-800 p-4 text-white" aria-live="polite">
      <strong className="text-2xl">{kg} kg</strong> · {members} {T(["members","సభ్యులు","ಸದಸ್ಯರು"])}
      {terms?<><div className="mt-2">{T(["Association quote","సంఘం ధర","ಸಂಘದ ಬೆಲೆ"])} · {money(terms.paise_per_kg)}/kg</div>
        <div className="my-3 h-2 rounded-full bg-white/20"><div className="h-full rounded-full bg-turmeric-400" style={{width:Math.min(100,100*kg/terms.minimum_kg)+"%"}}/></div>
        <b>{terms.minimum_kg} kg · {left?left+" kg "+T(["more needed","ఇంకా కావాలి","ಇನ್ನೂ ಬೇಕು"]):T(["Minimum reached","లక్ష్యం చేరింది","ಗುರಿ ತಲುಪಿದೆ"])}</b>
        {mine>0&&<div>{T(["Your estimate if confirmed","ధర కుదిరితే మీ అంచనా","ದೃಢಪಟ್ಟರೆ ನಿಮ್ಮ ಅಂದಾಜು"])} · {money(mine*terms.paise_per_kg)}</div>}
      </>:<div>{T(["No group quote yet","ధర ఇంకా లేదు","ಇನ್ನೂ ಬೆಲೆ ಇಲ್ಲ"])}</div>}
    </div>
    {admin?<><p className="small">{T(["Request a supplier quote. Copying sends nothing.","ధర అడగడానికి కాపీ చేయండి.","ಬೆಲೆ ವಿಚಾರಿಸಲು ನಕಲಿಸಿ."])}</p>
      {kg>0&&<><p className="select-text">{draft}</p>
        <button className="btn btn-quiet" onClick={async()=>{try{await navigator.clipboard.writeText(draft);setCopied(draft);}catch{setCopied("manual");}}}>
          {copied===draft?T(["Copied","కాపీ అయింది","ನಕಲಿಸಲಾಗಿದೆ"]):copied==="manual"?T(["Select text above","పై వాక్యం ఎంచుకోండి","ಮೇಲಿನ ಪಠ್ಯ ಆರಿಸಿ"]):T(["Copy enquiry","కాపీ","ನಕಲಿಸಿ"])}</button></>}
      <div className="my-3 grid grid-cols-2 gap-2">
        <label>{T(["Minimum kg","కనీసం kg","ಕನಿಷ್ಠ kg"])}<input className="input" inputMode="numeric" type="number" min={1} max={10000} value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>
        <label>₹ / kg<input className="input" type="number" inputMode="decimal" min=".01" step=".01" max="10000" value={rate} onChange={e=>setRate(e.target.value)}/></label>
      </div>
      <button className="btn" disabled={wait||!Number.isInteger(+minimum)||+minimum<1||+minimum>10000||!/^\d+(\.\d{1,2})?$/.test(rate)||+rate<=0||+rate>10000}
        onClick={()=>save.mutate({terms:{minimum_kg:+minimum,paise_per_kg:Math.round(+rate*100)}})}>{T(["Publish quote","ధర ప్రకటించండి","ಬೆಲೆ ಪ್ರಕಟಿಸಿ"])}</button>
      {terms&&<button className="btn btn-quiet" disabled={wait} onClick={()=>save.mutate({terms:null})}>{T(["Remove quote","ధర తొలగించు","ಬೆಲೆ ತೆಗೆದುಹಾಕಿ"])}</button>}
    </>:<>
      <label>{T(["Your interest (1–25 kg)","మీ పరిమాణం (1–25 kg)","ನಿಮ್ಮ ಪ್ರಮಾಣ (1–25 kg)"])}
        <input className="input" type="number" inputMode="numeric" min="1" max="25" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <p className="small">{T(["Only totals are shared. Confirm availability and delivery separately with your association.","మొత్తం మాత్రమే కనిపిస్తుంది. వివరాలు సంఘంతో నిర్ధారించండి.","ಒಟ್ಟು ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ವಿವರ ಸಂಘದೊಂದಿಗೆ ದೃಢಪಡಿಸಿ."])}</p>
      <div className="btn-row"><button className="btn" disabled={wait||!Number.isInteger(+amount)||+amount<1||+amount>25||mine===+amount} onClick={()=>save.mutate({kg:+amount})}>
        {mine?T(["Update interest","మార్చండి","ಬದಲಿಸಿ"]):T(["Join pool","చేరండి","ಸೇರಿ"])}</button>
        {mine>0&&<button className="btn btn-quiet" disabled={wait} onClick={()=>save.mutate({kg:0})}>{T(["Withdraw","తొలగించు","ಹಿಂಪಡೆಯಿರಿ"])} · {mine} kg</button>}</div>
    </>}
    {save.isError&&<p role="alert">{T(["Could not confirm. Check the latest total and retry.","మళ్ళీ ప్రయత్నించండి.","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."])}</p>}
  </>;
}
