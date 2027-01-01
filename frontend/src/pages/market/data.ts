import { request } from "../../api";
import type { T3 } from "../../components/useT3";

/* What backend/app/market_page.py sends. Prices are already in the crop's own unit: rupees per kg or per quintal. */
export type Price = { basis?: "midpoint" | "modal" | "average" | "recorded"; source?: "Agmarknet" | "editor" | null; price: number; low: number; high: number; date: string; before: { price: number; date: string; pct: number } | null };
export type Crop = { slug: string; name: T3; icon: string; unit: "kg" | "quintal" };
export type Market = { market: string; name: T3; km: number | null; own: boolean; rythu: boolean };
export type Day = { date: string; price: number };
export type MarketPage = {
  titles?: T3; earlier?: Day[];
  lots?: { variety: string; grade: string; price: number; peers: { name: T3; price: number }[] }[];
  market: Market; town_market: Market; city: boolean; opens: string; days: number;
  crop: Crop & (Price | { price: null }); line: Day[]; highest: Day | null; lowest: Day | null;
  crops: (Crop & Price & { change: number | null; last_week: number | null })[];
  side: (Market & Price)[]; markets: (Market & { now: Price | null; sells: T3[] })[];
  basket: { crops: string[]; total: number; last_week: number | null } | null;
  updated: string | null; from_government: boolean;
};

export const PER: Record<Crop["unit"], T3> = { kg: ["per kg", "కిలోకు", "ಕೆಜಿಗೆ"], quintal: ["per quintal", "క్వింటాలుకు", "ಕ್ವಿಂಟಲ್‌ಗೆ"] };
export const PER_SHORT: Record<Crop["unit"], T3> = { kg: ["/kg", "/కిలో", "/ಕೆಜಿ"], quintal: ["/qtl", "/క్వి", "/ಕ್ವಿಂ"] };

// The crop page and basket comparison can reuse the same published report.
export function marketPageQuery(market: string, crop: string) {
  return {
    queryKey: ["market-page", market, crop],
    staleTime: 5 * 60_000,
    queryFn: () => request<MarketPage>("/market-prices/page", { params: { market: market || undefined, crop: crop || undefined } }),
  };
}
