import { forApp } from "./inApp";
import { api, request, type MarketPrice } from "./api";
import { inUnit } from "./marketUnit";

// Small allowlist. Only a canonical service query leaves the browser.
const topics = {
  tomato: /\btomato(?:es)?\b|టమాటా?|ಟೊಮೆಟೊ|ಟೊಮ್ಯಾಟೊ|ಟೊಮೇಟೊ|ಟೊಮಾಟೊ/i,
  groundnut: /\b(?:groundnuts?|peanuts?)\b|వేరుశ(?:న|ెన)గ|పల్లీ|ಕಡಲೆಕಾಯಿ|ಶೇಂಗಾ/i,
  pharmacy: /\b(?:pharmacy|pharmacies|medical shops?|chemists?|drugstores?)\b|మందుల|ఫార్మసీ|ಔಷಧ|ಫಾರ್ಮಸಿ/i,
  supermarket: /\b(?:super ?markets?|grocery stores?)\b|సూపర్ ?మార్కెట్లు|సూపర్ ?మార్కెట్|ಸೂಪರ್ ?ಮಾರ್ಕೆಟ್‌ಗಳು|ಸೂಪರ್ ?ಮಾರ್ಕೆಟ್/i,
  bakery: /\b(?:bakery|bakeries|cake shops?)\b|బేకరీలు|బేకరీ|ಬೇಕರಿಗಳು|ಬೇಕರಿ/i,
  hospital: /\bhospitals?\b|ఆసుపత్రులు|ఆసుపత్రి|హాస్పిటల్|ಆಸ್ಪತ್ರೆಗಳು|ಆಸ್ಪತ್ರೆ/i,
  tirumala: /\b(?:tirumala|ttd|tirupati)\b|తిరుమల|తిరుపతి|టీటీడీ|ತಿರುಮಲ|ತಿರುಪತಿ|ಟಿಟಿಡಿ/i,
};
type Topic = keyof typeof topics;
type Day = "today" | "yesterday" | "latest";
type Query =
  | { kind: "crop"; topic: "tomato" | "groundnut"; compare: boolean; day: Day }
  | { kind: "places"; topic: "pharmacy" | "supermarket" | "bakery" | "hospital"; open: boolean }
  | { kind: "darshan"; topic: "tirumala" };
export type Intent = Query | { kind: "unknown"; reason?: "date" | "quantity" | "area" | "mixed"; retry?: Query };

const todayWords = /\btoday\b|ఈ రోజు|ఈరోజు|ಇಂದಿನ|ಇಂದು|ಇವತ್ತು/i;
const yesterdayWords = /\byesterday\b|నిన్నటి|నిన్న|ನಿನ್ನೆಯ|ನಿನ್ನೆ/i;
const compareWords = /\b(compare|previous|earlier)\b|పోల్చు|మునుపటి|ಹಿಂದಿನ|ಹೋಲಿಸಿ/i;
const openWords = /\bopen\b|తెరిచి|ತೆರೆದಿವೆ|ತೆರೆದ/i;
const otherDates = /\b(tomorrow|last|next week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|రేపు|నಾಳೆ|గత వారం|ವಾರ|[0-9]{1,4}[-/][0-9]|[0-9]+\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
const distance = /\d+\s*(km|miles?|kilomet|meters?|కి\.?మీ|ಕಿಮೀ)|\bwithin\b/i;
const quantities = /\b(kg|kilos?|kilograms?|quintals?|tonnes?|bags?)\b|కిలో|క్వింటా|ಕೆಜಿ|ಕಿಲೋ|ಕ್ವಿಂಟ/i;

export function intent(text: string, last?: Intent): Intent {
  const q = text.trim().normalize("NFC").replace(/[?!.]+$/u,"").trim();
  const hits = forApp(Object.keys(topics) as Topic[]).filter(k => topics[k].test(q));
  const prior = last?.kind === "unknown" ? last.retry : last;
  const compare = compareWords.test(q);
  const open = openWords.test(q);
  const today = todayWords.test(q), yesterday = yesterdayWords.test(q);
  if (hits.length > 1) return {kind:"unknown",reason:"mixed"};
  const continuing = !hits.length && !!prior && (today || yesterday || compare || open || otherDates.test(q) ||
    distance.test(q) || quantities.test(q) || /^(latest|తాజా ధర|ಇತ್ತೀಚಿನ ಬೆಲೆ|show all|అన్నీ|ಎಲ್ಲವೂ)$/i.test(q));
  const topic = hits.at(0) ?? (continuing ? prior?.topic : undefined);
  if (!topic) return {kind:"unknown"};
  const base: Query = topic === "tirumala" ? {kind:"darshan",topic} :
    topic === "tomato" || topic === "groundnut" ? {kind:"crop",topic,compare:false,day:"latest"} :
    {kind:"places",topic,open:false};
  const clarify = (reason: "date" | "quantity" | "area"): Intent => ({kind:"unknown",reason,retry:base});
  if (distance.test(q)) return clarify("area");
  if (otherDates.test(q) || (today && yesterday) || (base.kind !== "crop" && (today || yesterday))) return clarify("date");
  if (quantities.test(q) || /\p{N}/u.test(q)) return clarify(base.kind === "crop" ? "quantity" : base.kind === "places" ? "area" : "date");

  // An unrecognised qualifier may be a different town. Never silently drop it.
  const remainder = q.replace(topics[topic]," ").replace(todayWords," ").replace(yesterdayWords," ")
    .replace(compareWords," ").replace(openWords," ")
    .replace(/\b(what|how|much|is|are|was|were|the|a|my|me|near|nearby|here|in|at|of|for|and|now|find|show|all|please|which|any|where|local|about|only|latest|market|mandi|prices?|rates?|cost|report|bookings?|darshan|tickets?|releases?|when|next|slots?)\b/gi," ")
    .replace(/దుకాణాలు|దగ్గరలో|దగ్గర|ఇప్పుడు|ఉన్నవి|అన్నీ|ధరలు|ధర|తాజా|ఎంత|బుకింగ్|దర్శనం|నా|లో|ಅಂಗಡಿಗಳು|ಹತ್ತಿರ|ಈಗ|ಎಲ್ಲವೂ|ಇತ್ತೀಚಿನ|ಬೆಲೆ|ಎಷ್ಟು|ಬುಕಿಂಗ್|ದರ್ಶನ|ನನ್ನ|ಇವೆ/gu," ")
    .replace(/[\s,'’]+/gu,"");
  if (remainder) return clarify("area");
  if (base.kind === "crop") {
    if (open) return {kind:"unknown"};
    const day = yesterday ? "yesterday" : today ? "today" :
      continuing && compare && prior?.kind === "crop" ? prior.day : "latest";
    return {...base,day,compare};
  }
  if (base.kind === "places") return compare ? {kind:"unknown"} : {...base,open};
  return base;
}

export function indiaDay(offset = 0) {
  return new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata"}).format(new Date(Date.now()+offset*86400000));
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
    const today = indiaDay();
    if (data.market !== market || data.commodity !== i.topic || !["kg","quintal"].includes(data.unit)) return null;
    const target = i.day === "latest" ? undefined : indiaDay(i.day === "today" ? 0 : -1);
    const reports = [data.latest, data.previous, ...(data.history ?? [])]
      .filter((row): row is MarketPrice => valid(row, today))
      .sort((a,b) => b.price_date.localeCompare(a.price_date));
    const row = target ? reports.find(r => r.price_date === target) : reports[0];
    if (!row) return null;
    const older = i.compare && reports.find(r => r.price_date < row.price_date);
    return { kind: i.kind, topic: i.topic, unit: data.unit, latest: inUnit(row, data.unit),
      previous: older ? inUnit(older, data.unit) : null, dated: row.price_date !== today };
  }
  if (i.kind === "places") {
    const data = await api.places({ q: i.topic, verified: "true", area: area || undefined,
      open_now: i.open ? "true" : undefined, limit: 12 });
    const rows = data.items.filter(p => p.verified === true && p.is_fictional === false && p.slug !== "demo" &&
      (!area || p.area?.slug === area) && (!i.open || p.open_status?.is_open === true)).slice(0, 3);
    return rows.length ? { kind: i.kind, rows } : null;
  }
  if (i.kind === "darshan") {
    const data = await request<{ releases: Release[] }>("/tirumala");
    const next = data.releases.filter(r => r.source?.trim() && r.title_en?.trim() && /(?:Z|[+-]\d\d:\d\d)$/i.test(r.opens_at) && Date.parse(r.opens_at) > Date.now())
      .sort((a, b) => Date.parse(a.opens_at) - Date.parse(b.opens_at))[0];
    return next ? { kind: i.kind, next } : null;
  }
  return null;
}
