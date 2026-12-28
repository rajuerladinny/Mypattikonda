import { LowDataSwitch } from "./lowData";
import { ActionIcon } from "./ActionIcon";
import { SocialIcons } from "./SocialIcons";
import { useEffect, useId, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useLang, type Key } from "../i18n";
import { Logo } from "./Logo";
import { OfflineBanner } from "./OfflineBanner";
import { TownSuggest } from "./TownSuggest";
import { SearchBox } from "./SearchBox";
import { useWords } from "./stockText";
import { WeatherChip } from "./WeatherChip";
import { gamesPath, useSections } from "../sections";
import { useOoru } from "../ooru";
import { TownPicker } from "./TownPicker";

const LINKS: { to: string; key: Key; end?: boolean }[] = [
  { to: "/", key: "nav.home", end: true },
  { to: "/about", key: "nav.about" },
  { to: "/temples", key: "nav.temples" },
  { to: "/visit", key: "nav.visit" },
  { to: "/news", key: "nav.news" },
  { to: "/shops", key: "nav.shops" },
  { to: "/contact", key: "nav.contact" },
];

const iconBtn = "inline-flex h-11 min-w-11 max-[419px]:h-10 max-[419px]:min-w-10 max-[419px]:px-2 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-clay bg-white px-2.5 sm:px-3 font-semibold text-ink shadow-sm transition hover:border-leaf-200 hover:bg-leaf-50 cursor-pointer";
const navLink = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center whitespace-nowrap rounded-full px-3.5 xl:px-2 2xl:px-3 font-medium no-underline transition ${
    isActive ? "bg-leaf-50 text-leaf-700 font-semibold ring-1 ring-leaf-100" : "text-ink hover:bg-sand"}`;

export function Header() {
  const { t, lang, setLang, pick } = useLang();
  const { town } = useOoru();
  const { w } = useWords();
  const { has } = useSections();
  const games = gamesPath(has);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const navId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  // The home page's "Find my town" opens the town picker, which on phones is inside this menu.
  useEffect(() => {
    const go = () => setOpen(true);
    window.addEventListener("mana:find-town", go);
    return () => window.removeEventListener("mana:find-town", go);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const links = LINKS.filter((l) => has(l.to));
  // A city's name is long, and so are Kannada words: with every link the bar is wider than a laptop screen, also while
  // sections are loading. Computers then leave out these, which the footer and the phone menu still list. In a smaller
  // town one is enough: Telugu only just fails to fit, and so does English once every section and the games are there.
  const spare = links.length <= 5 ? [] : town.kind === "city" ? ["/temples", "/visit"] : lang !== "en" || links.length > 6 ? ["/visit"] : [];
  return (
    <header className="site-header sticky top-0 z-20 border-b border-clay bg-white/90 backdrop-blur-md">
      {/* tomato, turmeric and leaf: the colours of the market */}
      <div aria-hidden="true" className="h-1 bg-gradient-to-r from-tomato-600 via-turmeric-400 to-leaf-600" />
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <OfflineBanner />
      <TownSuggest />
      <div className="wrap flex min-h-16 items-center justify-between gap-3 max-[419px]:gap-2">
        <NavLink to="/" className="flex min-h-11 items-center gap-2.5 py-1 leading-tight text-ink no-underline" aria-label={`${town.name_en}, Mana Ooru home`}>
          <Logo size={40} />
          <span className="flex flex-col whitespace-nowrap">
            <b className="font-display text-[1.375rem] font-bold tracking-tight max-[419px]:text-lg max-[379px]:text-base">{lang === "en" ? town.name_en : town.name_te}</b>
            <span className="text-sm font-medium text-ink-2 max-[419px]:text-xs max-[379px]:text-[0.6875rem] max-[339px]:hidden">
              {/* "Our town": Mana Ooru in Telugu, Namma Ooru in Kannada */}
              <span lang={town.second_lang ?? "te"} className="font-te">{town.second_lang === "kn" ? "ನಮ್ಮ ಊರು" : town.second_lang === "hi" ? town.name_te : "మన ఊరు"}</span> · <span lang="en">Mana Ooru</span></span>
          </span>
        </NavLink>
        <div className="flex items-center gap-1 sm:gap-2">
          <nav id={navId} aria-label="Main"
            className={open
              ? "absolute inset-x-0 top-full border-b border-clay bg-white px-[var(--gutter)] pb-4 pt-2 shadow-lift xl:static xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none"
              : "hidden xl:block"}>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 xl:flex-row xl:items-center xl:gap-0">
              <li className="order-first xl:order-last xl:ml-1"><TownPicker /></li>
              {links.map((l) => (
                <li key={l.to} className={spare.includes(l.to) ? "xl:hidden" : undefined}><NavLink to={l.to} end={l.end} className={navLink} aria-label={l.key === "nav.about" ? t(l.key) : undefined}>
                  {/* the town's name is already beside the bar, and long ones do not fit twice */}
                  {l.key === "nav.about" ? <><span className="xl:hidden">{t(l.key)}</span><span className="max-xl:hidden">{w("About", "ఊరి గురించి", "ಊರಿನ ಬಗ್ಗೆ")}</span></> : t(l.key)}</NavLink></li>
              ))}
            </ul>
            <div className="xl:hidden"><LowDataSwitch /><SocialIcons variant="menu" /></div>
          </nav>
          {/* on narrow phones the menu button matters more; weather is on the home page */}
          <span className="contents max-[419px]:hidden"><WeatherChip /></span>
          {games && (
            <NavLink to={games} data-tour="games" aria-label={pick("Games", "ఆటలు")} title={pick("Games", "ఆటలు")}
              className={({ isActive }) => `${iconBtn} no-underline ${isActive ? "!border-leaf-700 !bg-leaf-50" : ""}`}>
              <span aria-hidden="true">🎮</span><span className="ml-1.5 hidden lg:inline xl:hidden">{pick("Games", "ఆటలు")}</span>
            </NavLink>
          )}
          <button type="button" className={iconBtn} aria-expanded={searchOpen} aria-label={t("search.button")} onClick={() => setSearchOpen((o) => !o)}>
            <span aria-hidden="true"><ActionIcon name="search" /></span>
          </button>
          {town.second_lang !== "hi" && <button type="button" data-tour="lang" className={`${iconBtn} font-te`} onClick={() => setLang(lang === "en" ? "te" : "en")}
            aria-label={t("lang.switchLabel")} lang={lang === "te" ? "en" : "te"}>
            <span className="hidden sm:inline">{t("lang.switch")}</span>
            <span className="sm:hidden" aria-hidden="true">{lang !== "en" ? "EN" : town.second_lang === "kn" ? "ಕ" : "తె"}</span>
          </button>}
          <button ref={btnRef} type="button" data-tour="menu" aria-expanded={open} aria-controls={navId} onClick={() => setOpen((o) => !o)}
            className={`${iconBtn} xl:hidden ${open ? "!border-leaf-700 !bg-leaf-700 !text-white" : ""}`}>
            <span aria-hidden="true" className="sm:mr-1.5"><ActionIcon name={open ? "close" : "menu"} /></span><span className="max-sm:sr-only">{t("nav.menu")}</span>
          </button>
        </div>
      </div>
      {searchOpen && (
        <div className="header-search border-t border-clay bg-cream py-3">
          <div className="wrap"><SearchBox variant="compact" autoFocus /></div>
        </div>
      )}
    </header>
  );
}
