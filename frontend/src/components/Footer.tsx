import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang, type Key } from "../i18n";
import { Logo } from "./Logo";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { trackShare } from "./shareCount";

type L = [string, Key];
const GROUPS: { id: string; en: string; te: string; kn: string; icon: string; links: L[] }[] = [
  { id: "everyday", en: "Everyday", te: "రోజువారీ", kn: "ದಿನನಿತ್ಯ", icon: "☀️", links: [["/market-prices", "footer.prices"], ["/farmers", "nav.farmers"], ["/buses", "footer.buses"], ["/trains", "nav.trains"], ["/journey", "footer.journey"], ["/metro", "nav.metro"], ["/play", "nav.play"], ["/quiz", "nav.quiz"], ["/me", "nav.me"], ["/photo-contest", "nav.contest"], ["/today", "nav.today"], ["/timings", "nav.timings"], ["/holidays", "nav.holidays"], ["/this-week", "nav.thisWeek"],
    ["/weather", "wx.short"], ["/notices", "cat.notices"], ["/doctors", "doc.short"], ["/emergency", "nav.emergency"], ["/alerts", "alerts.short"]] },
  { id: "community", en: "Community", te: "సమాజం", kn: "ಸಮುದಾಯ", icon: "🤝", links: [["/ask", "nav.ask"], ["/missing", "nav.missing"], ["/polls", "nav.polls"], ["/local-news", "nav.localNews"], ["/offers", "nav.offers"], ["/weddings", "nav.weddings"], ["/farm-hire", "nav.farmHire"], ["/wishes", "nav.wishes"], ["/sports", "nav.sports"],
    ["/board", "nav.board"], ["/rentals", "nav.rentals"], ["/blood", "nav.blood"], ["/events", "cat.events"], ["/jobs", "cat.jobs"], ["/share-photos", "footer.oldPhotos"]] },
  { id: "explore", en: "Explore", te: "చూడండి", kn: "ನೋಡಿ", icon: "🧭", links: [["/temples", "tmp.title"], ["/tirumala", "nav.tirumala"], ["/visit", "visit.homeTitle"], ["/stories", "stories.title"],
    ["/towns", "nav.towns"], ["/map", "cat.map"], ["/education", "footer.education"], ["/cinemas", "footer.movies"], ["/services", "cat.services"]] },
  { id: "help", en: "Help & info", te: "సమాచారం", kn: "ಮಾಹಿತಿ", icon: "ℹ️", links: [["/directory", "nav.directory"], ["/guides", "nav.guides"], ["/schemes", "nav.schemes"], ["/banks", "nav.banks"], ["/deadlines", "nav.deadlines"], ["/exams", "nav.exams"], ["/news", "nav.news"], ["/learn", "nav.learn"],
    ["/list-your-shop", "footer.listShop"], ["/add-place", "footer.addPlace"], ["/volunteer", "footer.volunteer"], ["/posters", "footer.posters"], ["/contact?type=correction", "footer.report"], ["/advertise", "ad.advertise"], ["/get-a-website", "nav.studio"]] },
];

/** Pages a town may not have (the metro, games switched off). */
const OPTIONAL = ["/metro", "/play", "/quiz", "/photo-contest", "/get-a-website"];

const ICONS: Record<string, string> = {
  "/market-prices": "📈", "/farmers": "🌾", "/buses": "🚌", "/trains": "🚆", "/journey": "🧭", "/metro": "🚇", "/play": "🔤", "/quiz": "❓",
  "/today": "🌅", "/timings": "🕰️", "/holidays": "🎉", "/this-week": "📅", "/weather": "🌦️", "/notices": "📌", "/doctors": "🩺",
  "/emergency": "🆘", "/alerts": "🔔", "/ask": "💬", "/missing": "🔎", "/local-news": "📰", "/offers": "🏷️", "/wishes": "🎂", "/jobs": "💼",
  "/board": "🛒", "/rentals": "🏠", "/blood": "🩸", "/events": "🎪", "/temples": "🛕", "/visit": "🗺️", "/tirumala": "🙏", "/directory": "☎️",
  "/schemes": "📋", "/banks": "🏦", "/deadlines": "⏳", "/exams": "📝", "/add-place": "➕", "/map": "📍", "/weddings": "💍", "/polls": "🗳️",
};
/** Shown until a town has enough visits to know what its people open most. Emergency is always there. */
const DEFAULT_TILES = ["/market-prices", "/buses", "/journey", "/weather", "/doctors", "/ask", "/add-place"];
const TILES = 8;
const ENOUGH_VIEWS = 100;

const LABEL: Record<string, Key> = Object.fromEntries(GROUPS.flatMap((g) => g.links));

/** True on wide screens, where the groups are columns that are always open. */
function useWide() {
  const q = "(min-width: 1024px)";
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** A folded group: its links stay in the page but can't be reached with Tab until it is opened. */
function Folded({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.toggleAttribute("inert", !open); }, [open]);
  return <div ref={ref} id={id} className="mana-group-body">{children}</div>;
}

/** The eight quick tiles: this town's most opened pages (from the page-view counts), then the defaults. */
function useTiles(ok: (to: string) => boolean): string[] {
  const q = useQuery({ queryKey: ["popular-pages"], staleTime: 3600_000, retry: false,
    queryFn: () => request<{ pages: { path: string; views: number }[]; total: number }>("/site/popular-pages") });
  const usable = (p: string) => p in ICONS && p in LABEL && ok(p) && p !== "/emergency";
  const popular = (q.data && q.data.total >= ENOUGH_VIEWS ? q.data.pages.map((p) => p.path) : []).filter(usable);
  const out = [...new Set([...popular, ...DEFAULT_TILES.filter(usable)])].slice(0, TILES - 1);
  return [...out, "/emergency"];
}

export function Footer() {
  const { t, pick, lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const { has } = useSections();
  const ok = (to: string) => !OPTIONAL.includes(to) || has(to);
  const tiles = useTiles(ok);
  const wide = useWide();
  const [open, setOpen] = useState<string | null>(null);
  const local = lang === "en" ? town.name_te : town.name_en;
  return (
    <footer className="site-footer mana-footer">
      <div className="wrap mana-footer-inner">
        <div className="mana-footer-top">
          <Link to="/" className="mana-footer-brand" aria-label={town.name_en}>
            <span className="mana-footer-logo"><Logo size={30} /></span>
            <span>
              <strong>{lang === "en" ? town.name_en : town.name_te || town.name_en}</strong>
              {local && <span className="mana-footer-local">{local}</span>}
            </span>
          </Link>
          <button type="button" className="mana-footer-up" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            ↑ <span>{say("Top", "పైకి", "ಮೇಲಕ್ಕೆ")}</span></button>
        </div>
        <p className="mana-footer-tagline">{t("footer.tagline")}</p>

        <nav aria-label={say("Quick links", "త్వరిత లింకులు", "ತ್ವರಿತ ಲಿಂಕ್‌ಗಳು")}>
          <ul className="mana-tiles">
            {tiles.map((to) => (
              <li key={to}><Link to={to} className={`mana-tile${to === "/emergency" ? " is-sos" : ""}`}>
                <span className="mana-tile-icon" aria-hidden="true">{ICONS[to]}</span>
                <span className="mana-tile-label">{t(LABEL[to])}</span>
              </Link></li>))}
          </ul>
        </nav>

        {/* On wide screens, long groups get two columns (and twice the width), so no column runs on. */}
        <nav aria-label={say("All pages", "అన్ని పేజీలు", "ಎಲ್ಲಾ ಪುಟಗಳು")} className="mana-groups"
          style={{ "--footer-cols": GROUPS.map((g) => (g.links.filter(([to]) => ok(to)).length > 10 ? "2fr" : "1fr")).join(" ") } as CSSProperties}>
          {GROUPS.map((g) => {
            const links = g.links.filter(([to]) => ok(to));
            const isOpen = wide || open === g.id;
            const id = `footer-${g.id}`;
            return (
              <section key={g.id} className={`mana-group${isOpen ? " is-open" : ""}${links.length > 10 ? " is-long" : ""}`}>
                <h2 className="mana-group-head">
                  <button type="button" aria-expanded={isOpen} aria-controls={id} disabled={wide} onClick={() => setOpen(open === g.id ? null : g.id)}>
                    <span aria-hidden="true" className="mana-group-icon">{g.icon}</span>
                    <span className="mana-group-name">{say(g.en, g.te, g.kn)}</span>
                    <span className="mana-group-count">{links.length}</span>
                    <span aria-hidden="true" className="mana-chevron">⌄</span>
                  </button>
                </h2>
                {/* Always in the page (search engines and screen-reader "all links" lists find them); folded on phones. */}
                <Folded id={id} open={isOpen}>
                  <ul>{links.map(([to, key]) => <li key={to}><Link to={to}>{t(key)}</Link></li>)}</ul>
                </Folded>
              </section>);
          })}
        </nav>

        <WhatsAppLinks />
      </div>
      <div className="mana-footer-base">
        <div className="wrap">
          <span>© {new Date().getFullYear()} Mana Ooru · {pick("Made for {town}", "{townTe} కోసం")}</span>
          <span className="mana-footer-legal">
            <Link to="/contact">{t("nav.contact")}</Link>
            <Link to="/privacy">{t("consent.more")}</Link>
            <Link to="/terms">{t("footer.terms")}</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}

/** WhatsApp channel and bot links, when editors have set them up. */
function WhatsAppLinks() {
  const { t } = useLang();
  const q = useQuery({ queryKey: ["wa-links"], staleTime: 3600_000,
    queryFn: () => request<{ channel_url: string | null; bot_number: string | null; bot_on: boolean }>("/whatsapp/links") });
  const d = q.data;
  if (!d || (!d.channel_url && !(d.bot_on && d.bot_number))) return null;
  return (
    <div className="mana-footer-wa">
      {d.channel_url && <a className="btn btn-whatsapp btn-small" href={d.channel_url} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("channel")}>{t("nav.waChannel")}</a>}
      {d.bot_on && d.bot_number && <a className="btn btn-quiet btn-small !border-white/40 !text-white hover:!bg-white/10" href={`https://wa.me/${d.bot_number}?text=price`} target="_blank" rel="noopener noreferrer">💬 {t("nav.waBot")}</a>}
    </div>
  );
}

/** Home page nudge to follow the town's WhatsApp channel. Hidden until an admin sets the link, and
 *  for good on this phone once it was tapped or closed. */
export function ChannelNudge() {
  const { t, lang, pick } = useLang();
  const { town } = useOoru();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const key = `mana-ooru-channel:${town.slug}`;
  const [gone, setGone] = useState(() => { try { return !!localStorage.getItem(key); } catch { return false; } });
  const q = useQuery({ queryKey: ["wa-links"], staleTime: 3600_000,
    queryFn: () => request<{ channel_url: string | null; bot_number: string | null; bot_on: boolean }>("/whatsapp/links") });
  const url = q.data?.channel_url;
  if (!url || gone) return null;
  const hide = () => { try { localStorage.setItem(key, "1"); } catch { /* private mode */ } setGone(true); };
  const name = lang === "en" ? town.name_en : town.name_te || town.name_en;
  return (
    <div className="channel-nudge" role="complementary">
      <button type="button" className="channel-x" aria-label={say("Close", "మూసివేయండి", "ಮುಚ್ಚಿ")} onClick={hide}>×</button>
      <p className="m-0 font-semibold">📢 {say(`${name} on WhatsApp`, `వాట్సాప్‌లో ${name}`, `ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ${name}`)}</p>
      <p className="small m-0">{say("Prices, notices and alerts every day, in your WhatsApp Updates. Nobody sees your number.",
        "ధరలు, నోటీసులు, అలర్ట్‌లు రోజూ మీ వాట్సాప్ అప్‌డేట్స్‌లో. మీ నంబర్ ఎవరికీ కనిపించదు.",
        "ಬೆಲೆ, ಸೂಚನೆ, ಎಚ್ಚರಿಕೆಗಳು ಪ್ರತಿದಿನ ನಿಮ್ಮ ವಾಟ್ಸಾಪ್ ಅಪ್‌ಡೇಟ್ಸ್‌ನಲ್ಲಿ. ನಿಮ್ಮ ಸಂಖ್ಯೆ ಯಾರಿಗೂ ಕಾಣುವುದಿಲ್ಲ.")}</p>
      <a className="btn btn-whatsapp btn-small" href={url} target="_blank" rel="noopener noreferrer" onClick={() => { trackShare("channel"); hide(); }}>{t("nav.waChannel")}</a>
    </div>);
}
