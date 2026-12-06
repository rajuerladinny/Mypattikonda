import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { Logo } from "../components/Logo";
import { trackShare } from "../components/shareCount";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { useTitle } from "../util";

type T3 = [string, string, string];
interface Item { to: string; icon: string; label: T3; sub?: T3; strong?: boolean }

/** The "link in bio" page for the town's Instagram (and anywhere one link has to lead to everything):
 *  large buttons to the pages people come for, today's first. Empty sections are left out by themselves. */
const ITEMS: Item[] = [
  { to: "/today", icon: "☀️", label: ["Today's card", "నేటి కార్డు", "ಇಂದಿನ ಕಾರ್ಡ್"], sub: ["Weather, prices, Rahu kalam, buses", "వాతావరణం, ధరలు, రాహుకాలం, బస్సులు", "ಹವಾಮಾನ, ಬೆಲೆ, ರಾಹುಕಾಲ, ಬಸ್"], strong: true },
  { to: "/market-prices", icon: "🍅", label: ["Market prices today", "నేటి మార్కెట్ ధరలు", "ಇಂದಿನ ಮಾರುಕಟ್ಟೆ ಬೆಲೆ"] },
  { to: "/gold", icon: "🪙", label: ["Gold and silver rate", "బంగారం, వెండి ధర", "ಚಿನ್ನ, ಬೆಳ್ಳಿ ದರ"] },
  { to: "/property", icon: "🏡", label: ["Property: buy, sell, rent", "ఇళ్లు, స్థలాలు: కొనండి, అమ్మండి, అద్దె", "ಆಸ್ತಿ: ಖರೀದಿ, ಮಾರಾಟ, ಬಾಡಿಗೆ"] },
  { to: "/property/post", icon: "➕", label: ["Post your plot or house free", "మీ స్థలం, ఇల్లు ఉచితంగా పెట్టండి", "ನಿವೇಶನ, ಮನೆ ಉಚಿತವಾಗಿ ಹಾಕಿ"] },
  { to: "/jobs", icon: "💼", label: ["Jobs", "ఉద్యోగాలు", "ಉದ್ಯೋಗಗಳು"] },
  { to: "/events", icon: "🎉", label: ["Events", "కార్యక్రమాలు", "ಕಾರ್ಯಕ್ರಮಗಳು"] },
  { to: "/weather", icon: "🌦️", label: ["Weather and rain", "వాతావరణం, వర్షం", "ಹವಾಮಾನ, ಮಳೆ"] },
  { to: "/buses", icon: "🚌", label: ["Bus times", "బస్సు సమయాలు", "ಬಸ್ ಸಮಯ"] },
  { to: "/ask", icon: "🙋", label: ["Ask the town", "ఊరిని అడగండి", "ಊರನ್ನು ಕೇಳಿ"] },
  { to: "/guides/autopay", icon: "🔁", label: ["See and stop all your Autopays", "మీ ఆటోపేలన్నీ చూడండి, ఆపండి", "ನಿಮ್ಮ ಎಲ್ಲಾ ಆಟೋಪೇ ನೋಡಿ, ನಿಲ್ಲಿಸಿ"] },
  { to: "/shops", icon: "🏪", label: ["Shops and services", "దుకాణాలు, సేవలు", "ಅಂಗಡಿಗಳು, ಸೇವೆಗಳು"] },
  { to: "/advertise", icon: "📣", label: ["Advertise your business", "మీ వ్యాపారానికి ప్రకటన", "ನಿಮ್ಮ ವ್ಯಾಪಾರಕ್ಕೆ ಜಾಹೀರಾತು"] },
];

export function Links() {
  const { lang, t } = useLang();
  const { town } = useOoru();
  const { has } = useSections();
  const tr = (x: T3) => (lang === "kn" ? x[2] : lang === "te" ? x[1] : x[0]);
  const name = lang === "en" ? town.name_en : town.name_te || town.name_en;
  useTitle(`${name} · ${t("nav.links")}`);
  const wa = useQuery({ queryKey: ["wa-links"], staleTime: 3600_000,
    queryFn: () => request<{ channel_url: string | null; instagram?: string | null }>("/whatsapp/links") }).data;
  const items = ITEMS.filter((i) => i.to === "/property/post" || (i.to.startsWith("/guides/") ? has("/guides") : has(i.to)));
  return (
    <div className="wrap links-page">
      <header className="links-head">
        <span className="links-logo"><Logo size={72} /></span>
        <h1>{name}</h1>
        <p className="muted">{tr([`Everything useful in ${town.name_en}, every day`, `${name}కు రోజూ ఉపయోగపడే సమాచారం`, `${name} ಊರಿನ ದಿನದ ಉಪಯುಕ್ತ ಮಾಹಿತಿ`])}</p>
      </header>
      <ul className="links-list">
        {items.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className={`links-btn${i.strong ? " is-strong" : ""}`}>
              <span aria-hidden="true" className="links-ico">{i.icon}</span>
              <span><strong>{tr(i.label)}</strong>{i.sub && <span className="small">{tr(i.sub)}</span>}</span>
              <span aria-hidden="true" className="links-go">›</span>
            </Link>
          </li>))}
        {wa?.channel_url && (
          <li><a className="links-btn is-wa" href={wa.channel_url} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("channel")}>
            <span aria-hidden="true" className="links-ico">📢</span><span><strong>{t("nav.waChannel")}</strong></span><span aria-hidden="true" className="links-go">›</span></a></li>)}
        {wa?.instagram && (
          <li><a className="links-btn is-insta" href={`https://www.instagram.com/${wa.instagram}/`} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("instagram")}>
            <span aria-hidden="true" className="links-ico">📸</span><span><strong>{t("nav.instaFollow")}</strong><span className="small">@{wa.instagram}</span></span><span aria-hidden="true" className="links-go">›</span></a></li>)}
      </ul>
      <p className="small muted" style={{ textAlign: "center" }}><Link to="/">{tr(["Open the full site", "పూర్తి సైట్ తెరవండి", "ಪೂರ್ಣ ಸೈಟ್ ತೆರೆಯಿರಿ"])} →</Link></p>
    </div>
  );
}
