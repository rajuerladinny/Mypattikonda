import type { MarketPrice } from "./api";

/** Prices arrive per kg; field crops are shown per quintal, as farmers quote them. */
export function inUnit(r: MarketPrice, unit: "kg" | "quintal"): MarketPrice {
  const k = unit === "quintal" ? 100 : 1;
  return { ...r, min_rupees: r.min_rupees * k, max_rupees: r.max_rupees * k, modal_rupees: r.modal_rupees != null ? r.modal_rupees * k : null };
}
