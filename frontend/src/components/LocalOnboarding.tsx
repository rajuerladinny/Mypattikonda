import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { placePath } from "../util";

export function BusinessLookup() {
  const { lang, pick } = useLang();
  const tr = (en:string,kn:string)=>lang==="kn" ? kn : en;
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const matches = useQuery({
    queryKey:["owner-search","bengaluru",term], enabled:term.length>=2,
    queryFn:()=>api.places({q:term,limit:12}),
  });
  const places = matches.data?.items.filter(p=>!p.is_fictional);
  return <section className="local-start" aria-labelledby="lookup-heading">
    <h2 id="lookup-heading">{tr("Already listed?", "ಈಗಾಗಲೇ ಪಟ್ಟಿಯಲ್ಲಿದೆಯೇ?")}</h2>
    <p>{tr("Find your business and request access. For a new listing, use the form below.", "ನಿಮ್ಮ ವ್ಯಾಪಾರ ಹುಡುಕಿ ಪ್ರವೇಶ ಕೇಳಿ. ಹೊಸ ಪಟ್ಟಿಗೆ ಕೆಳಗಿನ ಫಾರ್ಮ್ ಬಳಸಿ.")}</p>
    <form onSubmit={e=>{e.preventDefault();setTerm(name.trim());}}>
      <input className="input" type="search" maxLength={120} aria-label={tr("Business name","ವ್ಯಾಪಾರದ ಹೆಸರು")}
        placeholder={tr("Business name","ವ್ಯಾಪಾರದ ಹೆಸರು")} value={name} onChange={e=>{setName(e.target.value);setTerm("");}}/>
      <button className="btn" disabled={name.trim().length<2 || matches.isFetching}>{tr("Find my business","ನನ್ನ ವ್ಯಾಪಾರ ಹುಡುಕಿ")}</button>
    </form>
    {term && <div aria-live="polite">
      {matches.isLoading && <p>{tr("Searching…","ಹುಡುಕಲಾಗುತ್ತಿದೆ…")}</p>}
      {matches.isError && <button className="btn btn-quiet" onClick={()=>matches.refetch()}>{tr("Retry search","ಮತ್ತೆ ಹುಡುಕಿ")}</button>}
      {places?.length===0 && <p>{tr("No matches found. Check the spelling or start a new listing below.", "ಹೊಂದಾಣಿಕೆ ಇಲ್ಲ. ಹೆಸರು ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಹೊಸ ಪಟ್ಟಿ ಸೇರಿಸಿ.")}</p>}
      {places?.map(p=><Link className="local-match" key={p.slug} to={placePath(p)+"#claim-listing"}>
        <span><strong>{pick(p.name_en,p.name_te)}</strong> · {p.locality || p.landmark || pick(p.category.name_en,p.category.name_te)}</span>
        <span>{tr("View & claim","ನೋಡಿ ಮತ್ತು ಹಕ್ಕು ಕೇಳಿ")} →</span>
      </Link>)}
      {matches.data && matches.data.total>12 && <p>{tr("Showing the first 12 results. Try a more specific name.","ಮೊದಲ 12 ಫಲಿತಾಂಶಗಳು. ಹೆಚ್ಚು ನಿರ್ದಿಷ್ಟ ಹೆಸರು ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    </div>}
  </section>;
}

export function AssociationSteps({resident=false}:{resident?:boolean}) {
  const kn=useLang().lang==="kn";
  const steps=resident ? [
    ["Choose your association","ನಿಮ್ಮ ಸಂಘ ಆಯ್ಕೆ ಮಾಡಿ"],["Request access","ಪ್ರವೇಶ ಕೇಳಿ"],["Wait for approval","ಅನುಮೋದನೆಗೆ ಕಾಯಿರಿ"],
  ] : [
    ["Enter association details","ಸಂಘದ ವಿವರ ನಮೂದಿಸಿ"],["Take a verification call","ಪರಿಶೀಲನೆ ಕರೆ ಸ್ವೀಕರಿಸಿ"],["Receive a private link","ಖಾಸಗಿ ಲಿಂಕ್ ಪಡೆಯಿರಿ"],
  ];
  return <section className="local-start">
    <ol>{steps.map(([en,local],i)=><li key={en}><span>{i+1}</span>{kn?local:en}</li>)}</ol>
    <Link to={resident?"/society":"/society/space"}>{resident ?
      (kn?"ನೀವು ಸಮಿತಿಯ ಸದಸ್ಯರೇ? ಸಂಘ ನೋಂದಾಯಿಸಿ":"On the committee? Register your association") :
      (kn?"ನಿವಾಸಿಯೇ? ನಿಮ್ಮ ಸಂಘಕ್ಕೆ ಸೇರಿ":"Are you a resident? Join your association")} →</Link>
  </section>;
}
