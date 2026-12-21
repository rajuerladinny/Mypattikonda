import { businessAliases } from "./businessAliases";
import { ShopIcon } from "./ShopIcon";
import { useLang } from "../i18n";
import type { PlaceCard } from "../api";

// Local directions supplied by residents. No inferred coordinates, hours or verification.
export const residentTips = [{
  name:"Q-Mart", landmark:"Opposite Sowmya Sankalp Apartment", kn:"ಸೌಮ್ಯ ಸಂಕಲ್ಪ್ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಎದುರು",
  placeId:"ChIJico9iDsRrjsRHGiUMA2YBo4",
}];
const key=(s:string)=>s.toLowerCase().replace(/[\s.-]+/g,"");
export function ResidentShops({term="",verified}:{term?:string;verified:PlaceCard[]}) {
  const kn=useLang().lang==="kn";
  const matches=residentTips.filter(s=>[s.name, ...businessAliases(s.name)].some(n => key(n).includes(key(term))) && !verified.some(v=>key(v.name_en)===key(s.name)));
  if(!matches.length) return null;
  return <aside className="my-4 rounded-2xl border border-clay bg-white p-4" data-testid="resident-shops">
    <small className="muted">{kn?"ನಿವಾಸಿಗಳ ಮಾಹಿತಿ · ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ":"Resident tip · Not yet verified"}</small>
    {matches.map(s=><div className="mt-2 flex flex-wrap items-center justify-between gap-2" key={s.placeId}>
      <div className="tip-shop"><ShopIcon kind="store"/><div><strong>{s.name}</strong><div className="small">{kn?s.kn:s.landmark}</div></div></div>
      <a className="btn btn-small btn-quiet" target="_blank" rel="noreferrer"
         href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(s.name+" Kodigehalli Bengaluru")+"&query_place_id="+s.placeId}>
        {kn?"Google Maps ನಲ್ಲಿ ನೋಡಿ":"Open Google Maps"} ↗
      </a>
    </div>)}
  </aside>;
}
