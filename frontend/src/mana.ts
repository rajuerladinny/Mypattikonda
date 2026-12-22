import { api, request, type MarketPrice } from "./api";
import { inUnit } from "./marketUnit";

// Small allowlist. Only a canonical service query leaves the browser.
const topics = {
  tomato: /\btomato(?:es)?\b|టమాట|ಟೊಮ್ಯಾಟೊ|ಟೊಮೇಟೊ|ಟೊಮಾಟೊ/i,
  groundnut: /\b(?:groundnuts?|peanuts?)\b|వేరుశ(?:న|ెన)గ|ಕಡಲೆಕಾಯಿ|ಶೇಂಗಾ/i,
  pharmacy: /\b(?:pharmacy|pharmacies|medical shop|chemist)\b|మందుల|ఫార్మసీ|ಔಷಧ|ಫಾರ್ಮಸಿ/i,
  supermarket: /\bsuper ?markets?\b|సూపర్ ?మార్కెట్|ಸೂಪರ್ ?ಮಾರ್ಕೆಟ್/i,
  tirumala: /\b(?:tirumala|ttd|tirupati)\b|తిరుమల|తిరుపతి|టీటీడీ|ತಿರುಮಲ|ತಿರುಪತಿ|ಟಿಟಿಡಿ/i,
};
type Topic = keyof typeof topics;
export type Intent =
  | { kind: "crop"; topic: "tomato" | "groundnut"; compare: boolean }
  | { kind: "places"; topic: "pharmacy" | "supermarket"; open: boolean }
  | { kind: "darshan"; topic: "tirumala" }
  | { kind: "unknown" };

export function intent(text: string, last?: Intent): Intent {
  const q = text.trim().normalize("NFC");
  const hits = (Object.keys(topics) as Topic[]).filter(k => topics[k].test(q));
  const compare = /compare|previous|earlier|పోల్చు|మునుపటి|ಹಿಂದಿನ|ಹೋಲಿಸಿ/i.test(q);
  const open = /\bopen\b|తెరిచి|ತೆರೆದ/i.test(q);
  if (!hits.length && last?.kind === "crop" && /^(compare|మునుపటి ధర|ಹಿಂದಿನ ಬೆಲೆ)[?.! ]*$/i.test(q))
    return { ...last, compare: true };
  if (!hits.length && last?.kind === "places" && /^(open now|ఇప్పుడు తెరిచి ఉన్నవి|ಈಗ ತೆರೆದಿವೆ)[?.! ]*$/i.test(q))
    return { ...last, open: true };
  if (hits.length !== 1 || /\d+\s*(?:km|కి\.మీ|ಕಿಮೀ)|tomorrow|రేపు|ನಾಳೆ/i.test(q)) return { kind: "unknown" };
  const topic = hits[0];
  if (topic === "tirumala") return { kind: "darshan", topic };
  if (topic === "pharmacy" || topic === "supermarket") return { kind: "places", topic, open };
  return { kind: "crop", topic, compare };
}

type Release = { id: number; title_en: string; title_te: string | null; opens_at: string; source: string };

function valid(row: MarketPrice | null, today: string): row is MarketPrice {
  if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.price_date) || row.price_date > today) return false;
  const date = new Date(row.price_date);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(row.price_date) &&
    Number.isFinite(row.min_rupees) && Number.isFinite(row.max_rupees) &&
    row.min_rupees >= 0 && row.max_rupees >= row.min_rupees;
}

export async function retrieve(i: Intent, market: string, area: string) {
  if (i.kind === "crop") {
    const data = await api.marketPrices(30, i.topic, market);
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
    if (data.market !== market || data.commodity !== i.topic || !["kg","quintal"].includes(data.unit)
      || !valid(data.latest, today)) return null;
    const previous = i.compare && valid(data.previous, today) && data.previous.price_date < data.latest.price_date
      ? inUnit(data.previous, data.unit) : null;
    return { kind: i.kind, topic: i.topic, unit: data.unit, latest: inUnit(data.latest, data.unit), previous };
  }
  if (i.kind === "places") {
    const data = await api.places({ q: i.topic, verified: "true", area: area || undefined,
      open_now: i.open ? "true" : undefined, limit: 12 });
    const rows = data.items.filter(p => p.verified && !p.is_fictional && p.slug !== "demo" &&
      (!area || p.area?.slug === area) && (!i.open || p.open_status?.is_open === true)).slice(0, 3);
    return rows.length ? { kind: i.kind, rows } : null;
  }
  if (i.kind === "darshan") {
    const data = await request<{ releases: Release[] }>("/tirumala");
    const next = data.releases.filter(r => r.source?.trim() && r.title_en && Date.parse(r.opens_at) > Date.now())
      .sort((a, b) => Date.parse(a.opens_at) - Date.parse(b.opens_at))[0];
    return next ? { kind: i.kind, next } : null;
  }
  return null;
}
