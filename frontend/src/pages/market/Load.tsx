import { trackTap } from "../../components/shareCount";
import { useRef, useState } from "react";
import { useT3, type T3 } from "../../components/useT3";
import { inr } from "../../util";
import { CompareLoad } from "./CompareLoad";
import type { MarketPage } from "./data";

function Stepper({ label, value, step, set }: { label: string; value: number; step: number; set: (n: number) => void }) {
  const say = useT3();
  return <div className="load-row"><label><span>{label}</span>
    <input type="number" inputMode="numeric" min={1} max={9999} value={value || ""} onChange={(e) => set(Math.min(9999, Math.max(0, Math.round(Number(e.target.value) || 0))))} /></label>
    <button type="button" aria-label={say([`Fewer: ${label}`, `తగ్గించు: ${label}`, `ಕಡಿಮೆ: ${label}`])} onClick={() => set(Math.max(1, value - step))}>−</button>
    <button type="button" aria-label={say([`More: ${label}`, `పెంచు: ${label}`, `ಹೆಚ್ಚು: ${label}`])} onClick={() => set(Math.min(9999, value + step))}>+</button></div>;
}

/** Gross, then optional costs and alternatives for this report only. */
export function Load({ report, price, date }: { report: MarketPage; price: number; date: string }) {
  const say = useT3();
  const market = say(report.market.name);
  const veg = report.crop.unit === "kg";
  const [n, setN] = useState(veg ? 40 : 20), [kg, setKg] = useState(veg ? 25 : 50);
  const touched = useRef(false);
  const [costs, setCosts] = useState(["", "", ""]);
  const [transport, loading, commission] = costs.map(Number);
  const all = n * kg;
  const gross = all * price / (veg ? 1 : 100);
  const fees = transport + loading + gross * commission / 100;
  const fields: T3[] = [["Transport (₹)", "రవాణా (₹)", "ಸಾಗಣೆ (₹)"], ["Loading (₹)", "హమాలీ (₹)", "ಹಮಾಲಿ (₹)"],
    ["Commission (%)", "కమిషన్ (%)", "ಕಮಿಷನ್ (%)"]];
  const packs: T3 = veg ? ["Crates", "బాక్సులు", "ಕ್ರೇಟ್‌ಗಳು"] : ["Bags", "బస్తాలు", "ಚೀಲಗಳು"];
  return <section className="page-part" aria-labelledby="load-h" data-testid="load">
    <h2 id="load-h">{say(["What will my load fetch?", "నా సరుకుకు ఎంత వస్తుంది?", "ನನ್ನ ಸರಕಿಗೆ ಎಷ್ಟು ಸಿಗುತ್ತದೆ?"])}</h2>
    <div className="load-card" onChange={() => {
      if (!touched.current) { touched.current = true; trackTap("market-calc"); }
    }} onClick={(e) => {
      if ((e.target as Element).closest("button") && !touched.current) { touched.current = true; trackTap("market-calc"); }
    }}>
      <Stepper label={say(packs)} value={n} step={5} set={setN} />
      <Stepper label={say(["Kg in each", "ఒక్కోదానిలో కిలోలు", "ಪ್ರತಿಯೊಂದರಲ್ಲಿ ಕೆಜಿ"])} value={kg} step={5} set={setKg} />
      <p role="status"><span>{say([`${all.toLocaleString("en-IN")} kg at ${market}, ${date}`, `${all.toLocaleString("en-IN")} కిలోలు, ${market}, ${date}`, `${all.toLocaleString("en-IN")} ಕೆಜಿ, ${market}, ${date}`])}</span>
        <strong>{inr(gross)}</strong></p>
      <details className="load-costs">
        <summary>{say(["Estimate net proceeds", "ఖర్చులు తీస్తే మిగిలేది", "ಖರ್ಚಿನ ನಂತರ ಉಳಿಯುವುದು"])}</summary>
        <small>{market} · {say(["Blank costs count as zero.", "ఖాళీగా ఉంచిన ఖర్చులు సున్నాగా లెక్కిస్తాం.", "ಖಾಲಿ ವೆಚ್ಚಗಳನ್ನು ಶೂನ್ಯವೆಂದು ಎಣಿಸಲಾಗುತ್ತದೆ."])}</small>
        {fields.map((label, i) => <label key={i}>{say(label)}
          <input type="number" inputMode="decimal" min={0} max={i === 2 ? 100 : 10000000} step="0.01" placeholder="0" value={costs[i]}
            onChange={(e) => { const next = [...costs]; next[i] = e.target.value === "" ? "" : String(Math.max(0, Math.min(i === 2 ? 100 : 10000000, Number(e.target.value)))); setCosts(next); }} />
        </label>)}
        <div>{say(["Gross", "మొత్తం", "ಒಟ್ಟು"])} {inr(gross)} · {say(["Costs", "ఖర్చులు", "ಖರ್ಚು"])} {inr(fees)}</div>
        <output>{say(["Estimated net", "నికర అంచనా", "ಅಂದಾಜು ನಿವ್ವಳ"])} {inr(gross - fees)}</output>
        <CompareLoad key={JSON.stringify(report.side.map(x => [x.market, x.date, x.price]))} report={report} kg={all} net={gross - fees} date={date} />
      </details>
      <small>{say(["Uses the displayed rate. Actual sales may differ.", "చూపిన ధరతో అంచనా. అమ్మకం ధర మారవచ్చు.", "ತೋರಿಸಿದ ದರದ ಅಂದಾಜು. ಮಾರಾಟದ ದರ ಬದಲಾಗಬಹುದು."])}</small>
    </div>
  </section>;
}
