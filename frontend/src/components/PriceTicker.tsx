import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";

interface Item { slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; price: number; previous: number | null }

/** A thin, slowly scrolling strip of today's market prices for the town. Pauses on hover/focus and
 *  stands still for people who prefer reduced motion. Hidden when there are no recent prices. */
export function PriceTicker() {
  const { pick } = useLang();
  // No market given: the server uses the town's own market.
  const q = useQuery({ queryKey: ["price-summary"], staleTime: 5 * 60_000,
    queryFn: () => request<{ items: Item[] }>("/market-prices/summary") });
  const items = q.data?.items ?? [];
  if (items.length === 0) return null;
  const cell = (it: Item, k: string) => {
    const up = it.previous !== null && it.price > it.previous, down = it.previous !== null && it.price < it.previous;
    const unit = it.unit === "kg" ? pick("/kg", "/కిలో") : pick("/qtl", "/క్వింటా");
    return (
      <li key={k}>
        <span className="text-ink-2">{pick(it.name_en, it.name_te)}</span>
        <strong className="text-ink">₹{it.price.toLocaleString("en-IN")}{unit}</strong>
        {up && <span className="rounded-md bg-leaf-50 px-1 text-xs text-leaf-600" aria-label={pick("up", "పెరిగింది")}>▲</span>}
        {down && <span className="rounded-md bg-tomato-50 px-1 text-xs text-tomato-600" aria-label={pick("down", "తగ్గింది")}>▼</span>}
      </li>
    );
  };
  return (
    <Link to="/market-prices" aria-label={pick("Today's market prices", "నేటి మార్కెట్ ధరలు")}
      className="ticker !mt-0 !min-h-14 !rounded-2xl !border-clay !p-2 !shadow-lift transition hover:!border-tomato-200">
      <span className="flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-tomato-600 px-3 text-sm font-bold text-white">🍅 {pick("Market today", "నేటి మార్కెట్")}</span>
      <span className="ticker-track">
        <ul className="ticker-run">{items.map((it) => cell(it, it.slug))}</ul>
        <ul className="ticker-run" aria-hidden="true">{items.map((it) => cell(it, it.slug + "-2"))}</ul>
      </span>
    </Link>
  );
}
