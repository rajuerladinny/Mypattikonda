import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CARE } from "./care";
import { CategoryHero } from "./CategoryHero";
import { ShopIcon, Pin, shopTint } from "./ShopIcon";
import { localMapUrl, shopKey } from "./localRetail";
import { openNow, phoneOf, phoneText } from "./placeDetails";
import { SECTION_TEXT, sectionOf, toggleFavourite, travelTime, useFavourites, type Section } from "./favourites";
import { addLink, isShopKind } from "./AddPlace";
import { HERE_ID, type Placed } from "./myApartment";
import { areaOf, useCityPlaces, type CityRow } from "./cityNearby";
import { hasOwner, TE_TYPES } from "./cityText";
import { useOoru } from "../ooru";
import { TripButton } from "./TripPanel";
import { ReportRows, type ResultRow } from "./resultRows";

/* The list for a starting point anywhere in a city with a whole-city list: in Bengaluru a neighbourhood or the phone's
   position away from Kodigehalli, in Hyderabad anywhere. The same cards, filled from the whole-city list on the
   server. Names and positions come from OpenStreetMap and Overture; nobody from Mana Ooru has visited these places.
   Words in English, Kannada (kn) or Telugu (te). */

type Props = {
  category: string; term: string; radius: number; home: Placed; kn: boolean; hero: boolean;
  labels: Record<string, string[]>; only?: (s: CityRow) => boolean; picker: ReactNode; te?: boolean;
  onRows?: (rows: readonly ResultRow[]) => void; focus?: { id: string };
  first?: number; // cards before "See all"
  part?: "first" | "middle" | "last"; // one of several lists on a page: the note once at the top, the credits once at the end
  noTypes?: boolean; // the page has its own buttons for the kind
};

export function CityRetail({ category, term, radius, home, kn, hero, labels, only, picker, te = false, onRows, focus, first = 4, noTypes = false, part }: Props) {
  const { rows: all, loading, failed } = useCityPlaces(home, category, radius);
  const [kind, setKind] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [flash, setFlash] = useState("");
  const favourites = useFavourites();
  useEffect(() => { if (focus) { setExpanded(true); setFlash(focus.id); } }, [focus]);
  useEffect(() => { // a hero pick or a pin on the map: bring that card into view and light it up briefly
    if (!flash) return;
    document.querySelector(`[data-place="${CSS.escape(flash)}"]`)
      ?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    const timer = setTimeout(() => setFlash(""), 2200);
    return () => clearTimeout(timer);
  }, [flash]);
  const city = useOoru().town;
  const t = (en: string, k: string, tel?: string) => (kn ? k : te ? tel ?? en : en);
  const local = kn || te;
  // Bengaluru has a form that adds a shop from where you stand; the other towns have one of their own.
  const addTo = city.slug === "bengaluru" ? addLink("shop", term, category) : `/add-place${term.trim() ? "?name=" + encodeURIComponent(term.trim()) : ""}`;
  const homeName = home.id === HERE_ID ? t("you", "ನಿಮ್ಮ", "మీ") : local && (home.name_local ?? home.name_kn) ? (home.name_local ?? home.name_kn)! : home.name;

  const matches = useMemo(() => {
    const q = shopKey(term);
    return all.filter((s) => (!only || only(s)) && (!q || shopKey(s.name + " " + (s.area ?? "") + " " + (s.area_local ?? "") + " " + (labels[s.type] ?? []).join(" ") + " " + (TE_TYPES[s.type] ?? "")).includes(q)));
  }, [all, term, only, labels]);
  const types = [...new Set(matches.map((s) => s.type))];
  const chosen = types.find((x) => x === kind);
  const rows = chosen ? matches.filter((s) => s.type === chosen) : matches;
  const flashed = flash ? rows.findIndex((s) => s.id === flash) + 1 : 0; // a pin past the first 200 still gets its card
  const shown = rows.slice(0, expanded ? Math.max(200, flashed) : first);
  const sectioned = !term && new Set(shown.map((s) => sectionOf(s.band))).size > 1;
  const headed = new Set<Section>();
  // the map's list doesn't say which stations are the metro's, so a city with one names both
  const typeText = (x: string) => (x === "rail" ? (city.metro ? t("Train or metro station", "ರೈಲು / ಮೆಟ್ರೋ ನಿಲ್ದಾಣ", TE_TYPES.rail) : te ? "రైల్వే స్టేషన్" : undefined) : te ? TE_TYPES[x] : undefined) ?? labels[x]?.[kn ? 1 : 0] ?? x;

  const yours = (c: string) => isShopKind(c) ? t("Is this your shop?", "ಇದು ನಿಮ್ಮ ಅಂಗಡಿಯೇ?", "ఇది మీ దుకాణమా?") : t("Is this yours?", "ಇದು ನಿಮ್ಮದೇ?", "ఇది మీదేనా?");

  const header = <header><Pin /><strong>{kn ? homeName + " ಸುತ್ತಮುತ್ತ" : te ? homeName + " చుట్టుపక్కల" : "Around " + homeName}</strong>
    <span data-testid="city-count">{loading ? "…" : rows.length}</span></header>;
  if (!loading && !matches.length) {
    return <section className="near-retail" data-source="city" aria-label={t("Places around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಸ್ಥಳಗಳು", "మీ చుట్టుపక్కల స్థలాలు")}>
      {header}{picker}
      <p className="small" data-testid="city-empty">{failed
        ? t("Couldn't load places just now. Check your connection and try again.", "ಸ್ಥಳಗಳನ್ನು ಈಗ ತರಲಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ನೋಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", "ఇప్పుడు స్థలాలు రాలేదు. ఇంటర్నెట్ చూసి మళ్లీ ప్రయత్నించండి.")
        : t(`Nothing of this kind on the map within ${radius} km yet.`, `${radius} ಕಿಮೀ ಒಳಗೆ ಈ ರೀತಿಯ ಸ್ಥಳ ನಕ್ಷೆಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ.`, `${radius} కి.మీ. లోపు ఇలాంటి స్థలం మ్యాప్‌లో ఇంకా లేదు.`)}</p>
      {isShopKind(category) && <Link className="near-add-shop" to={addTo}>{t("Know one? Add it", "ಗೊತ್ತಿದೆಯೇ? ಸೇರಿಸಿ", "మీకు తెలుసా? చేర్చండి")}</Link>}
    </section>;
  }
  return <>
    {onRows && <ReportRows rows={rows} onRows={onRows} />}
    {hero && !term && matches.length > 0 && <CategoryHero category={category} rows={matches} radius={radius} kn={kn}
      centre={home} centreLabel={home.id === HERE_ID ? t("You", "ನೀವು", "మీరు") : homeName} typeLabel={typeText}
      onPick={(id) => { setKind(""); setExpanded(true); setFlash(id); }} />}
    <section className="near-retail" data-source="city" aria-label={t("Places around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಸ್ಥಳಗಳು", "మీ చుట్టుపక్కల స్థలాలు")}>
      {header}
      {picker}
      {(!part || part === "first") && <p className="city-note" data-testid="city-note">{t(
        `${city.name_en}-wide list from OpenStreetMap and Overture map data. Not visited by Mana Ooru yet, so check before you go.`,
        "OpenStreetMap ಮತ್ತು Overture ನಕ್ಷೆ ಮಾಹಿತಿಯಿಂದ ಬೆಂಗಳೂರಿನಾದ್ಯಂತದ ಪಟ್ಟಿ. ನಮ್ಮ ಊರು ಇನ್ನೂ ಭೇಟಿ ನೀಡಿಲ್ಲ, ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
        `OpenStreetMap, Overture మ్యాప్ సమాచారం నుంచి ${city.name_te} మొత్తం జాబితా. మన ఊరు ఇంకా ఈ స్థలాలను చూడలేదు, వెళ్లే ముందు నిర్ధారించుకోండి.`)}</p>}
      {noTypes ? null : types.length > 6 ? <label className="retail-origin">{t("Place type", "ಸ್ಥಳದ ಪ್ರಕಾರ", "స్థలం రకం")}
        <select className="input" value={chosen ?? ""} onChange={(e) => { setKind(e.target.value); setExpanded(false); }}>
          <option value="">{t("All", "ಎಲ್ಲ", "అన్నీ")}</option>
          {types.map((x) => <option key={x} value={x}>{typeText(x)}</option>)}
        </select>
      </label> : types.length > 1 && <div className="retail-types" role="group" aria-label={t("Place type", "ಸ್ಥಳದ ಪ್ರಕಾರ", "స్థలం రకం")}>
        {["", ...types].map((x) => <button type="button" key={x} className="chip" aria-pressed={(chosen ?? "") === x}
          onClick={() => { setKind(x); setExpanded(false); }}>{x && <ShopIcon kind={x} />}{x ? typeText(x) : t("All", "ಎಲ್ಲ", "అన్నీ")}</button>)}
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
          {SECTION_TEXT[sec][kn ? 2 : te ? 4 : 0]} <small>{SECTION_TEXT[sec][kn ? 3 : te ? 5 : 1]}</small></h3>}
          <article className={flash === s.id ? "is-flash" : undefined} data-place={s.id} data-near={s.band <= 500 ? "near" : s.band <= 1500 ? "mid" : "far"}
            style={{ "--tint": tint.bg, "--ink": tint.ink } as CSSProperties}>
            <ShopIcon kind={s.type} />
            <div className="shop-info"><small>{s.kind && s.kind !== "clinic" && CARE[s.kind] ? CARE[s.kind].one[kn ? 1 : te ? 2 : 0] : typeText(s.type)}</small>
              {s.curated && <i className="pilot-local">{t("Local list", "ಸ್ಥಳೀಯ ಪಟ್ಟಿ", "స్థానిక జాబితా")}</i>}
              <strong>{s.name}</strong>{s.area && <span>{areaOf(s, local)}</span>}
              {open && <em className={"shop-open" + (open.open ? " is-open" : "")} data-testid="open-now">{open.text}</em>}
              {city.slug !== "bengaluru" && hasOwner(s.category, s.name) && <Link className="shop-mine" to={"/your-shop/" + encodeURIComponent(s.id)}
                aria-label={yours(s.category) + " " + s.name}>{yours(s.category)}</Link>}</div>
            <div className="shop-tools">
              <span className="shop-band" title={(kn ? "ಸುಮಾರು " : te ? "సుమారు " : "About ") + (s.dist < 1000 ? s.dist + " m" : (s.dist / 1000).toFixed(1) + " km")}>
                {travelTime(s.band, kn, te)}</span>
              {onRows && <TripButton kn={kn} stop={{ id: s.id, name: s.name, kind: s.type, area: s.area, lat: s.lat, lon: s.lon, rough: s.pos === "estimate" }} />}
              {phone && <a className="shop-call" href={"tel:" + phone} data-testid="call" aria-label={t("Call ", "ಕರೆ ಮಾಡಿ: ", "ఫోన్ చేయండి: ") + s.name + " · " + phoneText(phone)}>
                <span>{t("Call", "ಕರೆ", "ఫోన్")}</span></a>}
              <a className="shop-map" target="_blank" rel="noreferrer" href={localMapUrl(spot)} aria-label={t("Map for ", "ನಕ್ಷೆ ", "మ్యాప్: ") + s.name}>
                {t("Map", "ನಕ್ಷೆ", "మ్యాప్")} <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9" /></svg></a>
            </div>
            <button type="button" className={"shop-fav" + (fav ? " is-on" : "")} aria-pressed={fav} onClick={() => toggleFavourite(s.id)}
              aria-label={t("Save to My places: ", "ನನ್ನ ಸ್ಥಳಗಳಿಗೆ ಸೇರಿಸಿ: ", "నా స్థలాల్లో దాచండి: ") + s.name}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M10 2.6l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.6 8l5.1-.7z" /></svg>
            </button>
          </article></Fragment>;
      })}</div>
      <footer>{rows.length > first && <button className="btn btn-small btn-quiet" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? t("Show fewer", "ಕಡಿಮೆ ತೋರಿಸಿ", "తక్కువ చూపించు") : rows.length > 200 ? t("See the nearest 200", "ಹತ್ತಿರದ 200 ನೋಡಿ", "దగ్గరి 200 చూడండి") : t("See all " + rows.length, "ಎಲ್ಲ " + rows.length + " ನೋಡಿ", "మొత్తం " + rows.length + " చూడండి")}
      </button>}{(isShopKind(category) || category === "shops" || category.includes(",")) && <Link className="near-add-shop" data-testid="add-shop-link" to={addTo}>
        {t("Shop missing? Add it", "ಅಂಗಡಿ ಕಾಣೆಯಾಗಿದೆಯೇ? ಸೇರಿಸಿ", "దుకాణం లేదా? చేర్చండి")}</Link>}<Link to="/contact?type=correction">{t("Report a correction", "ತಿದ್ದುಪಡಿ ಸೂಚಿಸಿ", "సవరణ చెప్పండి")}</Link></footer>
      {(!part || part === "last") && <div className="near-credits" data-testid="near-credits">
        <p>{t("Straight-line distance from your starting point. Places and hours haven’t been verified by Mana Ooru.",
          "ನಿಮ್ಮ ಆರಂಭದ ಸ್ಥಳದಿಂದ ನೇರ ದೂರ. ಸ್ಥಳ ಮತ್ತು ಸಮಯವನ್ನು ನಮ್ಮ ಊರು ಪರಿಶೀಲಿಸಿಲ್ಲ.",
          "మీరు ఎంచుకున్న చోటు నుంచి నేరుగా దూరం. స్థలాలు, సమయాలను మన ఊరు సరిచూడలేదు.")}</p>
        <p className="small muted">{t("Places: ", "ಸ್ಥಳಗಳು: ", "స్థలాలు: ")}<a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a> (CDLA-Permissive-2.0)
          {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
      </div>}
    </section></>;
}
