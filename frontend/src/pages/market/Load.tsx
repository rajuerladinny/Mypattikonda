import { useState } from "react";
import { useT3, type T3 } from "../../components/useT3";
import { inr } from "../../util";
import type { Crop } from "./data";

function Stepper({ label, value, step, set }: { label: string; value: number; step: number; set: (n: number) => void }) {
  const say = useT3();
  return <div className="load-row"><label><span>{label}</span>
    <input type="number" inputMode="numeric" min={1} max={9999} value={value || ""} onChange={(e) => set(Math.min(9999, Math.max(0, Math.round(Number(e.target.value) || 0))))} /></label>
    <button type="button" aria-label={say([`Fewer: ${label}`, `తగ్గించు: ${label}`, `ಕಡಿಮೆ: ${label}`])} onClick={() => set(Math.max(1, value - step))}>−</button>
    <button type="button" aria-label={say([`More: ${label}`, `పెంచు: ${label}`, `ಹೆಚ್ಚು: ${label}`])} onClick={() => set(Math.min(9999, value + step))}>+</button></div>;
}

/** What a load of this crop comes to at the price shown: a plain sum, nothing taken off. */
export function Load({ crop, price, market, date }: { crop: Crop; price: number; market: string; date: string }) {
  const say = useT3();
  const veg = crop.unit === "kg";
  const [n, setN] = useState(veg ? 40 : 20), [kg, setKg] = useState(veg ? 25 : 50);
  const all = n * kg;
  const packs: T3 = veg ? ["Crates", "బాక్సులు", "ಕ್ರೇಟ್‌ಗಳು"] : ["Bags", "బస్తాలు", "ಚೀಲಗಳು"];
  return <section className="page-part" aria-labelledby="load-h" data-testid="load">
    <h2 id="load-h">{say(["What will my load fetch?", "నా సరుకుకు ఎంత వస్తుంది?", "ನನ್ನ ಸರಕಿಗೆ ಎಷ್ಟು ಸಿಗುತ್ತದೆ?"])}</h2>
    <div className="load-card">
      <Stepper label={say(packs)} value={n} step={5} set={setN} />
      <Stepper label={say(["Kg in each", "ఒక్కోదానిలో కిలోలు", "ಪ್ರತಿಯೊಂದರಲ್ಲಿ ಕೆಜಿ"])} value={kg} step={5} set={setKg} />
      <p role="status"><span>{say([`${all.toLocaleString("en-IN")} kg at ${market}, ${date}`, `${all.toLocaleString("en-IN")} కిలోలు, ${market}, ${date}`, `${all.toLocaleString("en-IN")} ಕೆಜಿ, ${market}, ${date}`])}</span>
        <strong>{inr(Math.round(all * price / (veg ? 1 : 100)))}</strong></p>
      <small>{say(["At the most common price, before transport, commission and loading.", "ఎక్కువగా పలికిన ధరతో. రవాణా, కమిషన్, హమాలీ ఖర్చులు తీయలేదు.", "ಹೆಚ್ಚು ಮಾರಾಟವಾದ ಬೆಲೆಯಲ್ಲಿ. ಸಾಗಣೆ, ಕಮಿಷನ್, ಹಮಾಲಿ ಕಳೆದಿಲ್ಲ."])}</small>
    </div>
  </section>;
}
