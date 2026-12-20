import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CategoryHero } from "./CategoryHero";
import { ShopIcon, Pin, shopTint } from "./ShopIcon";
import { localMapUrl, shopKey } from "./localRetail";
import { openNow, phoneOf, phoneText } from "./placeDetails";
import { SECTION_TEXT, sectionOf, toggleFavourite, travelTime, useFavourites, type Section } from "./favourites";
import { addLink, isShopKind } from "./AddPlace";
import { HERE_ID, type Placed } from "./myApartment";
import { useCityPlaces, type CityRow } from "./cityNearby";

/* The list for a starting point anywhere else in Bengaluru (a neighbourhood or the phone's position away from
   Kodigehalli): the same cards, filled from the whole-city list on the server. Names and positions come from
   OpenStreetMap and Overture; nobody from Mana Ooru has visited these places. */

type Props = {
  category: string; term: string; radius: number; home: Placed; kn: boolean; hero: boolean;
  labels: Record<string, string[]>; only?: (s: CityRow) => boolean; picker: ReactNode;
};

export function CityRetail({ category, term, radius, home, kn, hero, labels, only, picker }: Props) {
  const { rows: all, loading, failed } = useCityPlaces(home, category, radius);
  const [kind, setKind] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [flash, setFlash] = useState("");
  const favourites = useFavourites();
  const t = (en: string, k: string) => (kn ? k : en);
  const homeName = home.id === HERE_ID ? t("you", "ನಿಮ್ಮ") : kn && home.name_kn ? home.name_kn : home.name;

  const matches = useMemo(() => {
    const q = shopKey(term);
    return all.filter((s) => (!only || only(s)) && (!q || shopKey(s.name + " " + (s.area ?? "") + " " + (labels[s.type] ?? []).join(" ")).includes(q)));
  }, [all, term, only, labels]);
  const types = [...new Set(matches.map((s) => s.type))];
  const chosen = types.find((x) => x === kind);
  const rows = chosen ? matches.filter((s) => s.type === chosen) : matches;
  const shown = rows.slice(0, expanded ? 200 : 4);
  const sectioned = !term && new Set(shown.map((s) => sectionOf(s.band))).size > 1;
  const headed = new Set<Section>();
  const typeText = (x: string) => labels[x]?.[kn ? 1 : 0] ?? x;

  const header = <header><Pin /><strong>{kn ? homeName + " ಸುತ್ತಮುತ್ತ" : "Around " + homeName}</strong>
    <span data-testid="city-count">{loading ? "…" : rows.length}</span></header>;
  if (!loading && !matches.length) {
    return <section className="near-retail" data-source="city" aria-label={t("Places around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಸ್ಥಳಗಳು")}>
      {header}{picker}
      <p className="small" data-testid="city-empty">{failed
        ? t("Couldn't load places just now. Check your connection and try again.", "ಸ್ಥಳಗಳನ್ನು ಈಗ ತರಲಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ನೋಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")
        : t(`Nothing of this kind on the map within ${radius} km yet.`, `${radius} ಕಿಮೀ ಒಳಗೆ ಈ ರೀತಿಯ ಸ್ಥಳ ನಕ್ಷೆಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ.`)}</p>
      {isShopKind(category) && <Link className="near-add-shop" to={addLink("shop", term, category)}>{t("Know one? Add it", "ಗೊತ್ತಿದೆಯೇ? ಸೇರಿಸಿ")}</Link>}
    </section>;
  }
  return <>
    {hero && !term && matches.length > 0 && <CategoryHero category={category} rows={matches} radius={radius} kn={kn}
      centre={home} centreLabel={home.id === HERE_ID ? t("You", "ನೀವು") : homeName} typeLabel={typeText}
      onPick={(id) => { setKind(""); setExpanded(true); setFlash(id); }} />}
    <section className="near-retail" data-source="city" aria-label={t("Places around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಸ್ಥಳಗಳು")}>
      {header}
      {picker}
      <p className="city-note" data-testid="city-note">{t(
        "Bengaluru-wide list from OpenStreetMap and Overture map data. Not visited by Mana Ooru yet, so check before you go.",
        "OpenStreetMap ಮತ್ತು Overture ನಕ್ಷೆ ಮಾಹಿತಿಯಿಂದ ಬೆಂಗಳೂರಿನಾದ್ಯಂತದ ಪಟ್ಟಿ. ಮನ ಊರು ಇನ್ನೂ ಭೇಟಿ ನೀಡಿಲ್ಲ, ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.")}</p>
      {types.length > 6 ? <label className="retail-origin">{t("Place type", "ಸ್ಥಳದ ಪ್ರಕಾರ")}
        <select className="input" value={chosen ?? ""} onChange={(e) => { setKind(e.target.value); setExpanded(false); }}>
          <option value="">{t("All", "ಎಲ್ಲ")}</option>
          {types.map((x) => <option key={x} value={x}>{typeText(x)}</option>)}
        </select>
      </label> : types.length > 1 && <div className="retail-types" role="group" aria-label={t("Place type", "ಸ್ಥಳದ ಪ್ರಕಾರ")}>
        {["", ...types].map((x) => <button type="button" key={x} className="chip" aria-pressed={(chosen ?? "") === x}
          onClick={() => { setKind(x); setExpanded(false); }}>{x && <ShopIcon kind={x} />}{x ? typeText(x) : t("All", "ಎಲ್ಲ")}</button>)}
      </div>}
      {loading && <div className="near-retail-list" aria-busy="true" data-testid="city-loading">
        {[0, 1, 2].map((i) => <article key={i} className="is-skeleton" aria-hidden="true"><span /><div className="shop-info"><small /><strong /></div></article>)}
      </div>}
      <div className="near-retail-list">{shown.map((s) => {
        const sec = sectionOf(s.band), head = sectioned && !headed.has(sec) && (headed.add(sec), true);
        const tint = shopTint(s.type), fav = favourites.includes(s.id);
        const open = openNow(s.id, kn), phone = phoneOf(s.id);
        const spot = { ...s, area: s.area ?? "" };
        return <Fragment key={s.id}>{head && <h3 className="near-section" data-testid="near-section">
          {SECTION_TEXT[sec][kn ? 2 : 0]} <small>{SECTION_TEXT[sec][kn ? 3 : 1]}</small></h3>}
          <article className={flash === s.id ? "is-flash" : undefined} data-place={s.id} data-near={s.band <= 500 ? "near" : s.band <= 1500 ? "mid" : "far"}
            style={{ "--tint": tint.bg, "--ink": tint.ink } as CSSProperties}>
            <ShopIcon kind={s.type} />
            <div className="shop-info"><small>{typeText(s.type)}</small>
              {s.curated && <i className="pilot-local">{t("Local list", "ಸ್ಥಳೀಯ ಪಟ್ಟಿ")}</i>}
              <strong>{s.name}</strong>{s.area && <span>{s.area}</span>}
              {open && <em className={"shop-open" + (open.open ? " is-open" : "")} data-testid="open-now">{open.text}</em>}</div>
            <div className="shop-tools">
              <span className="shop-band" title={(kn ? "ಸುಮಾರು " : "About ") + (s.dist < 1000 ? s.dist + " m" : (s.dist / 1000).toFixed(1) + " km")}>
                {travelTime(s.band, kn)}</span>
              {phone && <a className="shop-call" href={"tel:" + phone} data-testid="call" aria-label={t("Call ", "ಕರೆ ಮಾಡಿ: ") + s.name + " · " + phoneText(phone)}>
                <span>{t("Call", "ಕರೆ")}</span></a>}
              <a className="shop-map" target="_blank" rel="noreferrer" href={localMapUrl(spot)} aria-label={t("Map for ", "ನಕ್ಷೆ ") + s.name}>
                {t("Map", "ನಕ್ಷೆ")} <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9" /></svg></a>
            </div>
            <button type="button" className={"shop-fav" + (fav ? " is-on" : "")} aria-pressed={fav} onClick={() => toggleFavourite(s.id)}
              aria-label={t("Save to My places: ", "ನನ್ನ ಸ್ಥಳಗಳಿಗೆ ಸೇರಿಸಿ: ") + s.name}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M10 2.6l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.6 8l5.1-.7z" /></svg>
            </button>
          </article></Fragment>;
      })}</div>
      <footer>{rows.length > 4 && <button className="btn btn-small btn-quiet" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? t("Show fewer", "ಕಡಿಮೆ ತೋರಿಸಿ") : rows.length > 200 ? t("See the nearest 200", "ಹತ್ತಿರದ 200 ನೋಡಿ") : t("See all " + rows.length, "ಎಲ್ಲ " + rows.length + " ನೋಡಿ")}
      </button>}{(isShopKind(category) || category === "shops") && <Link className="near-add-shop" data-testid="add-shop-link" to={addLink("shop", term, category)}>
        {t("Shop missing? Add it", "ಅಂಗಡಿ ಕಾಣೆಯಾಗಿದೆಯೇ? ಸೇರಿಸಿ")}</Link>}<Link to="/contact?type=correction">{t("Report a correction", "ತಿದ್ದುಪಡಿ ಸೂಚಿಸಿ")}</Link></footer>
      <div className="near-credits" data-testid="near-credits">
        <p>{t("Straight-line distance from your starting point. Places and hours haven’t been verified by Mana Ooru.",
          "ನಿಮ್ಮ ಆರಂಭದ ಸ್ಥಳದಿಂದ ನೇರ ದೂರ. ಸ್ಥಳ ಮತ್ತು ಸಮಯವನ್ನು ಮನ ಊರು ಪರಿಶೀಲಿಸಿಲ್ಲ.")}</p>
        <p className="small muted">{t("Places: ", "ಸ್ಥಳಗಳು: ")}<a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a> (CDLA-Permissive-2.0)
          {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
      </div>
    </section></>;
}
