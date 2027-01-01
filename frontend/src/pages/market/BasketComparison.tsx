import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { inr, shortDate } from "../../util";
import { marketPageQuery, type Market, type MarketPage } from "./data";

type Item = MarketPage["crops"][number] & { kg: number };
type Basket = { report: MarketPage; date: string; basket: Item[]; total: number };

// Round each basket once, then compare the same paise amounts that the reader sees.
export function basketPaise(items: { price: number; kg: number }[]) {
  return Math.round(items.reduce((sum, x) => sum + Math.round(x.price * 100) * x.kg, 0));
}

export function BasketComparison(props: Basket) {
  const { report, basket } = props;
  const say = useT3();
  const [choice, setChoice] = useState("");
  const markets = report.markets.filter(m => m.market !== report.market.market && m.rythu === report.market.rythu);
  const peer = markets.find(m => m.market === choice);
  if (!basket.length) return <p>{say(["Add a quantity to compare.", "పోల్చడానికి పరిమాణం ఇవ్వండి.", "ಹೋಲಿಸಲು ಪ್ರಮಾಣ ನಮೂದಿಸಿ."])}</p>;
  if (!markets.length) return <p>{say(["No other market of this type is available.", "ఇదే రకమైన మరో మార్కెట్ లేదు.", "ಇದೇ ರೀತಿಯ ಇನ್ನೊಂದು ಮಾರುಕಟ್ಟೆ ಲಭ್ಯವಿಲ್ಲ."])}</p>;

  return <div className="basket-compare" data-testid="basket-compare">
    <label>{say(["Compare the same basket", "ఇదే సంచితో పోల్చండి", "ಇದೇ ಚೀಲದ ಬೆಲೆ ಹೋಲಿಸಿ"])}
      <select value={peer?.market ?? ""} onChange={e => setChoice(e.target.value)}>
        <option value="">{say(["Choose another market", "మరో మార్కెట్ ఎంచుకోండి", "ಇನ್ನೊಂದು ಮಾರುಕಟ್ಟೆ ಆರಿಸಿ"])}</option>
        {markets.map(m => <option key={m.market} value={m.market}>{say(m.name)}{m.km ? ` · ${m.km} km` : ""}</option>)}
      </select>
    </label>
    <div aria-live="polite">{peer && <Comparison {...props} peer={peer} />}</div>
  </div>;
}

function Comparison({ peer, report, date, basket, total }: Basket & { peer: Market }) {
  const say = useT3(), { locale } = useLang();
  const q = useQuery({ ...marketPageQuery(peer.market, ""), retry: false });
  const other = q.data;
  if (q.isPaused) return <p>{say(["Reconnect to compare prices.", "ధరలు పోల్చడానికి మళ్లీ కనెక్ట్ అవ్వండి.", "ಬೆಲೆ ಹೋಲಿಸಲು ಮತ್ತೆ ಸಂಪರ್ಕಿಸಿ."])}</p>;
  if (q.isPending) return <p>{say(["Checking prices…", "ధరలు చూస్తున్నాం…", "ದರ ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇವೆ…"])}</p>;
  if (q.isError || !other || other.market.market !== peer.market || other.market.rythu !== report.market.rythu) {
    return <p>{say(["Report unavailable.", "ధరల నివేదిక అందుబాటులో లేదు.", "ದರ ವರದಿ ಲಭ್ಯವಿಲ್ಲ."])}{" "}
      <button type="button" className="btn btn-quiet" onClick={() => q.refetch()}>{say(["Try again", "మళ్లీ ప్రయత్నించండి", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"])}</button></p>;
  }

  const missing: string[] = [], prices: { kg: number; price: number }[] = [];
  for (const item of basket) {
    const match = other.crops.find(x => x.slug === item.slug && x.unit === "kg" && x.date === date && x.price > 0);
    if (!match || !(item.price > 0)) missing.push(say(item.name));
    else prices.push({ kg: item.kg, price: match.price });
  }
  const there = say(peer.name), here = say(report.market.name), day = shortDate(date, locale);
  if (missing.length) return <p className="basket-missing">
    <b>{there} · {day}</b><br />
    {say([`No matching price for ${missing.join(", ")}.`, `${missing.join(", ")} ధరలు అందుబాటులో లేవు.`, `${missing.join(", ")} ದರ ಲಭ್ಯವಿಲ್ಲ.`])}{" "}
    {say(["Choose another market or set the missing items to zero.", "మరో మార్కెట్ ఎంచుకోండి లేదా ఈ కూరగాయల పరిమాణాన్ని సున్నాకు మార్చండి.", "ಇನ್ನೊಂದು ಮಾರುಕಟ್ಟೆ ಆರಿಸಿ ಅಥವಾ ಈ ತರಕಾರಿಗಳ ಪ್ರಮಾಣವನ್ನು ಸೊನ್ನೆಗೆ ಬದಲಿಸಿ."])}
  </p>;

  const second = basketPaise(prices);
  const cheaper = second < total ? there : here;
  const gap = inr(Math.abs(second - total) / 100);
  return <div className="basket-totals" data-testid="basket-totals">
    <small>{day} · {say(["Same quantities", "ఒకే పరిమాణాలు", "ಒಂದೇ ಪ್ರಮಾಣಗಳು"])}</small>
    <div>{here} <b>{inr(total / 100)}</b></div>
    <div>{there} <b>{inr(second / 100)}</b></div>
    <p>{second === total ? say(["Same total at both markets", "రెండు మార్కెట్లలో ఒకే మొత్తం", "ಎರಡೂ ಮಾರುಕಟ್ಟೆಗಳಲ್ಲಿ ಒಂದೇ ಮೊತ್ತ"])
      : say([`${gap} less at ${cheaper}`, `${cheaper}లో ${gap} తక్కువ`, `${cheaper}ನಲ್ಲಿ ${gap} ಕಡಿಮೆ`])}</p>
    <small>{say(["Excludes travel costs. Retail prices may vary.", "ప్రయాణ ఖర్చులు కలపలేదు. చిల్లర ధరలు మారవచ్చు.", "ಪ್ರಯಾಣ ವೆಚ್ಚ ಸೇರಿಲ್ಲ. ಚಿಲ್ಲರೆ ದರಗಳು ಬದಲಾಗಬಹುದು."])}</small>
  </div>;
}
