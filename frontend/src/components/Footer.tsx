import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang, type Key } from "../i18n";
import { Logo } from "./Logo";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { trackShare } from "./shareCount";

type L = [string, Key];
const GROUPS: { en: string; te: string; links: L[] }[] = [
  { en: "Everyday", te: "రోజువారీ", links: [["/market-prices", "footer.prices"], ["/farmers", "nav.farmers"], ["/buses", "footer.buses"], ["/trains", "nav.trains"], ["/journey", "footer.journey"], ["/metro", "nav.metro"], ["/play", "nav.play"], ["/quiz", "nav.quiz"], ["/me", "nav.me"], ["/photo-contest", "nav.contest"], ["/today", "nav.today"], ["/timings", "nav.timings"], ["/holidays", "nav.holidays"], ["/this-week", "nav.thisWeek"],
    ["/weather", "wx.short"], ["/notices", "cat.notices"], ["/doctors", "doc.short"], ["/emergency", "nav.emergency"], ["/alerts", "alerts.short"]] },
  { en: "Community", te: "సమాజం", links: [["/ask", "nav.ask"], ["/missing", "nav.missing"], ["/polls", "nav.polls"], ["/local-news", "nav.localNews"], ["/offers", "nav.offers"], ["/weddings", "nav.weddings"], ["/farm-hire", "nav.farmHire"], ["/wishes", "nav.wishes"], ["/sports", "nav.sports"],
    ["/board", "nav.board"], ["/rentals", "nav.rentals"], ["/blood", "nav.blood"], ["/events", "cat.events"], ["/jobs", "cat.jobs"], ["/share-photos", "footer.oldPhotos"]] },
  { en: "Explore", te: "చూడండి", links: [["/temples", "tmp.title"], ["/tirumala", "nav.tirumala"], ["/visit", "visit.homeTitle"], ["/stories", "stories.title"],
    ["/towns", "nav.towns"], ["/map", "cat.map"], ["/education", "footer.education"], ["/cinemas", "footer.movies"], ["/services", "cat.services"]] },
  { en: "Help & info", te: "సమాచారం", links: [["/directory", "nav.directory"], ["/guides", "nav.guides"], ["/schemes", "nav.schemes"], ["/banks", "nav.banks"], ["/deadlines", "nav.deadlines"], ["/exams", "nav.exams"], ["/news", "nav.news"], ["/learn", "nav.learn"],
    ["/list-your-shop", "footer.listShop"], ["/add-place", "footer.addPlace"], ["/volunteer", "footer.volunteer"], ["/posters", "footer.posters"], ["/contact?type=correction", "footer.report"], ["/advertise", "ad.advertise"], ["/get-a-website", "nav.studio"]] },
];

export function Footer() {
  const { t, pick } = useLang();
  const { town } = useOoru();
  const { has } = useSections(); // the footer lists every page, except ones a town does not have (the metro)
  return (
    <footer className="site-footer !mt-16 !border-0 !bg-leaf-900 !p-0 text-white/85">
      <div aria-hidden="true" className="h-1 bg-gradient-to-r from-tomato-600 via-turmeric-400 to-leaf-500" />
      <div className="wrap !grid gap-10 py-12 lg:grid-cols-[minmax(240px,1fr)_3fr]">
        <div>
          <p className="mb-2 flex items-center gap-2.5 font-display text-xl text-white">
            <span className="grid size-11 place-items-center rounded-2xl bg-white"><Logo size={32} /></span>
            <strong>{town.name_en}</strong> <span lang="te" className="font-te text-base font-medium text-turmeric-200">{town.name_te}</span>
          </p>
          <p className="m-0 max-w-xs text-sm text-white/75">{t("footer.tagline")}</p>
          <WhatsAppLinks />
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {GROUPS.map((g) => (
            <div key={g.en}>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-turmeric-200">{pick(g.en, g.te)}</h2>
              <ul className="!m-0 !grid !gap-0 !p-0 list-none">
                {g.links.filter(([to]) => !["/metro", "/play", "/quiz", "/photo-contest", "/get-a-website"].includes(to) || has(to)).map(([to, key]) => (
                  <li key={to}><Link to={to} className="!inline-flex !min-h-10 items-center !text-white/85 no-underline transition hover:!text-white hover:underline">{t(key)}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-sm text-white/60">
          <span>{pick("Made for {town}, in English and Telugu", "{townTe} కోసం, తెలుగు ఇంగ్లీషుల్లో")}</span>
          <span className="flex flex-wrap gap-x-5">
            <Link to="/contact" className="!text-white/70 hover:!text-white">{t("nav.contact")}</Link>
            <Link to="/privacy" className="!text-white/70 hover:!text-white">{t("consent.more")}</Link>
            <Link to="/terms" className="!text-white/70 hover:!text-white">{t("footer.terms")}</Link>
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
    <div className="btn-row" style={{ marginTop: 12 }}>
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
