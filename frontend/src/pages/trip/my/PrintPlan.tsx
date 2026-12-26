import { createPortal } from "react-dom";
import { length } from "../time";
import type { Text } from "../types";
import { OWN, openOn, type DayClock } from "./plan";

type Day = DayClock & { name:string; start:string; weekday?:number };

/** Every day of the trip on paper. Only the printer sees it (my.css). */
export function PrintPlan({t,title,from,days,time,km,closed}:{t:(v:Text)=>string;title:string;from:string;days:Day[];time:(n:number)=>string;km:(n:number)=>string;closed:string}) {
  return createPortal(<section className="my-print" aria-hidden="true">
    <p className="my-print-title">{title}</p><p>{t(["From","బయలుదేరేది","ಹೊರಡುವುದು"])}: {from}</p>
    {days.map(d=>d.legs.length>0 && <div key={d.name} className="my-print-day"><h2>{d.name}</h2><table><tbody>
      <tr><td>{time(d.leave)}</td><td>{d.start}</td></tr>
      {d.legs.map(l=>{
        const hours = openOn(l.spot,d.weekday);
        return <tr key={l.index}><td>{l.shut?"":time(l.from)+" – "+time(l.to)}</td><td><b>☐ {t(l.spot.name)}</b>
          <small>{l.shut ? closed : ["🚗 ≈ "+length(l.drive,t)+(l.km>=1?" · "+km(l.km):""),
            hours?.length ? t(["Open","తెరిచే వేళలు","ತೆರೆದಿರುವ ಸಮಯ"])+" "+hours.map(h=>time(h[0])+" – "+time(h[1])).join(", ")
              : l.item.id!==OWN ? t(["check opening hours before you go","వెళ్లే ముందు వేళలు నిర్ధారించుకోండి","ಹೋಗುವ ಮೊದಲು ಸಮಯ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ"]) : ""].filter(Boolean).join(" · ")}</small></td></tr>;
      })}
      {d.back && <tr><td>≈ {time(d.end)}</td><td>🏠 {from} <small>🚗 ≈ {length(d.back.drive,t)}{d.back.km>=1?" · "+km(d.back.km):""}</small></td></tr>}
    </tbody></table></div>)}
    <p>{t(["Driving times are rough. Traffic, breaks and parking are extra.","డ్రైవింగ్ సమయాలు అంచనా మాత్రమే. ట్రాఫిక్, విరామాలు, పార్కింగ్ అదనం.","ಚಾಲನೆಯ ಸಮಯ ಅಂದಾಜು ಮಾತ್ರ. ಸಂಚಾರ, ವಿರಾಮ, ಪಾರ್ಕಿಂಗ್ ಹೆಚ್ಚುವರಿ."])} mana-ooru.com/trips</p>
  </section>,document.body);
}
