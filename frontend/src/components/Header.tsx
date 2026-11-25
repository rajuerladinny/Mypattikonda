import { useEffect, useId, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useLang, type Key } from "../i18n";
import { Logo } from "./Logo";
import { OfflineBanner } from "./OfflineBanner";
import { SearchBox } from "./SearchBox";
import { WeatherChip } from "./WeatherChip";
import { useSections } from "../sections";

const LINKS: { to: string; key: Key; end?: boolean }[] = [
  { to: "/", key: "nav.home", end: true },
  { to: "/about", key: "nav.about" },
  { to: "/temples", key: "nav.temples" },
  { to: "/visit", key: "nav.visit" },
  { to: "/news", key: "nav.news" },
  { to: "/shops", key: "nav.shops" },
  { to: "/contact", key: "nav.contact" },
];

export function Header() {
  const { t, lang, setLang } = useLang();
  const { has } = useSections();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const navId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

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

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <OfflineBanner />
      <div className="wrap">
        <NavLink to="/" className="brand" aria-label="Pattikonda, home">
          <Logo size={40} />
          <span className="brand-text">
            <b>{lang === "te" ? "పత్తికొండ" : "Pattikonda"}</b>
            <span lang={lang === "te" ? "en" : "te"}>{lang === "te" ? "Pattikonda" : "పత్తికొండ"}</span>
          </span>
        </NavLink>
        <div className="header-actions">
          <nav id={navId} className={`site-nav${open ? " open" : ""}`} aria-label="Main">
            <ul className="nav-list">
              {LINKS.filter((l) => has(l.to)).map((l) => (
                <li key={l.to}><NavLink to={l.to} end={l.end}>{t(l.key)}</NavLink></li>
              ))}
            </ul>
          </nav>
          <WeatherChip />
          <button
            type="button"
            className="btn btn-quiet icon-btn search-btn"
            aria-expanded={searchOpen}
            aria-label={t("search.button")}
            onClick={() => setSearchOpen((o) => !o)}
          >
            <span aria-hidden="true">🔍</span>
          </button>
          <button
            type="button"
            className="btn btn-quiet lang-btn"
            onClick={() => setLang(lang === "te" ? "en" : "te")}
            aria-label={t("lang.switchLabel")}
            lang={lang === "te" ? "en" : "te"}
          >
            <span className="lang-long">{t("lang.switch")}</span>
            <span className="lang-short" aria-hidden="true">{lang === "te" ? "EN" : "తె"}</span>
          </button>
          <button
            ref={btnRef}
            type="button"
            className="btn btn-quiet menu-btn"
            aria-expanded={open}
            aria-controls={navId}
            onClick={() => setOpen((o) => !o)}
          >
            {t("nav.menu")}
          </button>
        </div>
      </div>
      {searchOpen && (
        <div className="header-search">
          <div className="wrap"><SearchBox variant="compact" autoFocus /></div>
        </div>
      )}
    </header>
  );
}
