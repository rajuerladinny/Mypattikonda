import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { FONT, ensureFonts } from "../canvasUtil";
import { siteUrl } from "../ooru";

/** "Today's prices" card: a square picture of every crop's price at a market, drawn on the phone
 *  (so Telugu uses the phone's own font) and shared straight to WhatsApp as an image. */

interface Item { slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; date: string; price: number; min: number; max: number; previous: number | null }
interface Summary { market: string; market_en: string; market_te: string; items: Item[] }

const fmt = (n: number) => "₹" + (Math.round(n * 100) / 100).toLocaleString("en-IN");

export function drawCard(s: Summary, lang: "en" | "te", site: string): HTMLCanvasElement {
  // Square when it fits (best for WhatsApp); rows get taller when there are only a few crops.
  const W = 1080, top = 300, n = Math.max(1, s.items.length);
  const rowH = Math.max(104, Math.min(150, Math.floor((1080 - top - 220) / n)));
  const H = Math.max(1080, top + n * rowH + 190);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const font = FONT;
  // background
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0f3a9e"); bg.addColorStop(1, "#174AC6");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  const te = lang === "te";
  g.font = font(800, 64);
  g.fillText(te ? `${s.market_te} మార్కెట్ ధరలు` : `${s.market_en} market prices`, 64, 120);
  const day = s.items[0] ? new Date(s.items[0].date + "T00:00:00+05:30") : new Date();
  g.font = font(500, 38); g.globalAlpha = 0.85;
  g.fillText(day.toLocaleDateString(te ? "te-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }), 64, 182);
  g.globalAlpha = 1;
  // table panel
  g.fillStyle = "#fff";
  const panelH = s.items.length * rowH + 60;
  g.beginPath(); g.roundRect(40, top - 70, W - 80, panelH, 28); g.fill();
  s.items.forEach((it, i) => {
    const y = top + i * rowH;
    if (i) { g.fillStyle = "#e6e9f2"; g.fillRect(72, y - 62, W - 144, 2); }
    g.fillStyle = "#14213d"; g.font = font(700, 46); g.textAlign = "left";
    g.fillText(te ? it.name_te : it.name_en, 80, y);
    g.font = font(400, 28); g.fillStyle = "#5b6475";
    g.fillText(`${fmt(it.min)} – ${fmt(it.max)}`, 80, y + 34);
    g.textAlign = "right"; g.font = font(800, 50); g.fillStyle = "#14213d";
    const unit = it.unit === "kg" ? (te ? "/కిలో" : "/kg") : (te ? "/క్వింటాల్" : "/qtl");
    g.fillText(fmt(it.price) + unit, W - 150, y + 8);
    if (it.previous !== null && it.previous !== it.price) {
      const up = it.price > it.previous;
      g.fillStyle = up ? "#1a7f37" : "#c23b22"; g.font = font(800, 46);
      g.fillText(up ? "▲" : "▼", W - 80, y + 8);
    }
    g.textAlign = "left";
  });
  // footer
  g.fillStyle = "#fff"; g.font = font(700, 40);
  g.fillText(site.replace(/^https?:\/\//, ""), 64, H - 96);
  g.font = font(400, 28); g.globalAlpha = 0.85;
  g.fillText(te ? "రోజూ ధరలు, అలర్ట్‌ల కోసం సైట్ చూడండి · టోకు ధరలు, మారవచ్చు" : "Daily prices and alerts on the site · Wholesale prices; they can change", 64, H - 50);
  g.globalAlpha = 1;
  return c;
}

export function PriceCardButton({ market }: { market: string }) {
  const { pick, lang } = useLang();
  const q = useQuery({ queryKey: ["price-summary", market], queryFn: () => request<Summary>("/market-prices/summary", { params: { market } }) });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  if (!q.data || q.data.items.length === 0) return null;
  const make = async () => {
    setBusy(true);
    try {
      await ensureFonts();
      const canvas = drawCard(q.data!, lang === "te" ? "te" : "en", siteUrl("").replace(/\/$/, ""));
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) return;
      const file = new File([blob], `pattikonda-prices-${q.data!.items[0].date}.png`, { type: "image/png" });
      const text = `${pick("Today's prices", "నేటి ధరలు")}: ${siteUrl("/market-prices")}`;
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text }).catch(() => undefined);
      } else {
        setPreview(URL.createObjectURL(blob));
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={make} disabled={busy}>🖼️ {pick("Price card for WhatsApp", "వాట్సాప్ కోసం ధరల కార్డు")}</button>
      {preview && (
        <div className="panel" style={{ marginTop: 12, width: "100%" }}>
          <img src={preview} alt={pick("Today's price card", "నేటి ధరల కార్డు")} style={{ width: "100%", maxWidth: 420, borderRadius: 12 }} />
          <div className="btn-row" style={{ marginTop: 8 }}>
            <a className="btn" href={preview} download={`pattikonda-prices-${q.data.items[0].date}.png`}>{pick("Download image", "చిత్రం డౌన్‌లోడ్")}</a>
            <button type="button" className="btn btn-quiet" onClick={() => setPreview(null)}>{pick("Close", "మూసివేయండి")}</button>
          </div>
        </div>
      )}
    </>
  );
}
