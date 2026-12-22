import { useState } from "react";
import { FONT, ensureFonts, fitText, loadImage, shareCanvas, wrapText } from "../canvasUtil";
import { useLang } from "../i18n";
import { useOoru, siteUrl } from "../ooru";
import { logoUrl } from "./Logo";
import { trackShare } from "./shareCount";
import { shareLink } from "./shareLink";

/** An Instagram Story picture (1080 × 1920), drawn on the phone in the site's green, with the town's
 *  emblem. The phone's share sheet sends it straight to Instagram (Story, post or Direct); the page's
 *  link is copied at the same time so it can be added with Instagram's link sticker. No Instagram
 *  account, app or approval is needed for this. */
export interface Story {
  /** Small line above the title, e.g. "Gold rate today". */
  eyebrow: string;
  title: string;
  /** One large figure, e.g. "₹12 lakh". */
  big?: string;
  /** Label and value pairs shown as a list. */
  rows?: [string, string][];
  /** Smaller lines under the figure. */
  lines?: string[];
  photo?: string | null;
  /** The page this card is about, e.g. "/gold". */
  path: string;
  /** Small print at the bottom of the card. */
  note?: string;
}

const W = 1080, H = 1920, P = 84;

export async function drawStory(s: Story, town: { slug: string; name_en: string; name_te: string; logo_v?: string }, te: boolean): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  // Background: the footer's deep green with a warm glow, so every story looks like Mana Ooru.
  g.fillStyle = "#0a3324"; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W, 0, 0, W, 0, W * 1.2);
  glow.addColorStop(0, "rgba(242,182,50,0.30)"); glow.addColorStop(1, "rgba(242,182,50,0)");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const glow2 = g.createRadialGradient(0, H, 0, 0, H, W * 1.1);
  glow2.addColorStop(0, "rgba(47,138,99,0.55)"); glow2.addColorStop(1, "rgba(47,138,99,0)");
  g.fillStyle = glow2; g.fillRect(0, 0, W, H);
  const bar = g.createLinearGradient(0, 0, W, 0);
  bar.addColorStop(0, "#e2492d"); bar.addColorStop(0.5, "#f2b632"); bar.addColorStop(1, "#2f8a63");
  g.fillStyle = bar; g.fillRect(0, 0, W, 12);

  // Town header (kept below Instagram's own top bar).
  const top = 190;
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(P, top, 120, 120, 30); g.fill();
  const logo = await loadImage(logoUrl(town.slug, town.logo_v));
  if (logo) g.drawImage(logo, P + 14, top + 14, 92, 92);
  g.fillStyle = "#fff"; g.font = FONT(800, 58);
  fitText(g, te ? town.name_te : town.name_en, P + 150, top + 62, W - P * 2 - 150);
  g.font = FONT(500, 34); g.fillStyle = "rgba(255,255,255,0.72)";
  g.fillText("మన ఊరు · Mana Ooru", P + 150, top + 108);

  // White card with the content.
  const cardW = W - P * 2;
  let cardY = top + 190;
  const photo = s.photo ? await loadImage(s.photo) : null;
  const photoH = photo ? 560 : 0;
  // Measure first on a scratch pass, so the card fits its content.
  const body = (draw: boolean) => {
    let yy = cardY + (photo ? photoH : 0) + 84;
    const x = P + 56, mw = cardW - 112;
    g.textAlign = "left";
    g.font = FONT(800, 30); g.fillStyle = "#c2410c";
    if (draw) fitText(g, s.eyebrow.toUpperCase(), x, yy, mw); yy += 66;
    g.font = FONT(800, 58); g.fillStyle = "#14261c";
    yy = draw ? wrapText(g, s.title, x, yy, mw, 70, 4) : yy + Math.min(4, lines(g, s.title, mw)) * 70;
    if (s.big) { yy += 26; g.font = FONT(800, 96); g.fillStyle = "#0f5132"; if (draw) fitText(g, s.big, x, yy + 70, mw); yy += 110; }
    for (const l of s.lines ?? []) { g.font = FONT(500, 38); g.fillStyle = "#4b5563"; if (draw) fitText(g, l, x, yy + 34, mw); yy += 56; }
    if (s.rows?.length) {
      yy += 20;
      for (const [k, v] of s.rows) {
        if (draw) { g.fillStyle = "#e7efe9"; g.fillRect(x, yy - 6, mw, 2); }
        g.font = FONT(800, 44); const vw = g.measureText(v).width;
        g.font = FONT(600, 38); const kw = g.measureText(k).width;
        const oneLine = kw + vw + 40 <= mw;
        g.fillStyle = "#374151"; g.textAlign = "left";
        if (draw) fitText(g, k, x, yy + 52, oneLine ? mw - vw - 40 : mw);
        g.font = FONT(800, 44); g.fillStyle = "#14261c"; g.textAlign = oneLine ? "right" : "left";
        if (draw) fitText(g, v, oneLine ? x + mw : x, oneLine ? yy + 54 : yy + 112, mw);
        g.textAlign = "left";
        yy += oneLine ? 90 : 148;
      }
    }
    return yy + 40;
  };
  // Centre the card between the town header and the address at the bottom.
  const minY = cardY, maxBottom = H - 330;
  const cardH = Math.min(maxBottom - cardY, body(false) - cardY);
  cardY = Math.max(minY, Math.round((minY + maxBottom - cardH) / 2 - 40));
  g.save();
  g.shadowColor = "rgba(0,0,0,0.35)"; g.shadowBlur = 40; g.shadowOffsetY = 16;
  g.fillStyle = "#fffdf7"; g.beginPath(); g.roundRect(P, cardY, cardW, cardH, 44); g.fill();
  g.restore();
  g.save(); g.beginPath(); g.roundRect(P, cardY, cardW, cardH, 44); g.clip();
  if (photo) {
    g.save(); g.beginPath(); g.rect(P, cardY, cardW, photoH); g.clip();
    const sc = Math.max(cardW / photo.width, photoH / photo.height);
    const pw = photo.width * sc, ph = photo.height * sc;
    g.drawImage(photo, P + (cardW - pw) / 2, cardY + (photoH - ph) / 2, pw, ph);
    g.restore();
  }
  body(true);
  g.restore();

  // Bottom: the address, where the link sticker usually goes.
  const url = siteUrl(s.path).replace(/^https?:\/\//, "");
  g.font = FONT(700, 38);
  const tw = Math.min(W - P * 2, g.measureText(url).width + 96);
  const by = H - 250;
  g.fillStyle = "#f2b632"; g.beginPath(); g.roundRect((W - tw) / 2, by, tw, 92, 46); g.fill();
  g.fillStyle = "#0a3324"; g.textAlign = "center";
  fitText(g, url, W / 2, by + 60, tw - 60);
  g.textAlign = "center"; g.font = FONT(500, 30); g.fillStyle = "rgba(255,255,255,0.75)";
  if (s.note) wrapText(g, s.note, W / 2, by + 146, W - P * 2, 40, 2);
  g.textAlign = "left";
  return c;
}

/** How many wrapped lines a text takes (for measuring). */
function lines(g: CanvasRenderingContext2D, text: string, mw: number): number {
  let n = 1, line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > mw && line) { n += 1; line = w; } else line = t;
  }
  return n;
}

/** "📸 Instagram Story" button. `make` builds the card's words from the page's data. */
export function StoryButton({ make, file, small = false }: { make: (te: boolean) => Story; file: string; small?: boolean }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const te = lang === "te";
  const say = (en: string, tel: string, kn: string) => (lang === "kn" ? kn : te ? tel : en);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { img: string | null; link: string }>(null);
  const go = async () => {
    setBusy(true);
    try {
      const s = make(te);
      const link = shareLink(s.path, lang);
      try { await navigator.clipboard.writeText(link); } catch { /* the link is shown below as well */ }
      const c = await drawStory(s, town, te);
      trackShare("story");
      const download = await shareCanvas(c, `${town.slug}-${file}.png`, link);
      setDone({ img: download, link });
    } finally { setBusy(false); }
  };
  return (
    <div className="story-share">
      <button type="button" className={`btn btn-insta${small ? " btn-small" : ""}`} onClick={go} disabled={busy}>
        <span aria-hidden="true">📸</span> {busy ? say("Making…", "తయారవుతోంది…", "ಸಿದ್ಧವಾಗುತ್ತಿದೆ…") : say("Instagram Story", "ఇన్‌స్టా స్టోరీ", "ಇನ್‌ಸ್ಟಾ ಸ್ಟೋರಿ")}
      </button>
      {done && (
        <div className="story-tip small" role="status">
          {done.img && <a href={done.img} download={`${town.slug}-${file}.png`} className="story-thumb"><img src={done.img} alt="" /></a>}
          <p style={{ margin: 0 }}>
            {done.img
              ? say("Download the picture, then add it to your Story in Instagram.", "చిత్రాన్ని డౌన్‌లోడ్ చేసి, ఇన్‌స్టాగ్రామ్‌లో మీ స్టోరీకి జోడించండి.", "ಚಿತ್ರವನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ, ಇನ್‌ಸ್ಟಾಗ್ರಾಂ ಸ್ಟೋರಿಗೆ ಸೇರಿಸಿ.")
              : say("Pick Instagram, then Story.", "ఇన్‌స్టాగ్రామ్, ఆపై స్టోరీ ఎంచుకోండి.", "ಇನ್‌ಸ್ಟಾಗ್ರಾಂ, ನಂತರ ಸ್ಟೋರಿ ಆಯ್ಕೆಮಾಡಿ.")}{" "}
            {say("The link is copied: add it with the 🔗 Link sticker so friends can open the page.",
              "లింక్ కాపీ అయింది: 🔗 లింక్ స్టిక్కర్‌తో జోడిస్తే స్నేహితులు పేజీ తెరవగలరు.",
              "ಲಿಂಕ್ ಕಾಪಿ ಆಗಿದೆ: 🔗 ಲಿಂಕ್ ಸ್ಟಿಕ್ಕರ್‌ನಿಂದ ಸೇರಿಸಿ.")}
            <br /><span className="muted" style={{ wordBreak: "break-all" }}>{done.link}</span>
          </p>
        </div>)}
    </div>
  );
}
