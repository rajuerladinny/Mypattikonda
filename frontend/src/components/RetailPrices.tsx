import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { editorToken, request } from "../api";
import type { LocalRow } from "./areaData";
import { localMapUrl } from "./localRetail";

const items = [
  ["tomato","Tomato","ಟೊಮೇಟೊ"], ["onion","Onion","ಈರುಳ್ಳಿ"], ["potato","Potato","ಆಲೂಗಡ್ಡೆ"],
  ["carrot","Carrot","ಕ್ಯಾರೆಟ್"], ["rice-sona","Sona Masoori rice","ಸೋನ ಮಸೂರಿ ಅಕ್ಕಿ"],
  ["toor-dal","Toor dal","ತೊಗರಿ ಬೇಳೆ"], ["sugar","Sugar","ಸಕ್ಕರೆ"], ["atta","Wheat atta","ಗೋಧಿ ಹಿಟ್ಟು"]
];
type Quote = {ref_id:string; product:string; grams:number; paise:number};
type Feed = {day:string; quotes:Quote[]};
const key = "mana.kodigehalli.priceNotes.v1";
const money = (paise:number) => "₹"+(paise/100).toLocaleString("en-IN",{maximumFractionDigits:2});
const valid = (q:Quote) => q && Number.isInteger(q.grams) && q.grams>=10 && q.grams<=50000
  && Number.isInteger(q.paise) && q.paise>0 && q.paise<=10000000;

function readNotes(day:string):Quote[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    if(data?.day===day && Array.isArray(data.quotes)) return data.quotes.filter(valid);
  } catch { /* Storage may be unavailable. */ }
  return [];
}

export function RetailPrices({rows,kn,initial="tomato"}:{rows:LocalRow[];kn:boolean;initial?:string}) {
  const day = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
  return <Prices key={day+initial} initial={initial} day={day} rows={rows} kn={kn}/>;
}

function Prices({initial,day,rows,kn}:{initial:string;day:string;rows:LocalRow[];kn:boolean}) {
  const t=(en:string,k:string)=>kn?k:en;
  const [product,setProduct]=useState(initial);
  const [shop,setShop]=useState("");
  const [grams,setGrams]=useState("1000");
  const [price,setPrice]=useState("");
  const [notes,setNotes]=useState(()=>readNotes(day));
  const [storageError,setStorageError]=useState(false);
  const shops=rows.filter(r=>["kirana","fruit-veg-flowers"].includes(r.category));
  const client=useQueryClient();
  const queryKey=["retail-prices","bengaluru",day];
  const feed=useQuery({queryKey,queryFn:()=>request<Feed>("/retail-prices"),refetchInterval:60000,retry:1});
  const published=feed.data?.day===day?feed.data.quotes:[];
  const update=useMutation({
    mutationFn:(body:Quote|Pick<Quote,"product"|"ref_id">)=>request("/admin/retail-prices"+("grams" in body?"":"/remove"),{auth:true,body}),
    onSuccess:()=>client.invalidateQueries({queryKey})
  });
  const editor=!!editorToken.get();
  function save(ref:string,value?:Quote){
    const quotes=notes.filter(q=>q.product!==product||q.ref_id!==ref);
    if(value) quotes.push(value);
    try {
      localStorage.setItem(key,JSON.stringify({day,quotes}));
      setStorageError(false);
    } catch { setStorageError(true); }
    setNotes(quotes);
    setPrice("");
  }
  const results=shops.flatMap(r=>{
    const match=(q:Quote)=>q.product===product&&q.ref_id===r.id;
    const note=notes.find(match), checked=published.find(match);
    const q=note??checked;
    return q?[{r,q,note,checked,rate:Math.round(q.paise*1000/q.grams)}]:[];
  }).sort((a,b)=>a.rate-b.rate);
  const selected=shops.some(r=>r.id===shop)?shop:"";
  const entry={ref_id:selected,product,grams:Number(grams),paise:Math.round(Number(price)*100)};
  const ready=!!selected&&valid(entry)&&/^\d+(\.\d{1,2})?$/.test(price);
  return <section className="retail">
    <h2>{t("Grocery prices","ದಿನಸಿ ಬೆಲೆಗಳು")}</h2>
    <small>{t("Today","ಇಂದು")} · {day} IST · {t("Compare similar grades and brands.","ಒಂದೇ ಗುಣಮಟ್ಟ ಮತ್ತು ಬ್ರ್ಯಾಂಡ್ ಹೋಲಿಸಿ.")}</small>
    <div className="hg-chips">{items.map(([id,en,k])=>
      <button key={id} aria-pressed={id===product} onClick={()=>{setProduct(id);setPrice("");}}>{t(en,k)}</button>)}</div>
    {feed.isLoading&&<p>{t("Checking prices…","ಬೆಲೆ ಪರಿಶೀಲನೆ…")}</p>}
    {feed.isError&&<p role="alert">{t("Couldn’t refresh shop prices.","ಬೆಲೆ ಸಿಗಲಿಲ್ಲ.")} <button onClick={()=>feed.refetch()}>{t("Retry","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button></p>}
    <div aria-live="polite">
      {results.length<2&&!feed.isLoading&&<p className="hg-box">{results.length
        ?t("Add another shop to compare.","ಹೋಲಿಸಲು ಇನ್ನೊಂದು ಅಂಗಡಿ ಸೇರಿಸಿ.")
        :t("No prices here today. Add two shops to compare.","ಇಂದು ಬೆಲೆ ಇಲ್ಲ. ಹೋಲಿಸಲು ಎರಡು ಅಂಗಡಿ ಸೇರಿಸಿ.")}</p>}
      {results.map(({r,q,note,checked,rate})=><article className="hg-box" key={r.id}>
        <strong>{r.name}</strong>
        <div className="nt-between"><b>{money(rate)}/kg</b>
          {results.length>1&&rate===results[0].rate&&<strong>{t("Lowest listed","ಕನಿಷ್ಠ ಬೆಲೆ")}</strong>}</div>
        <small>{money(q.paise)} · {q.grams} g · {note?t("My note","ನನ್ನ ಟಿಪ್ಪಣಿ"):t("Editor checked","ಪರಿಶೀಲಿಸಲಾಗಿದೆ")}</small>
        {note&&checked&&<small>{t("Editor checked","ಪರಿಶೀಲಿಸಲಾಗಿದೆ")} · {money(checked.paise)} / {checked.grams} g</small>}
        <div className="hg-links"><a href={localMapUrl(r)} target="_blank" rel="noreferrer">{t("Map","ನಕ್ಷೆ")} ↗</a>
          {note&&<button onClick={()=>save(r.id)}>{t("Remove note","ಟಿಪ್ಪಣಿ ತೆಗೆದುಹಾಕಿ")}</button>}
          {editor&&checked&&<button disabled={update.isPending} onClick={()=>update.mutate({ref_id:r.id,product})}>{t("Withdraw","ಹಿಂಪಡೆಯಿರಿ")}</button>}</div>
      </article>)}
    </div>
    {!shops.length?<p>{t("Increase the radius to find shops.","ವ್ಯಾಪ್ತಿ ಹೆಚ್ಚಿಸಿ.")}</p>:
      <form className="hg-box" onSubmit={e=>{e.preventDefault();if(ready)save(selected,entry);}}>
        <strong>{t("Add or update a price","ಬೆಲೆ ಸೇರಿಸಿ ಅಥವಾ ಬದಲಿಸಿ")}</strong>
        <select aria-label={t("Shop","ಅಂಗಡಿ")} value={selected} required onChange={e=>{setShop(e.target.value);setPrice("");}}>
          <option value="">{t("Choose a shop","ಅಂಗಡಿ ಆಯ್ಕೆ ಮಾಡಿ")}</option>
          {shops.map(r=><option key={r.id} value={r.id}>{r.name} · {r.area}</option>)}
        </select>
        <div className="retail-fields">
          <label>{t("Weight (g)","ತೂಕ (g)")}<input type="number" inputMode="numeric" min="10" max="50000" required value={grams} onChange={e=>setGrams(e.target.value)}/></label>
          <label>{t("Pack price (₹)","ಬೆಲೆ (₹)")}<input type="number" inputMode="decimal" min=".01" max="100000" step=".01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
        </div>
        <button disabled={!ready}>{t("Save my note","ಟಿಪ್ಪಣಿ ಉಳಿಸಿ")}</button>
        <small>{t("Notes stay on this browser and count only today. Your note takes priority for that shop.","ಟಿಪ್ಪಣಿ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ. ಇಂದು ನಿಮ್ಮ ಬೆಲೆ ಮೊದಲು.")}</small>
        {storageError&&<small role="alert">{t("Temporary only. Storage unavailable.","ತಾತ್ಕಾಲಿಕ ಮಾತ್ರ.")}</small>}
        {editor&&<button type="button" disabled={!ready||update.isPending} onClick={()=>update.mutate(entry)}>{t("Publish checked price","ಪರಿಶೀಲಿಸಿದ ಬೆಲೆ ಪ್ರಕಟಿಸಿ")}</button>}
      </form>}
    {update.isError&&<p role="alert">{t("Could not change public prices.","ಬೆಲೆ ಬದಲಿಸಲು ಆಗಲಿಲ್ಲ.")}</p>}
  </section>;
}
