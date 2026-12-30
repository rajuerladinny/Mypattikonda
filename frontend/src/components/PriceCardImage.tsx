import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { FONT, ensureFonts } from "../canvasUtil";
import { ooruSlug, siteUrl } from "../ooru";
import { trackShare } from "./shareCount";
import { StoryButton } from "./StoryCard";
import { todayIST } from "../util";
import { shareLink } from "./shareLink";

/** "Today's prices" card: a picture of every crop's price at the town's market, drawn on the phone
 *  (so Telugu and Kannada use the phone's own fonts) and shared straight to WhatsApp as an image, or
 *  as plain text for phones that can't share pictures. Crops this phone pinned come first. */

interface Item { name_kn?: string; source?: string | null; slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; date: string; price: number; min: number; max: number; previous: number | null }
export interface Summary { rythu?: boolean; market_kn?: string; market: string; market_en: string; market_te: string; town_en?: string; town_te?: string; items: Item[] }
type Lang = "en" | "te" | "kn";

const fmt = (n: number) => "₹" + (Math.round(n * 100) / 100).toLocaleString("en-IN");

const WORDS = {
  en: { title: (t: string, m: string) => (t && t !== m ? `${t} · ${m} market` : `${m} market prices`), kg: "/kg", qtl: "/qtl",
    since: "since last", foot: "Daily prices and alerts on the site · Wholesale prices; they can change", today: "Today's prices", locale: "en-IN" },
  te: { title: (t: string, m: string) => (t && t !== m ? `${t} · ${m} మార్కెట్` : `${m} మార్కెట్ ధరలు`), kg: "/కిలో", qtl: "/క్వింటాల్",
    since: "గతసారి కంటే", foot: "రోజూ ధరలు, అలర్ట్‌ల కోసం సైట్ చూడండి · టోకు ధరలు, మారవచ్చు", today: "నేటి ధరలు", locale: "te-IN" },
  kn: { title: (t: string, m: string) => (t && t !== m ? `${t} · ${m} ಮಾರುಕಟ್ಟೆ` : `${m} ಮಾರುಕಟ್ಟೆ ಬೆಲೆ`), kg: "/ಕೆಜಿ", qtl: "/ಕ್ವಿಂಟಲ್",
    since: "ಹಿಂದಿನದಕ್ಕಿಂತ", foot: "ದಿನದ ಬೆಲೆ ಮತ್ತು ಸೂಚನೆಗಳಿಗೆ ಸೈಟ್ ನೋಡಿ · ಸಗಟು ಬೆಲೆ; ಬದಲಾಗಬಹುದು", today: "ಇಂದಿನ ಬೆಲೆ", locale: "kn-IN" },
};

const cropName = (it: Item, lang: Lang) => (lang === "kn" ? it.name_kn || it.name_en : lang === "te" ? it.name_te : it.name_en);
const townName = (s: Summary, lang: Lang) => (lang === "en" ? s.town_en : s.town_te || s.town_en) ?? "";
const marketName = (s: Summary, lang: Lang) => (lang === "kn" ? s.market_kn || s.market_en : lang === "te" ? s.market_te : s.market_en);
const change = (it: Item) => (it.previous === null ? 0 : Math.round((it.price - it.previous) * 100) / 100);

/** Pinned crops (from the "For you" card on this phone) first, the rest in the server's order. */
export function orderByPins(items: Item[], slug = ooruSlug()): Item[] {
  let pins: string[] = [];
  try { pins = (JSON.parse(localStorage.getItem(`mana-ooru-pins:${slug}`) ?? "null")?.crops as string[]) ?? []; } catch { /* none */ }
  const rank = (i: Item) => (pins.includes(i.slug) ? pins.indexOf(i.slug) : pins.length);
  return [...items].sort((a, b) => rank(a) - rank(b));
}

function sourceLine(summary: Summary, lang: Lang) {
  const label = summary.rythu ? { en: "Farmers’ market · Source", te: "రైతు బజారు · మూలం", kn: "ರೈತ ಮಾರುಕಟ್ಟೆ · ಮೂಲ" }[lang]
    : { en: "Wholesale · Source", te: "టోకు · మూలం", kn: "ಸಗಟು · ಮೂಲ" }[lang];
  return `${label} · ${[...new Set(summary.items.map(item => item.source))].join(", ")}`;
}

export function priceText(s: Summary, lang: Lang, url: string): string {
  const w = WORDS[lang];
  const day = s.items[0] ? new Date(s.items[0].date + "T00:00:00+05:30") : new Date();
  const lines = s.items.map((it) => {
    const c = change(it);
    const arrow = c > 0 ? ` ▲ +${fmt(c)}` : c < 0 ? ` ▼ −${fmt(-c)}` : "";
    return `• ${cropName(it, lang)}: ${fmt(it.price)}${it.unit === "kg" ? w.kg : w.qtl}${arrow} · ${it.source ?? ""}`;
  });
  return [`🍅 *${w.title(townName(s, lang), marketName(s, lang))}*`,
    day.toLocaleDateString(w.locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }),
    "", ...lines, "", sourceLine(s, lang), `${w.today}: ${url}`].join("\n");
}

export function drawCard(s: Summary, lang: Lang, site: string): HTMLCanvasElement {
  const w = WORDS[lang];
  // Square when it fits (best for WhatsApp); rows get taller when there are only a few crops.
  const W = 1080, top = 300, n = Math.max(1, s.items.length);
  const rowH = Math.max(104, Math.min(150, Math.floor((1080 - top - 220) / n)));
  const H = Math.max(1080, top + n * rowH + 190);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const font = (w: number, px: number) => FONT(w, px).replace("system-ui", '"Noto Sans Kannada Variable", system-ui');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0f3a9e"); bg.addColorStop(1, "#174AC6");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  let size = 64;
  const title = w.title(townName(s, lang), marketName(s, lang));
  do { g.font = font(800, size); size -= 4; } while (g.measureText(title).width > W - 128 && size > 36);
  g.fillText(title, 64, 120);
  const day = s.items[0] ? new Date(s.items[0].date + "T00:00:00+05:30") : new Date();
  g.font = font(500, 38); g.globalAlpha = 0.85;
  g.fillText(day.toLocaleDateString(w.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }), 64, 182);
  g.globalAlpha = 1;
  g.fillStyle = "#fff";
  g.beginPath(); g.roundRect(40, top - 70, W - 80, s.items.length * rowH + 60, 28); g.fill();
  s.items.forEach((it, i) => {
    const y = top + i * rowH;
    if (i) { g.fillStyle = "#e6e9f2"; g.fillRect(72, y - 62, W - 144, 2); }
    g.fillStyle = "#14213d"; g.font = font(700, 46); g.textAlign = "left";
    g.fillText(cropName(it, lang), 80, y);
    const ch = change(it);
    g.font = font(400, 28); g.fillStyle = "#5b6475";
    g.fillText(`${fmt(it.min)} – ${fmt(it.max)}`, 80, y + 34);
    if (ch) {
      const x = 80 + g.measureText(`${fmt(it.min)} – ${fmt(it.max)}   `).width;
      g.fillStyle = ch > 0 ? "#1a7f37" : "#c23b22"; g.font = font(700, 28);
      g.fillText(`${ch > 0 ? "+" : "−"}${fmt(Math.abs(ch))} ${w.since}`, x, y + 34);
    }
    g.textAlign = "right"; g.font = font(800, 50); g.fillStyle = "#14213d";
    g.fillText(fmt(it.price) + (it.unit === "kg" ? w.kg : w.qtl), W - 150, y + 8);
    if (ch) {
      g.fillStyle = ch > 0 ? "#1a7f37" : "#c23b22"; g.font = font(800, 46);
      g.fillText(ch > 0 ? "▲" : "▼", W - 80, y + 8);
    }
    g.textAlign = "left";
  });
  g.fillStyle = "#fff"; g.font = font(700, 40);
  g.fillText(site.replace(/^https?:\/\//, ""), 64, H - 96, W - 128);
  g.font = font(400, 28); g.globalAlpha = 0.85;
  g.fillText(sourceLine(s, lang), 64, H - 50, W - 128);
  g.globalAlpha = 1;
  return c;
}

/** Image card and "send as text" buttons. `compact` is the home page version, under the price strip. */
export function PriceCardButton({ market, compact }: { market?: string; compact?: boolean }) {
  const { pick, lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const q = useQuery({ queryKey: ["price-summary", market ?? ""], staleTime: 5 * 60_000,
    queryFn: () => request<Summary>("/market-prices/summary", { params: { market } }) });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const today = todayIST();
  const sourced = q.data?.items.filter((item) => item.date === today && item.source?.trim());
  if (!q.data || !sourced?.length) return null;
  const s: Summary = { ...q.data, items: orderByPins(sourced) };
  const l: Lang = lang === "te" ? "te" : lang === "kn" ? "kn" : "en";
  const path = market ? `/market-prices?market=${encodeURIComponent(market)}` : "/market-prices";
  const file = `${ooruSlug()}-prices-${s.items[0].date}.png`;
  const make = async () => {
    setBusy(true);
    try {
      await ensureFonts();
      const canvas = drawCard(s, l, siteUrl(path));
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) return;
      const f = new File([blob], file, { type: "image/png" });
      const text = `${WORDS[l].today}: ${shareLink(path, l)}`;
      if (navigator.canShare?.({ files: [f] })) {
        const shared = await navigator.share({ files: [f], text }).then(() => true, () => false);
        if (shared) trackShare("prices");
      } else {
        setPreview(URL.createObjectURL(blob));
      }
    } finally {
      setBusy(false);
    }
  };
  const wa = `https://wa.me/?text=${encodeURIComponent(priceText(s, l, shareLink(path, l)))}`;
  return (
    <div className={compact ? "price-share compact" : "price-share"}>
      <div className="btn-row">
        <button type="button" className={`btn btn-secondary${compact ? " btn-small" : ""}`} onClick={make} disabled={busy}>
          🖼️ {compact ? say("Share today's prices", "నేటి ధరలు షేర్ చేయండి", "ಇಂದಿನ ಬೆಲೆ ಹಂಚಿಕೊಳ್ಳಿ") : say("Price card for WhatsApp", "వాట్సాప్ కోసం ధరల కార్డు", "ವಾಟ್ಸಾಪ್‌ಗೆ ಬೆಲೆ ಕಾರ್ಡ್")}</button>
        <a className={`btn btn-quiet${compact ? " btn-small" : ""}`} href={wa} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("prices_text")}>
          💬 {say("Send as text", "టెక్స్ట్‌గా పంపండి", "ಪಠ್ಯವಾಗಿ ಕಳುಹಿಸಿ")}</a>
        {!compact && <StoryButton file={`prices-${s.items[0].date}`} make={() => {
          const day = new Date(s.items[0].date + "T00:00:00+05:30").toLocaleDateString(WORDS[l].locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
          return { eyebrow: `🍅 ${WORDS[l].today} · ${day}`, title: WORDS[l].title(townName(s, l), marketName(s, l)),
            rows: s.items.slice(0, 8).map((it) => { const c = change(it); return [cropName(it, l), `${fmt(it.price)}${it.unit === "kg" ? WORDS[l].kg : WORDS[l].qtl}${c > 0 ? " ▲" : c < 0 ? " ▼" : ""}`] as [string, string]; }),
            path, note: sourceLine(s, l) };
        }} />}
      </div>
      {preview && (
        <div className="panel" style={{ marginTop: 12, width: "100%" }}>
          <img src={preview} alt={say("Today's price card", "నేటి ధరల కార్డు", "ಇಂದಿನ ಬೆಲೆ ಕಾರ್ಡ್")} style={{ width: "100%", maxWidth: 420, borderRadius: 12 }} />
          <div className="btn-row" style={{ marginTop: 8 }}>
            <a className="btn" href={preview} download={file} onClick={() => trackShare("prices")}>{say("Download image", "చిత్రం డౌన్‌లోడ్", "ಚಿತ್ರ ಡೌನ್‌ಲೋಡ್")}</a>
            <button type="button" className="btn btn-quiet" onClick={() => setPreview(null)}>{say("Close", "మూసివేయండి", "ಮುಚ್ಚಿ")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
