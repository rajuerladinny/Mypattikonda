import "./police.css";
import { Link } from "react-router-dom";
import type { PlaceDetail } from "../../api";
import { trackTap } from "../../components/Promo";
import { thisPageLink } from "../../components/shareLink";
import { useLang } from "../../i18n";
import { formatDate, telHref } from "../../util";

/** The district websites the addresses come from, as the server names them in a place's source. */
const SITE_TE: Record<string, string> = { Kurnool: "కర్నూలు", Anantapur: "అనంతపురం", NTR: "ఎన్టీఆర్", Visakhapatnam: "విశాఖపట్నం" };

/** "I Town Police Station, Vijayawada" → "I Town": the list already says what these are and where. */
function short(name: string): string {
  return name.replace(/ (?:Police Station|పోలీస్ స్టేషన్)(?:, .*)?$/, "");
}

/** A police station: the number an editor has called, or an honest note that there is none yet (backend app/police.py). */
export function PoliceStation({ place }: { place: PlaceDetail }) {
  const { pick, lang, locale } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const name = pick(place.name_en, place.name_te);
  const other = lang === "te" ? place.name_en : place.name_te;
  const tell = `/contact?type=correction&place=${encodeURIComponent(place.slug)}`;
  const others = place.other_stations ?? [];
  const [, site, link] = place.source?.match(/^(.+?) district website: (https:\/\/\S+?)(?:,|$)/) ?? [];
  const osm = place.source?.includes("openstreetmap.org/") ? place.source.slice(place.source.indexOf("https://")) : null;
  const shared = [
    place.name_en + (place.name_te ? ` (${place.name_te})` : ""),
    place.phone && `📞 ${place.phone}`,
    place.address,
    thisPageLink(lang),
  ].filter(Boolean).join("\n");

  return (
    <div className="wrap police">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">{say("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / <Link to="/directory#d-police">{say("Police stations", "పోలీస్ స్టేషన్లు", "ಪೊಲೀಸ್ ಠಾಣೆಗಳು")}</Link> / {short(name)}
      </nav>
      <h1>{name}</h1>
      {other && other !== name && <p className="police-other" lang={lang === "te" ? "en" : "te"}>{other}</p>}

      {place.phone ? (
        <section className="police-card" aria-label={say("Station phone", "స్టేషన్ ఫోన్", "ಠಾಣೆಯ ಫೋನ್")}>
          <p>{say("Station phone", "స్టేషన్ ఫోన్", "ಠಾಣೆಯ ಫೋನ್")}</p>
          <strong translate="no">{place.phone}</strong>
          <a className="police-call" href={telHref(place.phone)} onClick={() => trackTap("place", place.id)}>
            📞 {say("Call the station", "స్టేషన్‌కు కాల్ చేయండి", "ಠಾಣೆಗೆ ಕರೆ ಮಾಡಿ")}</a>
          {place.phone_checked_on && <small>✓ {say("Checked by phone on", "ఫోన్ చేసి సరిచూసిన తేదీ:", "ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಿದ ದಿನ:")} {formatDate(place.phone_checked_on, locale)}</small>}
        </section>
      ) : (
        <section className="police-none">
          <strong>{say("We don't have a checked number for this station yet.", "ఈ స్టేషన్‌కు సరిచూసిన నంబర్ మా దగ్గర ఇంకా లేదు.", "ಈ ಠಾಣೆಯ ಪರಿಶೀಲಿಸಿದ ಸಂಖ್ಯೆ ನಮ್ಮಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ.")}</strong>
          <span>{say("Do you know it?", "మీకు తెలుసా?", "ನಿಮಗೆ ಗೊತ್ತೇ?")} <Link to={tell}>{say("Tell us", "మాకు చెప్పండి", "ನಮಗೆ ತಿಳಿಸಿ")}</Link></span>
        </section>
      )}

      <a className="police-112" href="tel:112">
        <strong>{say("In danger? Call 112 now", "ప్రమాదంలో ఉన్నారా? 112 కు కాల్ చేయండి", "ಅಪಾಯದಲ್ಲಿದ್ದೀರಾ? ಈಗಲೇ 112 ಗೆ ಕರೆ ಮಾಡಿ")}</strong>
        <span>{say("Police, fire and ambulance, free, day and night", "పోలీస్, ఫైర్, అంబులెన్స్. ఉచితం, 24 గంటలూ", "ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ, ಆಂಬ್ಯುಲೆನ್ಸ್. ಉಚಿತ, 24 ಗಂಟೆಯೂ")}</span>
      </a>

      {place.address && <section className="police-address">
        <p>{say("Address", "చిరునామా", "ವಿಳಾಸ")}</p><strong lang="en">{place.address}</strong>
      </section>}

      <div className="btn-row">
        {place.directions_url && <a className="btn" href={place.directions_url} target="_blank" rel="noopener noreferrer" onClick={() => trackTap("place", place.id)}>
          🗺️ {say("Open the route", "దారి చూడండి", "ದಾರಿ ನೋಡಿ")}</a>}
        <a className="btn btn-quiet" href={`https://wa.me/?text=${encodeURIComponent(shared)}`} target="_blank" rel="noopener noreferrer">
          {say("Share on WhatsApp", "వాట్సాప్‌లో పంపండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಕಳುಹಿಸಿ")}</a>
      </div>

      {others.length > 0 && <section aria-labelledby="ps-h">
        <h2 id="ps-h">{say("Other police stations in {town}", "{townTe}లో ఇతర పోలీస్ స్టేషన్లు", "{townTe} ಇತರ ಪೊಲೀಸ್ ಠಾಣೆಗಳು")}</h2>
        <ul className="police-list">{others.map(p => <li key={p.slug}>
          <Link to={`/places/${p.slug}`}>{short(pick(p.name_en, p.name_te))}<span aria-hidden="true">›</span></Link></li>)}</ul>
      </section>}

      <p className="small muted">
        {site && link && <>{say("Address from the", "చిరునామా:", "ವಿಳಾಸ:")} <a href={link} target="_blank" rel="noopener noreferrer">
          {say(`${site} district website`, `${SITE_TE[site] ?? site} జిల్లా వెబ్‌సైట్`, `${site} ಜಿಲ್ಲಾ ವೆಬ್‌ಸೈಟ್`)}</a>. </>}
        {osm && <><a href={osm} target="_blank" rel="noopener noreferrer">Map data © OpenStreetMap contributors</a>. </>}
        {say("Something wrong?", "తప్పు ఉందా?", "ತಪ್ಪಿದೆಯೇ?")} <Link to={tell}>{say("Tell us", "మాకు చెప్పండి", "ನಮಗೆ ತಿಳಿಸಿ")}</Link>.
      </p>
    </div>
  );
}
