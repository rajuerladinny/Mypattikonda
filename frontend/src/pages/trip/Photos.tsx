import { useLowData } from "../../components/lowData";
import type { Photo, Stop, Text, Trip } from "./types";

/* Small photos of the stops, all from Wikimedia Commons with their licence. A stop without a free photo shows its
   symbol instead, and so does every stop in low data mode. */
export function StopPhoto({photo,stop,small}:{photo?:Photo;stop:Stop;small?:boolean}) {
  const low = useLowData();
  return <span className={small?"hyd-thumb hyd-thumb-s":"hyd-thumb"} aria-hidden="true">
    {photo && !low ? <img src={photo.src} alt="" loading="lazy" decoding="async" width="240" height="240"/> : stop.icon}
  </span>;
}

export function PhotoCredits({trip:{days,photos},t}:{trip:Trip;t:(v:Text)=>string}) {
  return <details className="hyd-credits"><summary>{t(["Photo credits","ఫోటోల వివరాలు","ಫೋಟೋ ಕೃಪೆ"])}</summary>
    <ul>{days.flatMap(d=>d.stops).filter(s=>photos[s.name[0]]).map(s=>{
      const p = photos[s.name[0]];
      return <li key={s.name[0]}>{t(s.name)}: <a target="_blank" rel="noreferrer" href={"https://commons.wikimedia.org/wiki/File:"+p.file}>{p.by}</a>
        {" · "}<a target="_blank" rel="noreferrer" href={p.url}>{p.licence}</a></li>;
    })}</ul>
    <small>{t(["From Wikimedia Commons, cropped and made smaller.","వికీమీడియా కామన్స్ నుంచి, కత్తిరించి చిన్నవి చేశాం.","ವಿಕಿಮೀಡಿಯ ಕಾಮನ್ಸ್‌ನಿಂದ, ಕತ್ತರಿಸಿ ಚಿಕ್ಕದಾಗಿಸಲಾಗಿದೆ."])}</small>
  </details>;
}
