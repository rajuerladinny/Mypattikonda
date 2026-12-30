import { useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../../i18n";
import { inr, shortDate, todayIST } from "../../util";
import { useT3 } from "../../components/useT3";
import { shareLink } from "../../components/shareLink";
import { ShareButton } from "../../components/Share";
import { trackTap } from "../../components/shareCount";
import { PER_SHORT, type MarketPage } from "./data";

export function PriceSheet({ d }: { d: MarketPage }) {
  const say = useT3(), { lang, locale } = useLang();
  const [state, set] = useState<"ready" | "busy" | "error">("ready");
  const date = d.crop.price !== null ? d.crop.date : "";
  const items = d.crops.filter((x) => x.date === date && x.source);
  if (!items.length || !date || date > todayIST() || Date.parse(todayIST()) - Date.parse(date) > 3 * 86400000) return null;
  const path = "/market-prices?market=" + encodeURIComponent(d.market.market);
  const text = [say(d.market.name) + " · " + date, say(d.market.rythu ? ["Farmers’ market", "రైతు బజారు", "ರೈತ ಮಾರುಕಟ್ಟೆ"] : ["Wholesale", "టోకు", "ಸಗಟು"]),
    ...items.map((x) => `${say(x.name)}  ${inr(x.price)}${say(PER_SHORT[x.unit])}`)].join("\n");
  async function save() {
    set("busy");
    try {
      const { downloadSheet } = await import("./priceSheet");
      await downloadSheet(d, date, shareLink(path, lang), say);
      trackTap("market-pdf");
      set("ready");
    } catch { set("error"); }
  }
  return <div className="sheet-tools" data-testid="sheet">
    <button type="button" className="btn" disabled={state === "busy"} onClick={save}>
      {state === "busy" ? "…" : "↓ " + say(["Download PDF", "PDF డౌన్‌లోడ్", "PDF ಡೌನ್‌ಲೋಡ್"])} · {shortDate(date, locale)}
    </button>
    <ShareButton small={false} path={path} text={text} />
    {state === "error" && <span role="alert">{say(["PDF unavailable. Try again online.", "ఆన్‌లైన్‌లో మళ్లీ ప్రయత్నించండి.", "ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."])}</span>}
  </div>;
}

const savedKey = "mana-ooru:market-favourites:v1";
type Saved = Pick<MarketPage, "market" | "crop">;
function read(): Saved[] {
  try {
    const value = JSON.parse(localStorage.getItem(savedKey) ?? "[]");
    return Array.isArray(value) ? value.filter((v) => typeof v?.market?.market === "string" && typeof v?.crop?.slug === "string" &&
      Array.isArray(v.market.name) && Array.isArray(v.crop.name) && ["kg", "quintal"].includes(v.crop.unit)).slice(0, 20) : [];
  } catch { return []; }
}

export function SavedRates({ d }: { d: MarketPage }) {
  const say = useT3();
  const [saved, setSaved] = useState(read);
  const [failed, setFailed] = useState(false);
  const matches = (v: Saved) => v.market.market === d.market.market && v.crop.slug === d.crop.slug;
  const active = saved.some(matches);
  function toggle() {
    const next = active ? saved.filter((v) => !matches(v)) : [{ market: d.market, crop: d.crop }, ...saved];
    try { localStorage.setItem(savedKey, JSON.stringify(next)); setSaved(next); setFailed(false); } catch { setFailed(true); }
  }
  return <div className="saved-rates">
    <button className="btn btn-quiet" aria-pressed={active} onClick={toggle} disabled={!active && saved.length >= 20}>
      {active ? "★ " + say(["Saved", "దాచినవి", "ಉಳಿಸಲಾಗಿದೆ"]) : "☆ " + say(["Save", "దాచండి", "ಉಳಿಸಿ"])} · {say(d.crop.name)} · {say(d.market.name)}
    </button>
    {failed && <span role="alert">{say(["Device storage unavailable", "నిల్వ అందుబాటులో లేదు", "ಸಂಗ್ರಹ ಲಭ್ಯವಿಲ್ಲ"])}</span>}
    {!!saved.length && <details><summary>{say(["My markets", "నా మార్కెట్లు", "ನನ್ನ ಮಾರುಕಟ್ಟೆಗಳು"])} ({saved.length}/20)</summary>
      <small>{say(["Saved on this device. Open to refresh.", "ఈ ఫోన్‌లో దాచిన ధరలు. తాజా ధరకు తెరవండి.", "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಿದ ಬೆಲೆಗಳು. ಹೊಸ ದರಕ್ಕೆ ತೆರೆಯಿರಿ."])}</small>
      {saved.map(({ crop, market }) => <Link key={market.market + crop.slug} to={`/market-prices?market=${encodeURIComponent(market.market)}&crop=${encodeURIComponent(crop.slug)}`}>
        {say(market.name)} · {say(crop.name)} {crop.price !== null && `· ${inr(crop.price)}${say(PER_SHORT[crop.unit])} · ${crop.date}`} →</Link>)}
    </details>}
  </div>;
}

export function BasketEditor({ d }: { d: MarketPage }) {
  const say = useT3();
  const [qty, set] = useState<Record<string, string>>({});
  const date = d.crop.price !== null && d.crop.date;
  const items = d.crops.filter((x) => x.unit === "kg" && x.date === date);
  const amount = (slug: string) => qty[slug] ?? (d.basket!.crops.includes(slug) ? "1" : "0");
  const selected = items.filter((x) => Number(amount(x.slug)) > 0);
  const total = selected.reduce((v, x) => v + x.price * Number(amount(x.slug)), 0);
  const previous = selected.every((x) => x.last_week != null) && selected.reduce((v, x) => v + x.last_week! * Number(amount(x.slug)), 0);
  return <details className="page-part basket-edit"><summary>{say(["Build my basket", "నా సంచి", "ನನ್ನ ಚೀಲ"])} · {date}</summary>
    {items.map((x) => <label key={x.slug}>{say(x.name)} · {inr(x.price)}{say(PER_SHORT.kg)}
      <input type="number" min="0" max="100" step="0.25" inputMode="decimal" value={amount(x.slug)}
        onChange={(e) => set({ ...qty, [x.slug]: e.target.value === "" ? "" : String(Math.min(100, Math.max(0, Number(e.target.value)))) })} /> kg</label>)}
    <strong role="status">{say(["My total", "మొత్తం", "ಒಟ್ಟು"])} · {inr(total)}</strong>
    {!!previous && <p>{say(["Same basket at last week’s average", "గత వారం సగటుతో", "ಕಳೆದ ವಾರದ ಸರಾಸರಿಯಲ್ಲಿ"])} · {inr(previous)}</p>}
  </details>;
}
