import { LowDataSwitch } from "./lowData";
import { SocialIcons } from "./SocialIcons";
import { IndependentNote, SITE_DOMAIN } from "./IndependentNote";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, request } from "../api";
import { formatTime, useLang, type Key } from "../i18n";
import { inr, shortDate, todayIST } from "../util";
import { useWeather, weatherLook } from "./Weather";
import { usePopular } from "./popular";
import { Logo } from "./Logo";
import { useOoru } from "../ooru";
import { CAN_POST, useSections } from "../sections";
import { trackShare } from "./shareCount";

type L = [string, Key];
const GROUPS: { id: string; en: string; te: string; kn: string; icon: string; links: L[] }[] = [
  { id: "everyday", en: "Everyday", te: "రోజువారీ", kn: "ದಿನನಿತ್ಯ", icon: "☀️", links: [["/market-prices", "footer.prices"], ["/gold", "nav.gold"], ["/farmers", "nav.farmers"], ["/agri", "nav.agri"], ["/buses", "footer.buses"], ["/trains", "nav.trains"], ["/journey", "footer.journey"], ["/metro", "nav.metro"], ["/play", "nav.play"], ["/quiz", "nav.quiz"], ["/me", "nav.me"], ["/photo-contest", "nav.contest"], ["/instagram", "nav.instagram"], ["/today", "nav.today"], ["/timings", "nav.timings"], ["/holidays", "nav.holidays"], ["/this-week", "nav.thisWeek"],
    ["/weather", "wx.short"], ["/updates", "nav.updates"], ["/notices", "cat.notices"], ["/issues", "nav.issues"], ["/doctors", "doc.short"], ["/emergency", "nav.emergency"], ["/alerts", "alerts.short"]] },
  { id: "community", en: "Community", te: "సమాజం", kn: "ಸಮುದಾಯ", icon: "🤝", links: [["/ask", "nav.ask"], ["/missing", "nav.missing"], ["/polls", "nav.polls"], ["/local-news", "nav.localNews"], ["/feedback", "nav.feedback"], ["/offers", "nav.offers"], ["/weddings", "nav.weddings"], ["/farm-hire", "nav.farmHire"], ["/wishes", "nav.wishes"], ["/sports", "nav.sports"],
    ["/property", "nav.property"], ["/board", "nav.board"], ["/rentals", "nav.rentals"], ["/blood", "nav.blood"], ["/events", "cat.events"], ["/jobs", "cat.jobs"], ["/share-photos", "footer.oldPhotos"]] },
  { id: "explore", en: "Explore", te: "చూడండి", kn: "ನೋಡಿ", icon: "🧭", links: [["/temples", "tmp.title"], ["/tirumala", "nav.tirumala"], ["/visit", "visit.homeTitle"], ["/trips", "nav.trips"], ["/stories", "stories.title"],
    ["/towns", "nav.towns"], ["/map", "cat.map"], ["/near", "nav.allAreas"], ["/education", "footer.education"], ["/cinemas", "footer.movies"], ["/services", "cat.services"]] },
  { id: "help", en: "Help & info", te: "సమాచారం", kn: "ಮಾಹಿತಿ", icon: "ℹ️", links: [["/directory", "nav.directory"], ["/guides", "nav.guides"], ["/schemes", "nav.schemes"], ["/banks", "nav.banks"], ["/deadlines", "nav.deadlines"], ["/exams", "nav.exams"], ["/news", "nav.news"], ["/learn", "nav.learn"],
    ["/list-your-shop", "footer.listShop"], ["/add-place", "footer.addPlace"], ["/volunteer", "footer.volunteer"], ["/invite", "footer.invite"], ["/posters", "footer.posters"], ["/contact?type=correction", "footer.report"], ["/advertise", "ad.advertise"], ["/get-a-website", "nav.studio"]] },
];

const ICONS: Record<string, string> = {
  "/market-prices": "📈", "/gold": "🪙", "/farmers": "🌾", "/agri": "🌱", "/buses": "🚌", "/trains": "🚆", "/journey": "🧭", "/trips": "🧳", "/metro": "🚇", "/play": "🔤", "/quiz": "❓", "/instagram": "📸",
  "/today": "🌅", "/timings": "🕰️", "/holidays": "🎉", "/this-week": "📅", "/weather": "🌦️", "/notices": "📌", "/updates": "📣", "/issues": "🛠️", "/doctors": "🩺",
  "/emergency": "🆘", "/alerts": "🔔", "/ask": "💬", "/missing": "🔎", "/local-news": "📰", "/feedback": "💬", "/offers": "🏷️", "/wishes": "🎂", "/jobs": "💼",
  "/board": "🛒", "/property": "🏡", "/rentals": "🔑", "/blood": "🩸", "/events": "🎪", "/temples": "🛕", "/visit": "🗺️", "/tirumala": "🙏", "/directory": "☎️",
  "/schemes": "📋", "/banks": "🏦", "/deadlines": "⏳", "/exams": "📝", "/add-place": "➕", "/map": "📍", "/weddings": "💍", "/polls": "🗳️",
};
/** Shown until a town has enough visits to know what its people open most. Emergency is always there. */
const DEFAULT_TILES = ["/market-prices", "/buses", "/journey", "/weather", "/doctors", "/ask", "/add-place",
  "/temples", "/visit", "/banks", "/schemes", "/directory", "/timings", "/tirumala", "/map"]; // the later ones where the first are still empty
const TILES = 8;
const ENOUGH_VIEWS = 100;

const LABEL: Record<string, Key> = Object.fromEntries(GROUPS.flatMap((g) => g.links));

/** True on wide screens, where the groups are tabs and one is always open. */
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
  const q = usePopular();
  const usable = (p: string) => p in ICONS && p in LABEL && ok(p) && p !== "/emergency";
  const popular = (q.data && q.data.total >= ENOUGH_VIEWS ? q.data.pages.map((p) => p.path) : []).filter(usable);
  const out = [...new Set([...popular, ...DEFAULT_TILES.filter(usable)])].slice(0, TILES - 1);
  return [...out, "/emergency"];
}

/** "Today" in the footer: weather, tomato price and Rahu kalam, from data the site already has.
 *  A reading that is missing or out of date is left out, never guessed. A city leaves out the tomato
 *  price: it matters in a market town, not in a city. */
function TodayStrip() {
  const { lang, locale, pick } = useLang();
  const { town, ready } = useOoru();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const wx = useWeather().data;
  const pr = useQuery({ queryKey: ["market-prices", 7], enabled: ready && town.kind !== "city", queryFn: () => api.marketPrices(7), staleTime: 30 * 60_000 }).data;
  const tm = useQuery({ queryKey: ["timings", 1], staleTime: 3_600_000,
    queryFn: () => request<{ days: { rahu: { start: string; end: string }; sunrise: string; sunset: string }[] }>("/timings", { params: { days: 1 } }) }).data;
  const items: { to: string; icon: string; label: string; value: string }[] = [];
  if (wx && !wx.stale && wx.current.temp_c != null)
    items.push({ to: "/weather", icon: weatherLook(wx.current.symbol).icon, label: say("Weather", "వాతావరణం", "ಹವಾಮಾನ"), value: `${Math.round(wx.current.temp_c)}°C` });
  const p = town.kind === "city" ? undefined : pr?.latest;
  if (p) {
    const v = p.modal_rupees ?? (p.min_rupees + p.max_rupees) / 2;
    const old = p.price_date !== todayIST();
    items.push({ to: "/market-prices", icon: "🍅", label: say("Tomato", "టమాటా", "ಟೊಮೆಟೊ") + (old ? ` · ${shortDate(p.price_date, locale)}` : ""),
      value: `${inr(v)}/${pr!.unit === "kg" ? say("kg", "కిలో", "ಕೆಜಿ") : say("qtl", "క్వింటా", "ಕ್ವಿಂ")}` });
  }
  const d = tm?.days[0];
  if (d) items.push({ to: "/timings", icon: "🕉️", label: say("Rahu kalam", "రాహుకాలం", "ರಾಹುಕಾಲ"), value: `${formatTime(d.rahu.start, lang)}–${formatTime(d.rahu.end, lang)}` });
  if (!items.length) return null;
  return (
    <div className="mana-today">
      <p className="mana-today-title">{say("Today", "ఈరోజు", "ಇಂದು")}</p>
      <ul>
        {items.map((x) => (
          <li key={x.to}><Link to={x.to}>
            <span aria-hidden="true" className="mana-today-icon">{x.icon}</span>
            <span><span className="mana-today-label">{x.label}</span><strong>{x.value}</strong></span>
          </Link></li>))}
      </ul>
    </div>);
}

export function Footer() {
  const { t, pick, lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const { has } = useSections();
  const tiles = useTiles(has);
  const first = CAN_POST.filter((to) => !has(to)); // still empty, and open for anyone's first post
  const groups = [...GROUPS.map((g) => ({ ...g, links: g.links.filter(([to]) => has(to)) })),
    { id: "first", en: "Be the first to post", te: "మొదట మీరే రాయండి", kn: "ಮೊದಲು ನೀವೇ ಬರೆಯಿರಿ", icon: "✍️", links: first.map((to): L => [to, LABEL[to]]) }]
    .filter((g) => g.links.length > 0);
  const wide = useWide();
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState(GROUPS[0].id);
  const local = lang === "en" ? town.name_te : town.name_en;
  return (
    <footer className="site-footer mana-footer">
      <div className="wrap mana-footer-inner" data-nosnippet="">
        <div className="mana-footer-hero">
          <div className="mana-footer-card">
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
            <TodayStrip />
            <WhatsAppLinks />
          </div>

          <nav aria-label={say("Quick links", "త్వరిత లింకులు", "ತ್ವರಿತ ಲಿಂಕ್‌ಗಳು")} className="mana-tiles-nav">
            <ul className="mana-tiles">
              {tiles.map((to) => (
                <li key={to}><Link to={to} className={`mana-tile${to === "/emergency" ? " is-sos" : ""}`}>
                  <span className="mana-tile-icon" aria-hidden="true">{ICONS[to]}</span>
                  <span className="mana-tile-label">{t(LABEL[to])}</span>
                </Link></li>))}
            </ul>
          </nav>
        </div>

        {/* Phones: folding groups. Wide screens: a row of tabs with one group's links below. */}
        <nav aria-label={say("All pages", "అన్ని పేజీలు", "ಎಲ್ಲಾ ಪುಟಗಳು")} className="mana-groups">
          {groups.map((g) => {
            const { links } = g;
            const isOpen = wide ? tab === g.id : open === g.id;
            const id = `footer-${g.id}`;
            return (
              <section key={g.id} className={`mana-group${isOpen ? " is-open" : ""}`}>
                <h2 className="mana-group-head">
                  <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => (wide ? setTab(g.id) : setOpen(open === g.id ? null : g.id))}>
                    <span aria-hidden="true" className="mana-group-icon">{g.icon}</span>
                    <span className="mana-group-name">{say(g.en, g.te, g.kn)}</span>
                    <span className="mana-group-count">{links.length}</span>
                    <span aria-hidden="true" className="mana-chevron">⌄</span>
                  </button>
                </h2>
                {/* Always in the page (search engines and screen-reader "all links" lists find them), even when folded. */}
                <Folded id={id} open={isOpen}>
                  <ul>{links.map(([to, key]) => <li key={to}><Link to={to}>{t(key)}</Link></li>)}</ul>
                </Folded>
              </section>);
          })}
        </nav>
      </div>
      <div className="wrap"><LowDataSwitch /></div>
      <div className="mana-footer-base">
        <div className="wrap">
          <span>© {new Date().getFullYear()} Mana Ooru · <span translate="no">{SITE_DOMAIN}</span> · {pick("Made for {town}", "{townTe} కోసం")}</span>
          <span className="mana-footer-legal">
            <Link to="/contact">{t("nav.contact")}</Link>
            <Link to="/?tour=1">{pick("Take a tour", "పరిచయం చూడండి")}</Link>
            <Link to="/privacy">{t("consent.more")}</Link>
            <Link to="/delete-my-data">{lang === "kn" ? "ನನ್ನ ಮಾಹಿತಿ ಅಳಿಸಿ" : pick("Delete my data", "నా వివరాలు తొలగించండి")}</Link>
            <Link to="/terms">{t("footer.terms")}</Link>
          </span>
          <IndependentNote className="mana-footer-note" />
        </div>
      </div>
    </footer>
  );
}

/** WhatsApp channel and bot links, when editors have set them up. */
function WhatsAppLinks() {
  const { t } = useLang();
  const q = useQuery({ queryKey: ["wa-links"], staleTime: 3600_000,
    queryFn: () => request<{ channel_url: string | null; bot_number: string | null; bot_on: boolean; instagram?: string | null; facebook?: string | null }>("/whatsapp/links") });
  const d = q.data;
  if (!d || (!d.channel_url && !d.instagram && !d.facebook && !(d.bot_on && d.bot_number))) return null;
  return (
    <div className="mana-footer-wa">
      <SocialIcons variant="footer" />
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
    queryFn: () => request<{ channel_url: string | null; bot_number: string | null; bot_on: boolean; instagram?: string | null }>("/whatsapp/links") });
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
