import { Img } from "./lowData";
import { PaidLabel } from "./Paid";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { telHref } from "../util";
import type { TownRef } from "./TownSelect";

/* Shared bits for the Property pages and the home page strip: types, labels in three languages,
   Indian price words (lakh, crore), and the listing card. */

export type Deal = "rent" | "sale";
export type Kind = "house" | "plot" | "land" | "commercial" | "room" | "pg" | "other";
export type T3 = [string, string, string]; // English, Telugu, Kannada

export interface ListingPhoto { src: string; width: number | null; height: number | null; variants: { width: number; height: number; url: string }[] }
export interface Listing { author?: string | null;
  id: number; deal: Deal; kind: Kind; title: string; description: string; locality: string | null; town: TownRef | null;
  price_rupees: number; negotiable: boolean; deposit_rupees: number | null; size_value: number | null; size_unit: string | null;
  bedrooms: number | null; for_whom: string | null; facing: string | null; approval_note: string | null;
  poster_type: "owner" | "broker" | "builder"; dealer: { name: string; firm: string | null; is_builder: boolean; on_plan: boolean } | null;
  contact_name: string; contact_phone: string; photos: ListingPhoto[]; expires_on: string; published_at: string | null;
  resolved_at: string | null; highlighted: boolean;
  // private (owner, dealer, editor)
  reference?: string; status?: string; views?: number; calls?: number; editor_note?: string | null; boost_requested?: boolean;
}

export const KINDS: { k: Kind; icon: string; label: T3; deals: Deal[] }[] = [
  { k: "house", icon: "🏠", label: ["House / flat", "ఇల్లు / ఫ్లాట్", "ಮನೆ / ಫ್ಲ್ಯಾಟ್"], deals: ["rent", "sale"] },
  { k: "plot", icon: "📐", label: ["Plot / house site", "ఇంటి స్థలం", "ನಿವೇಶನ"], deals: ["sale"] },
  { k: "land", icon: "🌾", label: ["Agricultural land", "వ్యవసాయ భూమి", "ಕೃಷಿ ಭೂಮಿ"], deals: ["sale"] },
  { k: "commercial", icon: "🏪", label: ["Shop / office", "దుకాణం / ఆఫీసు", "ಅಂಗಡಿ / ಕಚೇರಿ"], deals: ["rent", "sale"] },
  { k: "room", icon: "🛏️", label: ["Room", "గది", "ಕೊಠಡಿ"], deals: ["rent"] },
  { k: "pg", icon: "🏢", label: ["PG / hostel", "పీజీ / హాస్టల్", "ಪಿಜಿ / ಹಾಸ್ಟೆಲ್"], deals: ["rent"] },
  { k: "other", icon: "📦", label: ["Other", "ఇతర", "ಇತರೆ"], deals: [] },
];
export const kindOf = (k: Kind) => KINDS.find((x) => x.k === k) ?? KINDS[KINDS.length - 1];

export const UNITS: Record<string, { short: T3; long: T3 }> = {
  sqyd: { short: ["sq yd", "గజాలు", "ಚ.ಗಜ"], long: ["Square yards (gajam)", "గజాలు", "ಚದರ ಗಜ"] },
  sqft: { short: ["sq ft", "చ.అ.", "ಚ.ಅಡಿ"], long: ["Square feet", "చదరపు అడుగులు", "ಚದರ ಅಡಿ"] },
  acre: { short: ["acres", "ఎకరాలు", "ಎಕರೆ"], long: ["Acres", "ఎకరాలు", "ಎಕರೆ"] },
  cent: { short: ["cents", "సెంట్లు", "ಸೆಂಟ್"], long: ["Cents", "సెంట్లు", "ಸೆಂಟ್"] },
};
export const FACING: Record<string, T3> = {
  east: ["East facing", "తూర్పు ముఖం", "ಪೂರ್ವ ಮುಖ"], west: ["West facing", "పడమర ముఖం", "ಪಶ್ಚಿಮ ಮುಖ"],
  north: ["North facing", "ఉత్తర ముఖం", "ಉತ್ತರ ಮುಖ"], south: ["South facing", "దక్షిణ ముఖం", "ದಕ್ಷಿಣ ಮುಖ"],
  ne: ["North-east facing", "ఈశాన్య ముఖం", "ಈಶಾನ್ಯ ಮುಖ"], nw: ["North-west facing", "వాయవ్య ముఖం", "ವಾಯುವ್ಯ ಮುಖ"],
  se: ["South-east facing", "ఆగ్నేయ ముఖం", "ಆಗ್ನೇಯ ಮುಖ"], sw: ["South-west facing", "నైరుతి ముఖం", "ನೈಋತ್ಯ ಮುಖ"],
};
export const FOR: Record<string, T3> = {
  family: ["Family", "కుటుంబం", "ಕುಟುಂಬ"], men: ["Men", "పురుషులు", "ಪುರುಷರು"], women: ["Women", "మహిళలు", "ಮಹಿಳೆಯರು"], any: ["Anyone", "ఎవరైనా", "ಯಾರಾದರೂ"],
};

export function useT3() {
  const { lang, pick } = useLang();
  return (x: T3) => (lang === "kn" ? x[2] : pick(x[0], x[1]));
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** ₹12 lakh, ₹1.25 crore: how people say property prices here. Under a lakh: the full number. */
export function priceWords(n: number, lang: string): string {
  const fmt = (x: number) => (Math.round(x * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (n >= 1_00_00_000) return `₹${fmt(n / 1_00_00_000)} ${lang === "te" ? "కోట్లు" : lang === "kn" ? "ಕೋಟಿ" : "crore"}`;
  if (n >= 1_00_000) return `₹${fmt(n / 1_00_000)} ${lang === "te" ? "లక్షలు" : lang === "kn" ? "ಲಕ್ಷ" : "lakh"}`;
  return inr(n);
}

/** "₹6,000 per sq yd" for plots and land, when the size is given. */
export function perUnit(p: Pick<Listing, "deal" | "price_rupees" | "size_value" | "size_unit">, tr: (x: T3) => string): string | null {
  if (p.deal !== "sale" || !p.size_value || !p.size_unit || !UNITS[p.size_unit] || !p.price_rupees) return null;
  return `${inr(Math.round(p.price_rupees / p.size_value))} / ${tr(UNITS[p.size_unit].short)}`;
}

export function sizeText(p: Pick<Listing, "size_value" | "size_unit">, tr: (x: T3) => string): string | null {
  if (!p.size_value || !p.size_unit || !UNITS[p.size_unit]) return null;
  return `${p.size_value.toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${tr(UNITS[p.size_unit].short)}`;
}

export function PriceLine({ p, big = false }: { p: Listing; big?: boolean }) {
  const tr = useT3();
  const { lang } = useLang();
  if (!p.price_rupees) return <strong className={big ? "text-2xl" : ""}>{tr(["Ask for the price", "ధర అడగండి", "ಬೆಲೆ ಕೇಳಿ"])}</strong>;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <strong className={big ? "font-display text-3xl text-leaf-800" : "font-display text-xl text-leaf-800"}>
        {p.deal === "rent" ? inr(p.price_rupees) : priceWords(p.price_rupees, lang)}</strong>
      {p.deal === "rent" && <span className="text-sm text-ink-2">{tr(["a month", "నెలకు", "ತಿಂಗಳಿಗೆ"])}</span>}
      {p.negotiable && <span className="text-sm text-ink-2">· {tr(["negotiable", "బేరం ఉంది", "ಮಾತುಕತೆ ಸಾಧ್ಯ"])}</span>}
    </span>
  );
}

export function PosterBadge({ p }: { p: Listing }) {
  const tr = useT3();
  if (p.dealer) return <span className="tag">{p.dealer.is_builder ? "🏗️" : "🤝"} {p.dealer.firm || p.dealer.name}</span>;
  const label: Record<string, T3> = { owner: ["Owner", "యజమాని", "ಮಾಲೀಕರು"], broker: ["Broker", "బ్రోకర్", "ದಲ್ಲಾಳಿ"], builder: ["Builder", "బిల్డర్", "ಬಿಲ್ಡರ್"] };
  return <span className="tag">{tr(label[p.poster_type])}</span>;
}

export const countCall = (id: number) => { void request(`/property/${id}/call`, { method: "POST" }).catch(() => undefined); };

/** A listing in a grid: photo, price, size, place. Taps through to the full listing. */
export function ListingCard({ p, compact = false }: { p: Listing; compact?: boolean }) {
  const tr = useT3();
  const { pick } = useLang();
  const k = kindOf(p.kind);
  const ph = p.photos[0];
  const size = sizeText(p, tr);
  const unit = perUnit(p, tr);
  const place = [p.locality, p.town ? pick(p.town.name_en, p.town.name_te) : null].filter(Boolean).join(", ");
  return (
    <article className={`prop-card${p.highlighted ? " is-star" : ""}${p.resolved_at ? " is-done" : ""}${compact ? " is-compact" : ""}`}>
      <Link to={`/property/${p.id}`} className="prop-card-link">
        <div className="prop-card-photo">
          {ph ? <Img src={ph.variants[0]?.url ?? ph.src} srcSet={ph.variants.map((v) => `${v.url} ${v.width}w`).join(", ") || undefined}
            sizes="(min-width: 900px) 300px, 80vw" alt="" loading="lazy" decoding="async" />
            : <span aria-hidden="true" className="prop-card-icon">{k.icon}</span>}
          <span className="prop-card-deal">{p.deal === "rent" ? tr(["To rent", "అద్దెకు", "ಬಾಡಿಗೆಗೆ"]) : tr(["For sale", "అమ్మకానికి", "ಮಾರಾಟಕ್ಕೆ"])}</span>
          {p.highlighted && <PaidLabel className="prop-card-star" />}
          {p.resolved_at && <span className="prop-card-done">✅ {p.deal === "rent" ? tr(["Rented out", "అద్దెకు ఇచ్చేశారు", "ಬಾಡಿಗೆಗೆ ಹೋಗಿದೆ"]) : tr(["Sold", "అమ్ముడైంది", "ಮಾರಾಟವಾಗಿದೆ"])}</span>}
          {p.photos.length > 1 && <span className="prop-card-count">📷 {p.photos.length}</span>}
        </div>
        <div className="prop-card-body">
          <PriceLine p={p} />
          <p className="prop-card-meta">{k.icon} {tr(k.label)}{p.bedrooms ? ` · ${p.bedrooms} BHK` : ""}{size ? ` · ${size}` : ""}</p>
          {unit && <p className="prop-card-unit">{unit}</p>}
          <h3 className="prop-card-title">{p.title}</h3>
          {place && <p className="prop-card-place">📍 {place}</p>}
        </div>
      </Link>
      {!compact && !p.resolved_at && (
        <div className="prop-card-actions">
          <a className="btn btn-small" href={telHref(p.contact_phone)} onClick={() => countCall(p.id)}>📞 {tr(["Call", "కాల్", "ಕರೆ"])}</a>
          <a className="btn btn-small btn-whatsapp" href={`https://wa.me/91${p.contact_phone}?text=${encodeURIComponent(`${p.title} (Mana Ooru)`)}`}
            target="_blank" rel="noopener noreferrer" onClick={() => countCall(p.id)}>WhatsApp</a>
          <PosterBadge p={p} />
        </div>)}
    </article>
  );
}

export const SAFETY: T3 = [
  "Never pay a token advance before you have seen the place, met the owner and checked the documents (sale deed, EC, pass book for land, approved plan for plots). Details are given by the poster; Mana Ooru does not check them.",
  "స్థలం చూడకముందు, యజమానిని కలవకముందు, పత్రాలు (సేల్ డీడ్, ఈసీ, భూమికి పాస్ పుస్తకం, ప్లాట్లకు ఆమోదిత ప్లాన్) చూడకముందు టోకెన్ అడ్వాన్స్ ఇవ్వకండి. వివరాలు పెట్టినవారు ఇచ్చినవి; మన ఊరు వాటిని తనిఖీ చేయదు.",
  "ಸ್ಥಳ ನೋಡುವ, ಮಾಲೀಕರನ್ನು ಭೇಟಿಯಾಗುವ ಮತ್ತು ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸುವ ಮೊದಲು ಟೋಕನ್ ಮುಂಗಡ ನೀಡಬೇಡಿ. ವಿವರಗಳನ್ನು ಹಾಕಿದವರು ನೀಡಿದ್ದಾರೆ; ಮನ ಊರು ಅವುಗಳನ್ನು ಪರಿಶೀಲಿಸುವುದಿಲ್ಲ.",
];
