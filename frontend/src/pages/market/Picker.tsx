import { useState } from "react";
import { useT3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { inr, shortDate, todayIST } from "../../util";
import { PER_SHORT, type MarketPage } from "./data";

const FIRST = 6;

/** Every market with prices, nearest first. One that doesn't sell the crop, or sent no price, says so. */
export function Picker({ d, href, go }: { d: MarketPage; href: (market: string) => string; go: (market: string) => void }) {
  const say = useT3(), { locale } = useLang();
  const [find, setFind] = useState(""), [all, setAll] = useState(false);
  const word = find.trim().toLowerCase();
  const found = d.markets.filter((m) => !word || [m.market, ...m.name].some((n) => n.toLowerCase().includes(word)));
  const list = word || all ? found : found.filter((m, i) => i < FIRST || m.market === d.market.market);
  const crop = say(d.crop.name);
  const and = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${say(["and", "మరియు", "ಮತ್ತು"])} ${names[names.length - 1]}`;
  return <section className="page-part" id="markets" aria-labelledby="markets-h" data-testid="market-picker">
    <h2 id="markets-h">{say(["Choose a market", "మార్కెట్ ఎంచుకోండి", "ಮಾರುಕಟ್ಟೆ ಆರಿಸಿ"])}</h2>
    <p className="muted">{say([`Nearest first, with the ${crop.toLowerCase()} price`, `దగ్గరిది ముందు, ${crop} ధరతో`, `ಹತ್ತಿರದ್ದು ಮೊದಲು, ${crop} ಬೆಲೆಯೊಂದಿಗೆ`])}</p>
    {d.markets.length > FIRST && <input type="search" className="market-find" value={find} onChange={(e) => setFind(e.target.value)}
      placeholder={say(["Search market or town", "మార్కెట్ లేదా ఊరు వెతకండి", "ಮಾರುಕಟ್ಟೆ ಅಥವಾ ಊರು ಹುಡುಕಿ"])} aria-label={say(["Search market or town", "మార్కెట్ లేదా ఊరు వెతకండి", "ಮಾರುಕಟ್ಟೆ ಅಥವಾ ಊರು ಹುಡುಕಿ"])} />}
    <ul className="market-list">{list.map((m) => {
      const where = m.own ? say(["Your market", "మీ మార్కెట్", "ನಿಮ್ಮ ಮಾರುಕಟ್ಟೆ"]) : m.km ? say([`${m.km} km`, `${m.km} కి.మీ.`, `${m.km} ಕಿ.ಮೀ.`]) : "";
      const sells = and(m.sells.map((s, i) => (i ? say(s).toLowerCase() : say(s))));
      const what = m.now ? (m.now.date === todayIST() ? say(["today", "ఈరోజు", "ಇಂದು"]) : shortDate(m.now.date, locale))
        : m.sells.length ? say([`${sells} only`, `${sells} మాత్రమే`, `${sells} ಮಾತ್ರ`]) : say(["no prices sent", "ధరలు రాలేదు", "ಬೆಲೆ ಬಂದಿಲ್ಲ"]);
      return <li key={m.market}><a href={href(m.market)} aria-current={m.market === d.market.market ? "true" : undefined} onClick={(e) => { e.preventDefault(); go(m.market); }}>
        <span><b>{say(m.name)}</b><small>{[where, what].filter(Boolean).join(" · ")}</small></span>
        {m.now ? <strong>{inr(m.now.price)}<small>{say(PER_SHORT[d.crop.unit])}</small></strong> : <strong aria-hidden="true">—</strong>}</a></li>;
    })}</ul>
    {!list.length && <p role="status">{say(["No market with that name has sent prices.", "ఆ పేరుతో ఏ మార్కెట్ ధరలు పంపలేదు.", "ಆ ಹೆಸರಿನ ಯಾವ ಮಾರುಕಟ್ಟೆಯೂ ಬೆಲೆ ಕಳುಹಿಸಿಲ್ಲ."])}</p>}
    {!word && !all && d.markets.length > list.length && <button type="button" className="btn btn-quiet" onClick={() => setAll(true)}>
      {say([`All ${d.markets.length} markets`, `మొత్తం ${d.markets.length} మార్కెట్లు`, `ಎಲ್ಲ ${d.markets.length} ಮಾರುಕಟ್ಟೆಗಳು`])}</button>}
  </section>;
}
