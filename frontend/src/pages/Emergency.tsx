import { IN_APP, forApp } from "../inApp";
import { KodigehalliNearby } from "../components/KodigehalliNearby";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { ConfirmedByResidents, StillRight } from "../components/stillRight";
import { useOnMap } from "../components/TownPlaces";
import { useLang } from "../i18n";
import { formatDate, telHref, useTitle } from "../util";
import { useOoru } from "../ooru";
import { Night } from "../components/Night";
import "../components/day-pages.css";

/** The same in every Indian town, so they are on screen at once: before the list loads, and when it can't. [number, English, Telugu, Kannada] */
const ALWAYS: [string, string, string, string][] = [
  ["112", "Emergency (police, fire, ambulance)", "అత్యవసర సేవలు (పోలీస్, అగ్నిమాపక, అంబులెన్స్)", "ತುರ್ತು ಸೇವೆಗಳು (ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ, ಆಂಬ್ಯುಲೆನ್ಸ್)"],
  ["108", "Ambulance", "అంబులెన్స్", "ಆಂಬ್ಯುಲೆನ್ಸ್"],
  ["100", "Police", "పోలీస్", "ಪೊಲೀಸ್"],
  ["101", "Fire", "అగ్నిమాపక", "ಅಗ್ನಿಶಾಮಕ"],
];

/** The district's own list of office numbers, for a city whose numbers are still being checked. */
const OFFICES: Record<string, string> = { gurugram: "https://gurugram.gov.in/telephone-directory/" };

export function Emergency() {
  const { t, pick, lang, locale } = useLang();
  useTitle(t("emg.title"));
  const onMap = useOnMap();
  const { town } = useOoru();
  const numbers = useQuery({ queryKey: ["numbers"], queryFn: api.numbers });
  const pharmacies = useQuery({ enabled: !IN_APP, queryKey: ["places", { category: ["pharmacies"], open: true }],
    queryFn: () => api.places({ category: ["pharmacies"], open_now: "true", limit: 20 }) });
  const local = useQuery({ queryKey: ["places", { category: forApp(["hospitals", "police"]) }],
    queryFn: () => api.places({ category: forApp(["hospitals", "police"]), limit: 30 }) });
  const listed = numbers.data?.filter((n) => n.is_emergency) ?? [];
  const emergency = listed.length > 0 ? listed
    : ALWAYS.map(([number, en, te, kn]) => ({ number, label_en: en, label_te: lang === "kn" ? kn : te }));
  const helplines = numbers.data?.filter((n) => !n.is_emergency) ?? [];
  return (
    <Night><div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.emergency")}</nav>
      <h1>{t("emg.title")}</h1>
      <p style={{ fontSize: "1.0625rem", maxWidth: 720 }}>{t("emg.intro")}</p>
      <section className="day-top" aria-label={t("emg.title")}><ul className="call-top">
        {emergency.map((n) => (
          <li key={n.number}><a href={telHref(n.number)} aria-label={`${t("emg.call", { n: n.number })}: ${pick(n.label_en, n.label_te)}`}>
            <b>{n.number}</b><span lang={lang === "te" && n.label_te ? "te" : undefined}>{pick(n.label_en, n.label_te)}</span></a></li>))}
      </ul></section>
      {([["police", "🚓", `Police stations in ${town.name_en}`, `${town.name_te} పోలీస్ స్టేషన్లు`, `${town.name_te} ಪೊಲೀಸ್ ಠಾಣೆಗಳು`],
         ["hospitals", "🏥", `Hospitals in ${town.name_en}`, `${town.name_te} ఆసుపత్రులు`, `${town.name_te} ಆಸ್ಪತ್ರೆಗಳು`]] as const).map(([slug, icon, en, te, kn]) => {
        const mine = local.data?.items.filter((p) => p.category.slug === slug) ?? [];
        return mine.length > 0 && <section className="section" key={slug} aria-labelledby={`loc-${slug}`}>
          <h2 id={`loc-${slug}`}>{lang === "kn" ? kn : pick(en, te)}</h2>
          <ul className="near-help">{mine.map((p) => <li key={p.slug}><Link to={`/places/${p.slug}`}><span aria-hidden="true">{icon}</span>
            <span><b>{pick(p.name_en, p.name_te).replace(new RegExp(`, (${town.name_en}|${town.name_te})$`), "")}</b>
              <small>{slug === "police" ? (lang === "kn" ? "ವಿಳಾಸ, ದಾರಿ" : pick("Address and route", "చిరునామా, దారి")) : (lang === "kn" ? "ವಿಳಾಸ" : pick("Address", "చిరునామా"))} →</small></span></Link></li>)}</ul></section>;
      })}
      {numbers.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {helplines.length > 0 && (
        <section className="section" aria-labelledby="help-h">
          <h2 id="help-h">{t("emg.helplines")}</h2>
          <ul className="dial-list">
            {helplines.map((n) => (
              <li key={n.id}>
                <div>
                  <strong>{pick(n.label_en, n.label_te)}</strong>
                  {(n.note_en || n.note_te) && <p className="small muted" style={{ margin: 0 }}>{pick(n.note_en ?? "", n.note_te)}</p>}
                  {n.checked_on && <p className="small muted" style={{ margin: 0 }}>✓ {t("emg.checked", { d: formatDate(n.checked_on, locale) })}
                    {n.confirmed_by_residents && <> · <ConfirmedByResidents /></>}</p>}
                  <StillRight compact path={`/essential-numbers/${n.id}/confirm`} storeKey={`number:${n.id}`} show={!!n.ask_confirm}
                    question={lang === "kn" ? "ಈ ಸಂಖ್ಯೆಗೆ ಇತ್ತೀಚೆಗೆ ಕರೆ ಮಾಡಿದಿರಾ?" : pick("Called this number recently?", "ఈమధ్య ఈ నంబర్‌కు ఫోన్ చేశారా?")}
                    wrong={<Link className="btn btn-quiet" to={`/contact?type=correction`}>✏️ {lang === "kn" ? "ಸಂಖ್ಯೆ ಬದಲಾಗಿದೆ" : pick("Number changed", "నంబర్ మారింది")}</Link>} />
                </div>
                <a className="btn" href={telHref(n.number)} aria-label={t("emg.call", { n: n.number })}>{n.number}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {OFFICES[town.slug] && !numbers.isLoading && <section className="section" aria-labelledby="off-h">
        <h2 id="off-h">City and government offices</h2>
        <p>An office number appears on this page after someone has called it and it answered. <a href={OFFICES[town.slug]} target="_blank" rel="noopener noreferrer">All office numbers on the district website</a></p>
      </section>}
      {/* After the numbers have loaded, so the sections below aren't pushed down when they arrive. */}
      {!numbers.isLoading && <>
      {!IN_APP && <section className="section" aria-labelledby="ph-h">
        <h2 id="ph-h">{t("emg.pharmacyOpen")}</h2>
        {pharmacies.data && (pharmacies.data.items.length > 0
          ? <ul className="cards-grid grid-3">{pharmacies.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
          : <p className="panel panel-mist">{t("emg.noPharmacy")}</p>)}
      </section>}
      {!IN_APP && <><KodigehalliNearby category="pharmacies" en="Pharmacies near Kodigehalli" kn="ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಔಷಧ ಅಂಗಡಿಗಳು"
        note={["Opening hours are not checked; call before you go. In an emergency, call 108.", "ತೆರೆಯುವ ಸಮಯ ಪರಿಶೀಲಿಸಿಲ್ಲ; ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ. ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ 108 ಗೆ ಕರೆ ಮಾಡಿ."]} />
      <KodigehalliNearby category="hospitals" en="Hospitals and clinics near Kodigehalli" kn="ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಆಸ್ಪತ್ರೆಗಳು, ಕ್ಲಿನಿಕ್‌ಗಳು" /></>}
      <p className="btn-row">{!IN_APP && <Link className="btn btn-secondary" to="/doctors">{t("doc.title")}</Link>}
        {onMap && <Link className="btn btn-secondary" to="/services?kind=police">🚓 {pick("Police stations on the map", "మ్యాప్‌లో పోలీస్ స్టేషన్లు")}</Link>}</p>
      <p className="small muted">{t("emg.check")} <Link to="/contact?type=correction">{t("footer.report")}</Link></p>
      </>}
    </div></Night>
  );
}
