import { lazy, Suspense, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useLang } from "../../i18n";
import { districtLine, useOoru } from "../../ooru";
import { useResident } from "../../resident";
import { useSections } from "../../sections";
import { SIZES } from "../HeroSlides";
import { usePhotos } from "../lowData";
import { MyOoru } from "../MyOoru";
import { NearDoor } from "../NearDoor";
import { Picture } from "../Picture";
import { PriceCardButton } from "../PriceCardImage";
import { SearchBox } from "../SearchBox";
import { useGlance } from "../TownGlance";
import { PriceTicker } from "../TownTicker";
import { TownPicker } from "../TownPicker";
import { WeatherWarnings } from "../Weather";
import { TownTitle, useHeroSlides } from "./parts";
import { everySection, NEED } from "./sections";
import { TodayRow } from "./TodayRow";
import "./town-home.css";

/* The home page of every town that isn't a big city: Pattikonda, Adoni, Guntakal, Gooty, Kurnool, Anantapur and any town
   added later. Nothing in it is written for one town: the photo, words, places and buttons come from the town's own data,
   and a part with nothing to show leaves itself out. What is below the buttons comes in its own file (TownMore.tsx). */

const TownMore = lazy(() => import("./TownMore"));

export function TownHome() {
  const { hash } = useLocation();
  // Someone who set up their own shortcuts, or asked for "My Ooru", finds them at the top; decided once, so nothing jumps.
  const prefs = useResident();
  const [mineFirst] = useState(() => prefs.shortcuts.length > 0 || hash === "#my-ooru");
  const [open, setOpen] = useState(false); // the list of all sections, low on the page
  const openAll = () => setOpen(true);
  return (
    <>
      <TownHero />
      <TodayRow />
      <div className="wrap"><PriceTicker /><PriceCardButton compact /></div>
      <WeatherWarnings compact className="wrap mt-4" />
      {mineFirst && <MyOoru />}
      <Needs onAll={openAll} />
      <Suspense fallback={<div className="wrap mt-6 min-h-[200vh]" aria-busy="true" />}><TownMore mine={!mineFirst} sections={{ open, onOpen: openAll }} /></Suspense>
    </>
  );
}

function TownHero() {
  const { t, lang, pick } = useLang();
  const { town } = useOoru();
  const photo = useHeroSlides()[0]?.photo;
  const shown = usePhotos(!!photo);
  const glance = useGlance();
  const words = glance?.tagline_en ? pick(glance.tagline_en, glance.tagline_te) : "";
  return (
    <section className={`town-hero${photo && shown ? " has-photo" : ""}`} aria-labelledby="hero-h">
      {photo && <div className="town-hero-photo hero-photos" aria-hidden="true"><Picture photo={photo} alt="" priority sizes={SIZES} /></div>}
      {photo && shown && <p className="town-hero-credit"><span>{t("place.photo")}: </span>{photo.credit}</p>}
      <div className="wrap">
        <div className="town-hero-words">
          <TownTitle picker={false} />
          <p className="town-hero-tag">{words ? `${words} · ` : ""}{districtLine(town, lang)}</p>
          <div data-tour="search"><SearchBox variant="hero" /></div>
          <div className="town-hero-acts relative">
            {town.city_list && <NearDoor />}
            <TownPicker onHome />
          </div>
        </div>
      </div>
    </section>
  );
}

function Needs({ onAll }: { onAll: () => void }) {
  const { t, lang, pick } = useLang();
  const { has } = useSections();
  const say = (x: { en: string; te: string; kn: string }) => (lang === "kn" ? x.kn : pick(x.en, x.te));
  return (
    <nav className="wrap town-part" data-tour="grid" aria-labelledby="need-h">
      <h2 id="need-h">{say({ en: "What do you need?", te: "మీకు ఏం కావాలి?", kn: "ನಿಮಗೆ ಏನು ಬೇಕು?" })}</h2>
      <ul className="need-grid">
        {NEED.filter((x) => has(x.to)).slice(0, 8).map((x) => (
          <li key={x.to}><Link to={x.to} className={x.urgent ? "urgent" : undefined}><span aria-hidden="true">{x.icon}</span>{say(x)}</Link></li>))}
      </ul>
      <a className="need-all" href="#explore-h" onClick={(e) => { e.preventDefault(); onAll(); document.getElementById("explore-h")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }}>
        {say({ en: "All sections", te: "అన్ని విభాగాలు", kn: "ಎಲ್ಲ ವಿಭಾಗಗಳು" })} ({everySection(has, t, pick).length}) ↓</a>
    </nav>
  );
}
