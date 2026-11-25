import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";

interface Item { slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; price: number; previous: number | null }

/** A thin, slowly scrolling strip of today's Pattikonda market prices. Pauses on hover/focus and
 *  stands still for people who prefer reduced motion. Hidden when there are no recent prices. */
export function PriceTicker() {
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["price-summary", "Pattikonda"], staleTime: 5 * 60_000,
    queryFn: () => request<{ items: Item[] }>("/market-prices/summary", { params: { market: "Pattikonda" } }) });
  const items = q.data?.items ?? [];
  if (items.length === 0) return null;
  const cell = (it: Item, k: string) => {
    const up = it.previous !== null && it.price > it.previous, down = it.previous !== null && it.price < it.previous;
    const unit = it.unit === "kg" ? pick("/kg", "/కిలో") : pick("/qtl", "/క్వింటా");
    return (
      <li key={k}>
        <span className="tk-name">{pick(it.name_en, it.name_te)}</span>
        <strong>₹{it.price.toLocaleString("en-IN")}{unit}</strong>
        {up && <span className="tk-up" aria-label={pick("up", "పెరిగింది")}>▲</span>}
        {down && <span className="tk-down" aria-label={pick("down", "తగ్గింది")}>▼</span>}
      </li>
    );
  };
  return (
    <Link to="/market-prices" className="ticker" aria-label={pick("Today's market prices", "నేటి మార్కెట్ ధరలు")}>
      <span className="ticker-label">🍅 {pick("Market today", "నేటి మార్కెట్")}</span>
      <span className="ticker-track">
        <ul className="ticker-run">{items.map((it) => cell(it, it.slug))}</ul>
        <ul className="ticker-run" aria-hidden="true">{items.map((it) => cell(it, it.slug + "-2"))}</ul>
      </span>
    </Link>
  );
}
