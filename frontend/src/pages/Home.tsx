import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { AdSlot } from "../components/AdSlot";
import { LiveFeed } from "../components/LiveFeed";
import { PriceTicker } from "../components/PriceTicker";
import { SearchBox } from "../components/SearchBox";
import { HeroSlides } from "../components/HeroSlides";
import { useLang, type Key } from "../i18n";
import { useTitle } from "../util";
import { useSections } from "../sections";

const QUICK: { to: string; key: Key; icon: string }[] = [
  { to: "/market-prices", key: "cat.prices", icon: "🍅" },
  { to: "/shops", key: "cat.shops", icon: "🛍️" },
  { to: "/temples", key: "nav.temples", icon: "🛕" },
  { to: "/wishes", key: "nav.wishes", icon: "🎂" },
  { to: "/local-news", key: "nav.localNews", icon: "📰" },
  { to: "/sports", key: "nav.sports", icon: "🏆" },
  { to: "/board", key: "nav.board", icon: "📌" },
  { to: "/exams", key: "nav.exams", icon: "📝" },
  { to: "/visit", key: "visit.homeTitle", icon: "🧭" },
  { to: "/services", key: "cat.services", icon: "🏢" },
  { to: "/stories", key: "stories.title", icon: "📜" },
  { to: "/schemes", key: "nav.schemes", icon: "📋" },
  { to: "/blood", key: "nav.blood", icon: "🩸" },
  { to: "/doctors", key: "doc.short", icon: "🩺" },
  { to: "/weather", key: "wx.short", icon: "🌦️" },
  { to: "/buses", key: "cat.buses", icon: "🚌" },
  { to: "/cinemas", key: "cat.movies", icon: "🎬" },
  { to: "/news/cricket", key: "news.cricket", icon: "🏏" },
  { to: "/news/cinema", key: "news.cinema", icon: "🎞️" },
  { to: "/events", key: "cat.events", icon: "🎉" },
  { to: "/jobs", key: "cat.jobs", icon: "💼" },
  { to: "/map", key: "cat.map", icon: "🗺️" },
  { to: "/education", key: "cat.education", icon: "🎓" },
  { to: "/learn", key: "nav.learn", icon: "💡" },
  { to: "/towns", key: "nav.towns", icon: "🏘️" },
];

/** Home: search first, then what's happening now, then the way to everything else. Detail lives on
 *  the section pages; weather sits in the header on every page. */
export function Home() {
  const { t, pick } = useLang();
  useTitle("");
  const slides = useQuery({ queryKey: ["slides"], queryFn: api.slides });
  const history = useQuery({ queryKey: ["history"], queryFn: api.history });
  const destinations = slides.data ?? [];
  const usedPhotos = new Set(destinations.map((slide) => slide.photo.id));
  const heritage = (history.data?.stories ?? []).flatMap((story) => {
    if (!story.photo || usedPhotos.has(story.photo.id)) return [];
    usedPhotos.add(story.photo.id);
    return [{ title_en: story.title_en, title_te: story.title_te, photo: story.photo,
      caption: null, place_path: `/stories#story-${story.id}` }];
  });
  const gallery = [...heritage, ...destinations];
  const [more, setMore] = useState(false);
  const { has } = useSections();
  const available = QUICK.filter((q) => has(q.to));
  const tiles = more ? available : available.slice(0, 8);

  return (
    <>
      <HomeHero />
      <div className="wrap"><PriceTicker /></div>

      <div className="wrap home-main">
        <LiveFeed />
        <aside className="home-side" aria-label={pick("Quick help", "త్వరిత సహాయం")}>
          <div className="panel side-card">
            <h2>{pick("Quick help", "త్వరిత సహాయం")}</h2>
            <ul className="side-links">
              {HELP.filter((h) => has(h.to)).map((h) => (
                <li key={h.to}><Link to={h.to} className={h.urgent ? "urgent" : undefined}><span aria-hidden="true">{h.icon}</span>{pick(h.en, h.te)}<span aria-hidden="true" className="chev">›</span></Link></li>
              ))}
            </ul>
          </div>
          <Link to="/today" className="panel side-card today-cta">
            <span className="today-cta-icon" aria-hidden="true">☀️</span>
            <span><strong>{pick("Good morning, Pattikonda", "శుభోదయం పత్తికొండ")}</strong>
              <span className="small">{pick("Today's prices, weather, notices and buses in one picture to forward", "నేటి ధరలు, వాతావరణం, ప్రకటనలు, బస్సులు ఒకే చిత్రంలో")}</span></span>
            <span aria-hidden="true" className="chev">›</span>
          </Link>
          <div className="panel side-card side-cta">
            <h2>🔔 {pick("Never miss an update", "ఏ అప్‌డేట్‌నూ మిస్ అవ్వకండి")}</h2>
            <p className="small">{pick("Power cuts, prices, exam results and festivals, straight to your phone. Free, no sign-up.",
              "కరెంట్ కోతలు, ధరలు, పరీక్ష ఫలితాలు, పండుగలు — నేరుగా మీ ఫోన్‌కు. ఉచితం, సైన్-అప్ అవసరం లేదు.")}</p>
            <Link className="btn" to="/alerts">{t("alerts.short")}</Link>
          </div>
          <div className="panel side-card">
            <h2>{t("town.title")}</h2>
            <p className="small" style={{ marginBottom: 12 }}>{t("town.intro")}</p>
            <div className="btn-row"><Link className="btn btn-quiet btn-small" to="/about">{t("town.history")}</Link><Link className="btn btn-quiet btn-small" to="/stories">{t("stories.title")}</Link></div>
          </div>
        </aside>
      </div>

      {gallery.length > 0 && (
        <section className="section wrap" aria-labelledby="places-gallery">
          <h2 id="places-gallery">{pick("Around Pattikonda", "పత్తికొండ పరిసరాలు")}</h2>
          <div className="town-gallery"><HeroSlides slides={gallery} /></div>
        </section>
      )}

      <section className="section wrap" aria-labelledby="explore-h">
        <h2 id="explore-h">{t("home.explore")}</h2>
        <ul className="tiles tiles-compact">
          {tiles.map((q) => (
            <li key={q.to}><Link className="tile" to={q.to}><span className="tile-icon" aria-hidden="true">{q.icon}</span><span>{t(q.key)}</span></Link></li>
          ))}
        </ul>
        {!more && available.length > 8 && <button type="button" className="btn btn-quiet" style={{ marginTop: 12 }} onClick={() => setMore(true)}>{pick(`All sections (${available.length})`, `అన్ని విభాగాలు (${available.length})`)}</button>}
      </section>

      <div className="wrap"><AdSlot placement="home" /></div>
    </>
  );
}

const HELP = [
  { to: "/emergency", icon: "🆘", en: "Emergency numbers", te: "అత్యవసర నంబర్లు", urgent: true },
  { to: "/doctors", icon: "🩺", en: "Doctors open now", te: "ఇప్పుడు అందుబాటులో వైద్యులు" },
  { to: "/blood", icon: "🩸", en: "Need blood", te: "రక్తం కావాలి" },
  { to: "/buses", icon: "🚌", en: "Buses", te: "బస్సులు" },
  { to: "/schemes", icon: "📋", en: "Government schemes", te: "ప్రభుత్వ పథకాలు" },
];

const HERO_LINKS: { to: string; key: Key; icon: string; urgent?: boolean }[] = [
  { to: "/emergency", key: "nav.emergency", icon: "🆘", urgent: true },
  { to: "/market-prices", key: "cat.prices", icon: "🍅" },
  { to: "/buses", key: "cat.buses", icon: "🚌" },
  { to: "/doctors", key: "doc.short", icon: "🩺" },
];

/** First thing on the page: the town's name, what it is, and search. */
function HomeHero() {
  const { t, lang } = useLang();
  const { has } = useSections();
  return (
    <section className="home-hero market-banner" aria-labelledby="hero-h">
      <div className="wrap home-hero-inner">
        <p className="hero-eyebrow">{t("town.where")}</p>
        <h1 id="hero-h">
          {lang === "te" ? "పత్తికొండ" : "Pattikonda"}{" "}
          <span className="hero-alt" lang={lang === "te" ? "en" : "te"}>{lang === "te" ? "Pattikonda" : "పత్తికొండ"}</span>
        </h1>
        <p className="hero-tagline">{t("site.tagline")}</p>
        <p className="hero-lead">{t("town.lead")}</p>
        <SearchBox variant="hero" />
        <ul className="hero-links" aria-label={t("home.browse")}>
          {HERO_LINKS.filter((l) => has(l.to)).map((l) => (
            <li key={l.to}><Link className={`hero-link${l.urgent ? " urgent" : ""}`} to={l.to}><span aria-hidden="true">{l.icon}</span> {t(l.key)}</Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
