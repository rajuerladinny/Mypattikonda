import { appCut, appWords } from "../inApp";
import { areaReady } from "./areaStore";
import { lazy, Suspense, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { toggle, update, useResident } from "../resident";
import { useSections } from "../sections";
import { areaName, useAreas, useMyArea } from "./AreaBar";
import { useFavourites } from "./favourites";
import "./my-ooru.css";

const StarSuggestions = lazy(() => areaReady().then(() => import("./StarSuggestions")).catch(() => ({ default: () => null })));

const paths = {
  home: "M3 11 12 3l9 8v10h-6v-7H9v7H3Z",
  nearby: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  people: "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M18 5a4 4 0 0 1 0 7m2 3q3 2 2 6",
  saved: "M6 3h12v18l-6-4-6 4Z",
  weather: "M8 19H6a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7H8ZM13 7a4 4 0 1 1 6 5M17 1v1m5 2-1 1",
  journey: "M8 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM22 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8 19h10a3.5 3.5 0 0 0 0-7H6a3.5 3.5 0 0 1 0-7h10",
  shops: "M3 10 5 4h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13v8h14v-8M10 21v-5h4v5",
  notices: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 3 4 0M12 2v1",
  pilgrimage: "M2 21h20M5 21v-7h14v7M7 14V9h10v5M9 9V6l3-3 3 3v3M12 3V1m-2 20v-4h4v4",
  prices: "M4 20V10h3v10ZM11 20V5h3v15ZM18 20v-7h3v7Z",
  buses: "M5 18V6q0-3 7-3t7 3v12ZM5 7h14M5 13h14M8 16h1m6 0h1M7 18v3m10-3v3",
  health: "M12 22S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 14-10 14ZM9 12h6m-3-3v6",
  services: "M20 4l-4 4-2-2 4-4a6 6 0 0 0-8 7l-7 7a3 3 0 0 0 5 5l7-7a6 6 0 0 0 5-10Z",
  temples: "M4 21h16M6 21v-8h12v8M8 13l1-5h6l1 5M12 8V4M12 4l4 1.5-4 1.5M10 21v-4h4v4",
  schemes: "M6 3h9l4 4v14H6ZM15 3v4h4M9 12h7M9 16h7",
  emergency: "M12 3 2 20h20ZM12 9v5M12 17v.5",
  edit: "M3 7h9m4 0h5M3 17h4m4 0h10M12 5h4v4h-4ZM7 15h4v4H7Z",
};
function Icon({ id }: { id: keyof typeof paths }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[id]} /></svg>;
}

export function MyOoru({ navigationOnly = false }: { navigationOnly?: boolean }) {
  const { pathname, hash } = useLocation();
  const stars = useFavourites();
  const { lang } = useLang();
  const { town } = useOoru();
  const { has } = useSections();
  const [area] = useMyArea();
  const chosen = useAreas().find(a => a.slug === area);
  const prefs = useResident();
  const [view, setView] = useState<"home" | "mine" | "edit">(hash === "#my-ooru" ? "mine" : "home");
  const heading = useRef<HTMLHeadingElement>(null);
  const switchView = (next: typeof view) => {
    setView(next);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };
  const [chosenIds, setDraft] = useState<string[]>([]);
  const t = (en: string, te: string, kn: string) => lang === "kn" ? kn : lang === "te" ? te : en;
  const city = town.kind === "city";
  const options = [
    { id: "shops", name: t("Shops","దుకాణాలు","ಅಂಗಡಿಗಳು"), to: chosen ? "/shops?area=" + encodeURIComponent(chosen.slug) : "/shops" },
    { id: "journey", name: t("Travel","ప్రయాణం","ಪ್ರಯಾಣ"), to: "/journey" },
    { id: "weather", name: t("Weather","వాతావరణం","ಹವಾಮಾನ"), to: "/weather" },
    { id: "prices", name: t("Prices","ధరలు","ಬೆಲೆಗಳು"), to: "/market-prices" },
    { id: "notices", name: t("Notices","ప్రకటనలు","ಸೂಚನೆಗಳು"), to: "/notices" },
    { id: "services", name: t("Services","సేవలు","ಸೇವೆಗಳು"), to: "/home-services" },
    { id: "pilgrimage", name: t("Pilgrimage","తీర్థయాత్ర","ತೀರ್ಥಯಾತ್ರೆ"), to: "/pilgrimage" },
    { id: "buses", name: t("Buses","బస్సులు","ಬಸ್ಸುಗಳು"), to: "/buses" },
    { id: "health", name: t("Doctors","వైద్యులు","ವೈದ್ಯರು"), to: "/doctors" },
    // These have something in every town, so a new town can still fill its four and choose.
    { id: "temples", name: t("Temples","దేవాలయాలు","ದೇವಾಲಯಗಳು"), to: "/temples" },
    { id: "schemes", name: t("Schemes","పథకాలు","ಯೋಜನೆಗಳು"), to: "/schemes" },
    { id: "emergency", name: t("Emergency","అత్యవసరం","ತುರ್ತು"), to: "/emergency" },
  ] as const;
  const available = options.filter(x => has(x.to) && !(city && x.id === "prices"));
  // A section can turn out to be empty after Customise is opened: it must not count as one of the four.
  const draft = chosenIds.filter(id => available.some(x => x.id === id));
  const picked = prefs.shortcuts.flatMap(id => available.filter(x => x.id === id));
  const tiles = picked.length ? picked : available.slice(0, 4);
  const mine = t("My Ooru","నా ఊరు","ನನ್ನ ಊರು");
  const title = t("My shortcuts","నా షార్ట్‌కట్‌లు","ನನ್ನ ಶಾರ್ಟ್‌ಕಟ್‌ಗಳು");
  const nearby = town.slug === "bengaluru" && (!chosen || chosen.slug === "kodigehalli-kr-puram")
    ? "/map?pilot=kodigehalli&view=list" : chosen ? "/shops?area=" + encodeURIComponent(chosen.slug) : "/map";
  const related = {
    shops: ["/offers", t("Local offers","స్థానిక ఆఫర్లు","ಸ್ಥಳೀಯ ಕೊಡುಗೆಗಳು")],
    journey: ["/trains", t("Trains","రైళ్లు","ರೈಲುಗಳು")],
    weather: ["/alerts", t("Local alerts","స్థానిక హెచ్చరికలు","ಸ್ಥಳೀಯ ಎಚ್ಚರಿಕೆಗಳು")],
    prices: ["/farmers", t("For farmers","రైతుల కోసం","ರೈತರಿಗೆ")],
    notices: ["/events", t("Events","కార్యక్రమాలు","ಕಾರ್ಯಕ್ರಮಗಳು")],
    services: ["/directory", t("Directory","డైరెక్టరీ","ಡೈರೆಕ್ಟರಿ")],
    pilgrimage: ["/temples", t("Temples","ఆలయాలు","ದೇವಾಲಯಗಳು")],
    buses: ["/journey", t("Plan a trip","ప్రయాణ ప్రణాళిక","ಪ್ರಯಾಣ ಯೋಜನೆ")],
    health: ["/emergency", t("Emergency contacts","అత్యవసర నంబర్లు","ತುರ್ತು ಸಂಖ್ಯೆಗಳು")],
    temples: ["/visit", t("Places to visit","చూడదగ్గ స్థలాలు","ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು")],
    schemes: ["/guides", t("Certificates: how to apply","సర్టిఫికెట్లు: ఎలా దరఖాస్తు","ಪ್ರಮಾಣಪತ್ರಗಳು: ಅರ್ಜಿ ಹೇಗೆ")],
    emergency: ["/blood", t("Blood donors","రక్తదాతలు","ರಕ್ತದಾನಿಗಳು")],
  };
  const suggestions = picked.flatMap(x => {
    const [to, label] = related[x.id];
    return has(to) && !tiles.some(tile => tile.to === to) ? [{ to, label, source: x.name }] : [];
  }).slice(0, 2);
  const pilot = town.slug === "bengaluru" && (!chosen || chosen.slug === "kodigehalli-kr-puram");
  const navigation = (
      <nav aria-label={t("Quick navigation","త్వరిత నావిగేషన్","ತ್ವರಿತ ನ್ಯಾವಿಗೇಷನ್")}>
        {navigationOnly ? <Link to="/"><Icon id="home" />{t("Home","హోమ్","ಮುಖಪುಟ")}</Link> :
        <button aria-pressed={view !== "mine"} onClick={() => switchView("home")}><Icon id="home" />{t("Home","హోమ్","ಮುಖಪುಟ")}</button>}
        <Link to={nearby} aria-current={navigationOnly && pathname === "/map" ? "page" : undefined}><Icon id="nearby" />{t("Nearby","సమీపంలో","ಹತ್ತಿರ")}</Link>
        <Link to="/board" aria-current={pathname === "/board" ? "page" : undefined}><Icon id="people" />{t("Community","సమాజం","ಸಮುದಾಯ")}</Link>
        {navigationOnly ? <Link to="/#my-ooru"><Icon id="saved" />{mine}</Link> :
        <button aria-pressed={view === "mine"} onClick={() => switchView("mine")}><Icon id="saved" />{mine}</button>}
      </nav>
  );
  if (navigationOnly) return pathname === "/" || pathname.startsWith("/admin") ? null :
    <div className="wrap mo-home"><div className="mo-panel">{navigation}</div></div>;
  return <section id="my-ooru" className="wrap mo-home" aria-label={mine} data-testid="my-ooru">
    <div className="mo-panel">
      {navigation}
      <div className="mo-body">
        {view === "home" && <>
          <div className="mo-line"><h2 ref={heading} tabIndex={-1}>{title}</h2>
            <button onClick={() => { setDraft(tiles.map(x => x.id)); switchView("edit"); }}>
              <Icon id="edit" />{t("Customise","మార్చండి","ಬದಲಿಸಿ")}
            </button>
          </div>
          {chosen && <p>{areaName(chosen, lang)}</p>}
          <div className="mo-tiles">{tiles.map(x => <Link key={x.id} to={x.to}>
            <span><Icon id={x.id} /></span>{x.name}</Link>)}</div>
          {has("/updates") && <Link className="mo-more" style={{marginTop:12, borderTop:"1px solid var(--mo-line)"}} to="/updates">
            {t("Area updates","ప్రాంత సమాచారం","ಪ್ರದೇಶದ ಮಾಹಿತಿ")} · {t(appWords("Outages, roads, clinics, events", "Outages, roads, events"),appCut("కోతలు, రోడ్లు, క్లినిక్‌లు, కార్యక్రమాలు", " క్లినిక్‌లు,"),appCut("ವ್ಯತ್ಯಯ, ರಸ್ತೆ, ಕ್ಲಿನಿಕ್, ಕಾರ್ಯಕ್ರಮ", " ಕ್ಲಿನಿಕ್,"))} →
          </Link>}
          <Link className="mo-more" style={{borderBottom:0}} to="/search?mode=mana">
            Mana AI · {t("Ask a local question","స్థానిక సమాచారం అడగండి","ಸ್ಥಳೀಯ ಮಾಹಿತಿ ಕೇಳಿ")} →
          </Link>
          {!!suggestions.length && <div className="mo-suggest">
            <h3>{t("Based on your shortcuts","మీ షార్ట్‌కట్‌ల ఆధారంగా","ನಿಮ್ಮ ಶಾರ್ಟ್‌ಕಟ್‌ಗಳ ಆಧಾರದಲ್ಲಿ")}</h3>
            {suggestions.map(s => <Link key={s.to} to={s.to}><small>{s.source}</small>{s.label} →</Link>)}
          </div>}
        </>}
        {view === "edit" && <>
          <div className="mo-line"><h2 ref={heading} tabIndex={-1}>{title}</h2><span aria-live="polite">{draft.length} / 4</span></div>
          <p>{t("Pick up to four, in the order you want.","కావలసిన క్రమంలో నాలుగు వరకు ఎంచుకోండి.","ಬೇಕಾದ ಕ್ರಮದಲ್ಲಿ ನಾಲ್ಕರವರೆಗೆ ಆಯ್ಕೆಮಾಡಿ.")}</p>
          <div className="mo-choices">{available.map(x => <button key={x.id} aria-pressed={draft.includes(x.id)}
            disabled={draft.length >= 4 && !draft.includes(x.id)} onClick={() => setDraft(toggle(draft, x.id))}>
            <Icon id={x.id} />{x.name}{draft.includes(x.id) && <b aria-hidden="true">{draft.indexOf(x.id) + 1}</b>}
          </button>)}</div>
          <div className="mo-line">
            <button onClick={() => { update({ shortcuts: [] }); switchView("home"); }}>{t("Reset shortcuts","మళ్లీ మొదటిలా","ಮರುಹೊಂದಿಸಿ")}</button>
            <button className="mo-apply" disabled={!draft.length} onClick={() => { update({ shortcuts: draft }); switchView("home"); }}>
              {t("Save shortcuts","సేవ్ చేయండి","ಉಳಿಸಿ")}</button>
          </div>
        </>}
        {view === "mine" && <>
          <h2 ref={heading} tabIndex={-1}>{t("Saved places","సేవ్ చేసిన ప్రదేశాలు","ಉಳಿಸಿದ ಸ್ಥಳಗಳು")}</h2>
          {!prefs.saved.length && <p>{t("Save a place from its listing to find it here.","వివరాల పేజీలో సేవ్ చేస్తే ఇక్కడ కనిపిస్తుంది.","ಸ್ಥಳದ ಪುಟದಲ್ಲಿ ಉಳಿಸಿದರೆ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.")}</p>}
          {prefs.saved.map(x => <div className="mo-line" key={x.slug}><Link to={x.path}>{x.name}</Link>
            <button onClick={() => update({saved: prefs.saved.filter(s => s.slug !== x.slug)})}>
              {t("Remove","తొలగించు","ತೆಗೆದುಹಾಕಿ")}</button></div>)}
          {pilot && stars.length > 0 && <Suspense fallback={<div className="skeleton" aria-busy="true" style={{height:88}} />}>
            <StarSuggestions stars={stars} />
          </Suspense>}
          {town.slug === "bengaluru" && <Link className="mo-more" to="/neighbourhood">{t("Neighbourhood dashboard","పరిసరాల సమాచారం","ನೆರೆಹೊರೆಯ ಮಾಹಿತಿ")} →</Link>}
          <div className="mo-line"><h2>{t("Recently viewed","ఇటీవల చూసినవి","ಇತ್ತೀಚೆಗೆ ನೋಡಿದ್ದು")}</h2>
            {!!prefs.viewed.length && <button onClick={() => update({viewed: []})}>{t("Clear","తొలగించు","ಅಳಿಸಿ")}</button>}
          </div>
          <label><input type="checkbox" checked={prefs.rememberViews} onChange={e => update({rememberViews: e.target.checked, viewed: []})}/>
            {t("Remember the last 6 places on this device","ఈ పరికరంలో చివరి 6 ప్రదేశాలు గుర్తుంచుకోండి","ಈ ಸಾಧನದಲ್ಲಿ ಕೊನೆಯ 6 ಸ್ಥಳಗಳನ್ನು ನೆನಪಿಡಿ")}</label>
          {prefs.viewed.map(x => <Link className="mo-more" key={x.slug} to={x.path}>{x.name} →</Link>)}
        </>}
      </div>
    </div>
  </section>;
}
