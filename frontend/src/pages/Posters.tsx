import { appWords } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { DEFAULT_OORU, townPath, useOoru, withOoru } from "../ooru";

/* Printable A4 posters with a QR code, to stick up at the market, bus station, shops and autos.
   Each poster is in Telugu and English and points to one page of the site. */

interface Kind { key: string; path: string; icon: string; te: string; en: string; sub_te: string; sub_en: string }
const KINDS: Kind[] = [
  { key: "today", path: "/today", icon: "☀️", te: "శుభోదయం {townTe}", en: "Good morning, {town}",
    sub_te: "నేటి ధరలు, వాతావరణం, కరెంట్ కోతలు, బస్సులు — ఒకే చోట", sub_en: "Today's prices, weather, power cuts and buses in one place" },
  { key: "prices", path: "/market-prices", icon: "🍅", te: "నేటి టమాటా ధర", en: "Today's tomato price",
    sub_te: "{townTe}, చుట్టుపక్కల మార్కెట్ ధరలు రోజూ", sub_en: "{town} and nearby market prices, every day" },
  { key: "buses", path: "/buses", icon: "🚌", te: "బస్సు సమయాలు", en: "Bus timings",
    sub_te: "{townTe} బస్ స్టేషన్ నుండి అన్ని మార్గాలు", sub_en: "Every route from the {town} bus station" },
  { key: "wishes", path: "/wishes", icon: "🎂", te: "శుభాకాంక్షలు, శ్రద్ధాంజలి", en: "Wishes and condolences",
    sub_te: "పుట్టినరోజు, వివాహ శుభాకాంక్షలు ఫోటోతో పెట్టండి", sub_en: "Post birthday and wedding wishes with a photo" },
  { key: "site", path: "/", icon: "📱", te: "మన ఊరి వెబ్‌సైట్", en: "Our town's website",
    sub_te: appWords("దుకాణాలు, వైద్యులు, ప్రకటనలు, ప్రభుత్వ పథకాలు, బస్సులు", "దుకాణాలు, ప్రకటనలు, ప్రభుత్వ పథకాలు, బస్సులు"), sub_en: appWords("Shops, doctors, notices, government schemes, buses", "Shops, notices, government schemes, buses") },
  { key: "shop", path: "", icon: "🛍️", te: "మా దుకాణం ఆన్‌లైన్‌లో", en: "Find our shop online",
    sub_te: "సమయాలు, ఫోన్, వాట్సాప్, UPI చెల్లింపు", sub_en: "Hours, phone, WhatsApp and Pay by UPI" },
];

export function Posters() {
  const { pick } = useLang();
  const { town } = useOoru();
  const fill = (text: string) => text.replaceAll("{townTe}", town.name_te).replaceAll("{town}", town.name_en);
  useTitle(pick("Posters to print", "ప్రింట్ చేయడానికి పోస్టర్లు"));
  const [key, setKey] = useState("today");
  const [shop, setShop] = useState("");
  const shops = useQuery({ queryKey: ["places", { poster: true }], queryFn: () => api.places({ limit: 100 }), enabled: key === "shop" });
  // Pattikonda is a tomato market town; other towns' price poster is plain market prices.
  const kinds = town.slug === DEFAULT_OORU ? KINDS
    : KINDS.map((k) => (k.key === "prices" ? { ...k, te: "నేటి మార్కెట్ ధరలు", en: "Today's market prices" } : k));
  const kind = kinds.find((k) => k.key === key)!;
  const place = shops.data?.items.find((p) => p.slug === shop);
  const path = key === "shop" ? (place ? placePath(place.category.group, place.category.slug, place.slug) : "") : kind.path;
  const site = window.location.host + townPath("").replace(/\/$/, "");
  return (
    <div className="wrap posters-page">
      <div className="no-print">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Posters to print", "ప్రింట్ పోస్టర్లు")}</nav>
        <h1>🖨️ {pick("Posters to print", "ప్రింట్ చేయడానికి పోస్టర్లు")}</h1>
        <p>{pick("Print an A4 poster with a QR code and stick it up at the market, bus station, your shop or an auto. People scan it with their phone camera to open the page.",
          "QR కోడ్‌తో A4 పోస్టర్ ప్రింట్ చేసి మార్కెట్, బస్ స్టేషన్, మీ దుకాణం లేదా ఆటోపై అతికించండి. ఫోన్ కెమెరాతో స్కాన్ చేస్తే పేజీ తెరుచుకుంటుంది.")}</p>
        <div className="seg" role="group" style={{ flexWrap: "wrap", marginBottom: 12 }}>
          {kinds.map((k) => <button key={k.key} type="button" aria-pressed={key === k.key} onClick={() => setKey(k.key)}>{k.icon} {pick(k.en, k.te)}</button>)}
        </div>
        {key === "shop" && (
          <div className="field" style={{ maxWidth: 420 }}>
            <label htmlFor="poster-shop">{pick("Which listing?", "ఏ దుకాణం?")}</label>
            <select id="poster-shop" value={shop} onChange={(e) => setShop(e.target.value)}>
              <option value="">{pick("Choose", "ఎంచుకోండి")}</option>
              {shops.data?.items.filter((p) => !p.is_fictional).map((p) => <option key={p.slug} value={p.slug}>{pick(p.name_en, p.name_te)}</option>)}
            </select>
          </div>
        )}
        <div className="btn-row" style={{ margin: "12px 0 24px" }}>
          <button type="button" className="btn" onClick={() => window.print()} disabled={!path}>🖨️ {pick("Print", "ప్రింట్")}</button>
          <span className="small muted" style={{ alignSelf: "center" }}>{pick("Tip: choose A4 and 'Fit to page'. Save as PDF to print at a shop.", "సూచన: A4, 'Fit to page' ఎంచుకోండి. షాపులో ప్రింట్ కోసం PDF గా సేవ్ చేయండి.")}</span>
        </div>
      </div>

      {path ? (
        <section className="poster-sheet" aria-label={pick("Poster preview", "పోస్టర్")}>
          <div className="poster-top">
            <span className="poster-icon" aria-hidden="true">{kind.icon}</span>
            {town.second_lang !== "hi" && <h2 className="poster-te" lang="te">{key === "shop" && place ? (place.name_te ?? place.name_en) : fill(kind.te)}</h2>}
            <p className="poster-en">{key === "shop" && place ? place.name_en : fill(kind.en)}</p>
          </div>
          <img className="poster-qr" src={withOoru(`/api/qr.svg?path=${encodeURIComponent(path)}`)} alt={pick("QR code", "QR కోడ్")} />
          {town.second_lang !== "hi" && <p className="poster-scan" lang="te">📷 ఫోన్ కెమెరాతో స్కాన్ చేయండి</p>}
          <p className="poster-scan-en">Scan with your phone camera</p>
          {/* The town's language (only for Telugu towns: these subtitles have no Kannada yet), then English. */}
          {town.second_lang !== "kn" && town.second_lang !== "hi" && <p className="poster-sub" lang="te">{fill(kind.sub_te)}</p>}
          <p className="poster-sub-en">{fill(kind.sub_en)}</p>
          <p className="poster-url">{site}{path === "/" ? "" : path}</p>
          <p className="poster-foot">{town.name_en} · {town.name_te} · {town.second_lang === "hi" ? "in English" : pick("in Telugu and English", "తెలుగు, ఇంగ్లీషులో")}</p>
        </section>
      ) : <p className="panel panel-mist no-print">{pick("Choose a listing to make its poster.", "పోస్టర్ కోసం దుకాణం ఎంచుకోండి.")}</p>}
    </div>
  );
}

function placePath(group: string, category: string, slug: string) {
  if (category === "pattikonda-temples") return `/temples/${slug}`;
  const prefix: Record<string, string> = { shops: "shops", education: "education", movies: "cinemas", visit: "visit" };
  return `/${prefix[group] ?? "places"}/${slug}`;
}
