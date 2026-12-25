import { forApp } from "../inApp";
import {useState} from "react";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {Link} from "react-router-dom";
import {request} from "../api";
import {categoryLabel} from "./PilotStart";

type Entry={category:string;count:number};
type Poll={week:string;through:string;needs:Entry[]};
type Receipt={week:string;token:string;category:string|null;radius:number};
export const categories=forApp(["kirana","pharmacies","schools","colleges","tuition-preschools","bakeries","fruit-veg-flowers","hospitals","auto-repair","transport-stops"]);
const storage="mana.kodigehalli.request.v1";
function receipt():Receipt|null{
  try{
    const r=JSON.parse(localStorage.getItem(storage)??"null");
    return r&&/^[a-f0-9]{32}$/.test(r.token)&&(!r.category||categories.includes(r.category))?r:null;
  }catch{return null;}
}

export function useDemand(radius:number){
  return useQuery({queryKey:["neighbour-needs","bengaluru",radius],
    queryFn:()=>request<Poll>("/neighbour-needs",{params:{radius}}),refetchInterval:60000,retry:1});
}

export function DemandRadar({kn,radius,initial=""}:{kn:boolean;radius:number;initial?:string}){
  const t=(en:string,k:string)=>kn?k:en;
  const client=useQueryClient();
  const [saved,setSaved]=useState(receipt);
  const [category,setCategory]=useState(initial);
  const query=useDemand(radius);
  const poll=query.data;
  const mine=saved?.week===poll?.week?saved:null;
  const change=useMutation({
    mutationFn:async(next:string|null)=>{
      if(!poll)throw Error();
      const last=receipt();
      const token=last?.week===poll.week?last.token:crypto.randomUUID().replaceAll("-","");
      const data={week:poll.week,category:next,radius,token};
      // Reserve the withdrawal key before the first request, including on a network retry.
      if(last?.week!==poll.week)localStorage.setItem(storage,JSON.stringify({...data,category:null}));
      await request("/neighbour-needs",{body:data});
      localStorage.setItem(storage,JSON.stringify(data));
      return data;
    },
    onSuccess:data=>{setSaved(data);setCategory("");},
    onSettled:()=>client.invalidateQueries({queryKey:["neighbour-needs"]})
  });
  return <section className="radar" aria-labelledby="need-title">
    <h2 id="need-title">{t("Neighbourhood demand radar","ಸ್ಥಳೀಯ ಬೇಡಿಕೆ")}</h2>
    <p>{t("What would you like closer to home?","ಮನೆಯ ಬಳಿ ಯಾವುದು ಬೇಕು?")} · {radius} km</p>
    {query.isError?<button className="hg-cta" onClick={()=>query.refetch()}>{t("Reload requests","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")} ↻</button>:!poll?<small>…</small>:<>
      <div className="rounded-2xl bg-leaf-800 p-4 text-white">
        <strong>{t("Kodigehalli · This week","ಕೊಡಿಗೇಹಳ್ಳಿ · ಈ ವಾರ")}</strong>
        <div className="text-sm">{t("Through","ಕೊನೆಯ ದಿನ")} {poll.through} IST · {radius} km</div>
        {poll.needs.map(n=><div className="mt-4" key={n.category}>
          <div className="flex justify-between gap-3"><span>{categoryLabel(n.category,kn)}</span><b>{n.count}</b></div>
          <div className="mt-1 h-2 rounded-full bg-white/20"><div className="h-full rounded-full bg-turmeric-400" style={{width:100*n.count/poll.needs[0].count+"%"}}/></div>
        </div>)}
        {!poll.needs.length&&<div className="my-3">{t("No category has reached three requests yet.","ಇನ್ನೂ ಮೂರು ವಿನಂತಿಗಳು ಬಂದಿಲ್ಲ.")}</div>}
      </div>
      <small className="mt-2">{t("Counts show requests at this radius, not unique residents or missing shops. Categories appear from three requests.","ಈ ವ್ಯಾಪ್ತಿಯ ವಿನಂತಿಗಳು ಮಾತ್ರ. ಕನಿಷ್ಠ ಮೂರು ವಿನಂತಿಗಳ ಬಳಿಕ ಕಾಣುತ್ತವೆ.")}</small>
      <div className="nt-panel">
        <strong>{t("Your weekly request","ಈ ವಾರದ ನಿಮ್ಮ ಆಯ್ಕೆ")}</strong>
        {mine?.category&&<p role="status">{categoryLabel(mine.category,kn)} · {mine.radius} km ✓</p>}
        <select className="hg-find" aria-label={t("Requested service","ಬೇಕಾದ ಸೇವೆ")} value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="">{t("Choose one service","ಸೇವೆ ಆಯ್ಕೆ ಮಾಡಿ")}</option>
          {categories.map(c=><option key={c} value={c}>{categoryLabel(c,kn)}</option>)}
        </select>
        <small>{t("One choice across all radii per browser each week. Shares category, radius and a random weekly key. No GPS or search text.","ಪ್ರತಿ ಬ್ರೌಸರ್‌ಗೆ ವಾರಕ್ಕೆ ಒಂದು ಆಯ್ಕೆ. ವಿಭಾಗ, ವ್ಯಾಪ್ತಿ ಮತ್ತು ವಾರದ ಕೀ ಮಾತ್ರ.")}</small>
        <button className="hg-cta disabled:opacity-50" disabled={!category||change.isPending} onClick={()=>change.mutate(category)}>
          {mine?.category?t("Replace request","ಆಯ್ಕೆ ಬದಲಿಸಿ"):t("Add my request","ವಿನಂತಿ ಸೇರಿಸಿ")} · {radius} km</button>
        {mine?.category&&<button disabled={change.isPending} onClick={()=>change.mutate(null)}>{t("Withdraw request","ಹಿಂಪಡೆಯಿರಿ")}</button>}
        {change.isError&&<p role="alert">{t("Could not confirm your change. Check storage and connection, then retry.","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
      </div>
      <Link to="/add-place">{t("Know a missing business? Suggest it","ಹೊಸ ಅಂಗಡಿ ಸೂಚಿಸಿ")} →</Link>
    </>}
  </section>;
}
