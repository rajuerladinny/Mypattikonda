import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { useAreaChecks } from "./ApartmentChecks";
import { addLink } from "./AddPlace";
import { ANCHOR, AREA_PREFIX, HERE_ID, groupOrigins, isAway, type Locality, type Origin } from "./myApartment";
import { POPULAR_AREAS, findAreas, useLocalities } from "./cityNearby";

/* "My apartment": a button that opens a sheet (from the bottom on phones, a card on wider screens) with a search
   box, "Use my location", and apartments grouped by distance from Sowmya Sankalp, nearest first. Replaces the
   phone's plain dropdown. */

const dist = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);

type Props = {
  kn: boolean;
  home: Origin;
  origins: Origin[]; // already limited to the chosen 1, 3 or 5 km
  onPick: (id: string) => void;
  onHere: () => void;
  /** "Choose your area": any neighbourhood in Bengaluru, by name. */
  onArea?: (l: Locality) => void;
  /** "start": the trigger is the page's "Distances measured from …" line rather than the list's button. */
  variant?: "start";
  title?: string;
  note?: string;
};

export function ApartmentPicker({ kn, home, origins, onPick, onHere, onArea, variant, title, note }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const t = (en: string, k: string) => (kn ? k : en);
  const waiting = useAreaChecks("kodigehalli", open).data?.waiting ?? 0;

  const close = () => { setOpen(false); setQ(""); trigger.current?.focus(); };
  const pick = (id: string) => { close(); onPick(id); };
  const pickArea = (l: Locality) => { close(); onArea?.(l); };
  const localities = useLocalities(open && !!onArea).data ?? [];

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    // On computers, start typing at once; on phones the keyboard would cover the list.
    if (window.matchMedia?.("(pointer: fine)").matches) search.current?.focus({ preventScroll: true });
    else document.querySelector<HTMLElement>(".apt-close")?.focus({ preventScroll: true });
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = scroll; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const term = q.trim().toLowerCase();
  const groups = useMemo(() => groupOrigins(origins.filter((o) => !term || o.name.toLowerCase().includes(term))), [origins, term]);
  const anchorShown = !term || ANCHOR.name.toLowerCase().includes(term);
  const here = home.id === HERE_ID;
  const inArea = home.id.startsWith(AREA_PREFIX);
  const areaHits = useMemo(() => findAreas(localities, q), [localities, q]);
  const popular = useMemo(() => POPULAR_AREAS.map((n) => localities.find((l) => l.name === n)).filter((l): l is Locality => !!l), [localities]);
  const areaName = (l: Locality) => (kn && l.name_kn ? l.name_kn : l.name);

  const option = (o: Origin, tag?: string) => {
    const selected = o.id === home.id;
    return <button type="button" role="option" aria-selected={selected} key={o.id} className="apt-option" onClick={() => pick(o.id)}>
      <span className="apt-option-name">{o.name}{tag && <small>{tag}</small>}</span>
      {o.band > 0 && <span className="apt-dist">{dist(o.band)}</span>}
      <span className="apt-check" aria-hidden="true">{selected && <Check />}</span>
    </button>;
  };

  const start = variant === "start";
  const heading = start ? t("Measure distances from…", "ದೂರ ಎಲ್ಲಿಂದ ಅಳೆಯಬೇಕು?")
    : onArea ? t("Where are you?", "ನೀವು ಎಲ್ಲಿದ್ದೀರಿ?") : t("Choose your apartment", "ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಆಯ್ಕೆಮಾಡಿ");
  const searchText = onArea ? t("Search an area or apartment", "ಪ್ರದೇಶ ಅಥವಾ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹುಡುಕಿ") : t("Search apartments", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹುಡುಕಿ");
  return <>
    {start ? <button type="button" ref={trigger} className="start-line" data-testid="start-change" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)}>
      <span className="start-line-icon" aria-hidden="true">{here ? <Locate /> : <Pin />}</span>
      <span className="start-line-text"><small>{t("Distances measured from", "ದೂರ ಅಳೆಯುವುದು ಇಲ್ಲಿಂದ")}</small>
        <strong>{title ?? home.name}</strong>{note && <em>{note}</em>}</span>
      <span className="start-line-change">{t("Change", "ಬದಲಿಸಿ")}</span>
    </button> :
    <button type="button" ref={trigger} className="apt-trigger" data-testid="my-apartment" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)}>
      <span className="apt-trigger-icon" aria-hidden="true">{here ? <Locate /> : inArea ? <Pin /> : <Building />}</span>
      <span className="apt-trigger-text"><small>{inArea || isAway(home) ? t("Starting from", "ಆರಂಭ") : t("My apartment", "ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್")}</small>
        <strong>{here ? t("My location", "ನನ್ನ ಸ್ಥಳ") : kn && home.name_kn ? home.name_kn : home.name}</strong></span>
      <span className="apt-trigger-change">{t("Change", "ಬದಲಿಸಿ")}<Chevron /></span>
    </button>}
    {open && createPortal(<div className="apt-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="apt-sheet" role="dialog" aria-modal="true" aria-label={heading}>
        <span className="apt-grip" aria-hidden="true" />
        <header className="apt-head">
          <h2>{heading}</h2>
          <button type="button" className="apt-close" onClick={close} aria-label={t("Close", "ಮುಚ್ಚಿ")}><Close /></button>
        </header>
        <label className="apt-search">
          <Search />
          <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} data-testid="apartment-search"
            placeholder={searchText} aria-label={searchText} />
        </label>
        <button type="button" className="apt-here" data-testid="apartment-here" aria-pressed={here} onClick={() => { close(); onHere(); }}>
          <span className="apt-here-icon" aria-hidden="true"><Locate /></span>
          <span><strong>{t("Use my location", "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ")}</strong>
            <small>{onArea ? t("Anywhere in Bengaluru", "ಬೆಂಗಳೂರಿನ ಎಲ್ಲಿಯಾದರೂ") : t("Sort places from where you are now", "ನೀವು ಈಗ ಇರುವಲ್ಲಿಂದ ಸ್ಥಳಗಳನ್ನು ವಿಂಗಡಿಸಿ")}</small></span>
        </button>
        {onArea && <div className="apt-areas" data-testid="area-picker">
          {term.length >= 2 ? areaHits.length > 0 && <div role="group" aria-label={t("Areas in Bengaluru", "ಬೆಂಗಳೂರಿನ ಪ್ರದೇಶಗಳು")} className="apt-group">
            <h3>{t("Areas in Bengaluru", "ಬೆಂಗಳೂರಿನ ಪ್ರದೇಶಗಳು")}</h3>
            {areaHits.map((l) => <button type="button" key={l.name + l.lat} className="apt-option apt-area" data-testid="area-option"
              aria-pressed={home.id === AREA_PREFIX + l.name.toLowerCase()} onClick={() => pickArea(l)}>
              <span className="apt-area-icon" aria-hidden="true"><Pin /></span>
              <span className="apt-option-name">{areaName(l)}{kn && l.name_kn ? <small>{l.name}</small> : l.name_kn && <small lang="kn">{l.name_kn}</small>}</span>
            </button>)}
          </div> : popular.length > 0 && <>
            <h3>{t("Or choose your area", "ಅಥವಾ ನಿಮ್ಮ ಪ್ರದೇಶ ಆರಿಸಿ")}</h3>
            <div className="apt-area-chips" role="group" aria-label={t("Popular areas", "ಜನಪ್ರಿಯ ಪ್ರದೇಶಗಳು")}>
              {popular.map((l) => <button type="button" key={l.name} className="apt-area-chip" data-testid="area-chip"
                aria-pressed={home.id === AREA_PREFIX + l.name.toLowerCase()} onClick={() => pickArea(l)}>{areaName(l)}</button>)}
            </div>
            <small className="apt-area-hint">{t("Type any area: Hoodi, Bellandur, Banashankari…", "ಯಾವುದೇ ಪ್ರದೇಶ ಬರೆಯಿರಿ: ಹೂಡಿ, ಬೆಳ್ಳಂದೂರು, ಬನಶಂಕರಿ…")}</small>
            <Link to="/near" className="apt-all-areas" data-testid="all-areas-link" onClick={close}>
              {t("Browse all areas, A to Z →", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು, A ಯಿಂದ Z →")}</Link>
          </>}
        </div>}
        <div className="apt-list" role="listbox" aria-label={t("Apartments", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು")}>
          {onArea && groups.length + (anchorShown ? 1 : 0) > 0 && <h3 className="apt-list-head">{t("Apartments near Kodigehalli", "ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು")}</h3>}
          {anchorShown && option(ANCHOR, start ? t("Default", "ಮೂಲ") : t("Pilot pin", "ಪ್ರಾಯೋಗಿಕ ಪಿನ್"))}
          {groups.map((g) => <div role="group" key={g.en} aria-label={kn ? g.kn : g.en} className="apt-group">
            <h3>{kn ? g.kn : g.en}</h3>
            {g.items.map((o) => option(o))}
          </div>)}
          {!groups.length && !anchorShown && !areaHits.length && <p className="apt-empty">{t("No apartment by that name nearby.", "ಈ ಹೆಸರಿನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹತ್ತಿರ ಇಲ್ಲ.")}</p>}
        </div>
        <Link className="apt-missing" to={addLink("apartment", q)}
          data-testid="apartment-missing" onClick={close}>
          <strong>{t("Can't find your apartment? Add it", "ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸಿಗಲಿಲ್ಲವೇ? ಸೇರಿಸಿ")}</strong>
          <span>{waiting > 0
            ? t(`Or check the ${waiting} waiting for residents →`, `ಅಥವಾ ನಿವಾಸಿಗಳ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿರುವ ${waiting} ನೋಡಿ →`)
            : t("Takes a minute, standing at its gate →", "ಅದರ ಗೇಟಿನಲ್ಲಿ ನಿಂತು, ಒಂದು ನಿಮಿಷ →")}</span>
        </Link>
        <p className="apt-foot">{t("Apartment distances are from Sowmya Sankalp. Change 1 / 3 / 5 km to see more.",
          "ದೂರಗಳು ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ. ಇನ್ನಷ್ಟು ನೋಡಲು ಮೇಲೆ 1 / 3 / 5 ಕಿಮೀ ಬದಲಿಸಿ.")}</p>
      </div>
    </div>, document.body)}
  </>;
}

const I = (d: string) => () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const Building = I("M4 21V5l8-3 8 3v16M9 21v-4h6v4M8 8h1m3 0h1m3 0h1M8 12h1m3 0h1m3 0h1");
const Locate = I("M12 2v3m0 14v3M2 12h3m14 0h3M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0");
const Chevron = I("m6 9 6 6 6-6");
const Pin = I("M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0");
const Close = I("M6 6l12 12M18 6 6 18");
const Search = I("M21 21l-4.3-4.3M18 11a7 7 0 1 1-14 0 7 7 0 1 1 14 0");
const Check = I("m5 12 5 5 9-10");
