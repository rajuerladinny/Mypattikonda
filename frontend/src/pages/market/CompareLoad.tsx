import { useState } from "react";
import { useT3 } from "../../components/useT3";
import { inr } from "../../util";
import { PER_SHORT, type MarketPage } from "./data";

type Props = {
  report: MarketPage;
  date: string;
  kg: number;
  net: number;
};

export function CompareLoad({ report, date, kg, net }: Props) {
  const say = useT3();
  const { crop, market, side } = report;
  const [choice, setChoice] = useState("");
  const [amount, setAmount] = useState("");
  if (crop.price === null || !kg) return null;

  // The general price list can span several dates. Only compare like markets on the same day.
  const peers = side.filter(x => x.market !== market.market && x.rythu === market.rythu &&
    x.date === crop.date && x.price > 0);
  const other = peers.find(x => x.market === choice);
  const pickup = say(["Farm pickup", "పొలం దగ్గర అమ్మకం", "ಹೊಲದಲ್ಲೇ ಮಾರಾಟ"]);
  const label = other ? say(other.name) : pickup;
  const unit = say(PER_SHORT[crop.unit]);
  const per = crop.unit === "kg" ? 1 : 100;
  const netPaise = Math.round(net * 100);
  const match = Math.ceil(netPaise * per / kg) / 100;
  const valid = amount !== "" && Number(amount) >= 0 && Number(amount) <= 10000000 &&
    /^\d+(\.\d{1,2})?$/.test(amount);
  const total = other ? kg * other.price / per - Number(amount) : kg * Number(amount) / per;
  const paise = Math.round(total * 100);
  const gap = inr(Math.abs(paise - netPaise) / 100);
  const here = say(market.name);
  const result = paise === netPaise ? say(["Same net amount", "రెండింటిలో ఒకే మొత్తం", "ಎರಡರಲ್ಲೂ ಒಂದೇ ಮೊತ್ತ"])
    : paise > netPaise ? say([`${gap} more than ${here}`, `${here} కంటే ${gap} ఎక్కువ`, `${here}ಗಿಂತ ${gap} ಹೆಚ್ಚು`])
    : say([`${gap} less than ${here}`, `${here} కంటే ${gap} తక్కువ`, `${here}ಗಿಂತ ${gap} ಕಡಿಮೆ`]);

  return <div className="load-compare" data-testid="load-compare">
    <label>{say(["Compare with", "పోల్చండి", "ಹೋಲಿಸಿ"])}
      <select value={choice} onChange={e => { setChoice(e.target.value); setAmount(""); }}>
        <option value="">{pickup}</option>
        {peers.map(x => <option value={x.market} key={x.market}>{say(x.name)} · {inr(x.price)}{unit}</option>)}
      </select>
    </label>
    <small>{say(crop.name)} · {kg.toLocaleString("en-IN")} kg · {date}</small>
    {other ? <small>{say(["Include all costs for this market. Grades may differ.", "ఈ మార్కెట్ ఖర్చులన్నీ కలపండి. గ్రేడ్ మారవచ్చు.", "ಈ ಮಾರುಕಟ್ಟೆಯ ಎಲ್ಲಾ ವೆಚ್ಚ ಸೇರಿಸಿ. ದರ್ಜೆ ಬದಲಾಗಬಹುದು."])}</small>
      : <>
        <small>{say(["Buyer collects the whole load at no cost to you.", "కొనుగోలుదారు సరుకంతా తన ఖర్చుతో తీసుకెళ్తారు.", "ಖರೀದಿದಾರರು ಇಡೀ ಸರಕನ್ನು ತಮ್ಮ ವೆಚ್ಚದಲ್ಲಿ ತೆಗೆದುಕೊಳ್ಳುತ್ತಾರೆ."])}</small>
        {netPaise > 0 && <div className="match-rate">{say([`To match ${here}`, `${here}తో సమానంగా రావాలంటే`, `${here}ಗೆ ಸಮನಾಗಲು`])} <b>{inr(match)}{unit}</b></div>}
      </>}
    <label>{other ? say(["Total costs there (₹)", "అక్కడ మొత్తం ఖర్చు (₹)", "ಅಲ್ಲಿನ ಒಟ್ಟು ವೆಚ್ಚ (₹)"])
      : say(["Buyer’s offer", "కొనుగోలుదారు ధర", "ಖರೀದಿದಾರರ ದರ"]) + " (₹" + unit + ")"}
      <input type="number" min="0" max="10000000" step="0.01" inputMode="decimal" value={amount}
        onChange={e => setAmount(e.target.value)} />
    </label>
    {amount && !valid && <small role="alert">{say(["Enter ₹0 to ₹1,00,00,000 in rupees and paise.", "₹0 నుంచి ₹1,00,00,000 వరకు రూపాయలు, పైసల్లో నమోదు చేయండి.", "₹0 ರಿಂದ ₹1,00,00,000 ವರೆಗೆ ರೂಪಾಯಿ ಮತ್ತು ಪೈಸೆಗಳಲ್ಲಿ ನಮೂದಿಸಿ."])}</small>}
    <div aria-live="polite">{valid && <div className="net-result">
      <div>{here} <b>{inr(netPaise / 100)}</b></div>
      <div>{label} <b>{inr(paise / 100)}</b></div>
      <strong>{result}</strong>
    </div>}</div>
    {!peers.length && <small>{say(["No other nearby market reported a comparable rate that day.", "ఆ రోజు పోల్చడానికి దగ్గరి మార్కెట్ ధర లేదు.", "ಆ ದಿನ ಹೋಲಿಸಲು ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಯ ದರ ಲಭ್ಯವಿಲ್ಲ."])}</small>}
  </div>;
}
