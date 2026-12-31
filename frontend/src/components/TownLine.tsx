import { useLang } from "../i18n";
import { chooseOoru, type Ooru } from "../ooru";
import { stayWith } from "../townOpening";

/** The big cities' names in the site's other language (as on the trip cards, backend/app/logos.py). */
const ABROAD: Record<string, Record<string, string>> = {
  te: { bengaluru: "బెంగళూరు" },
  kn: { hyderabad: "ಹೈದರಾಬಾದ್", visakhapatnam: "ವಿಶಾಖಪಟ್ಟಣ", vijayawada: "ವಿಜಯವಾಡ" },
};

/** On smaller phones both buttons stand on one line. */
const SLIM = "whitespace-nowrap max-[420px]:px-3 max-[420px]:text-[.8125rem]";

/** The line above the page about which town is open (TownSuggest.tsx decides when): with `own`, this town was opened
 *  because the phone is near it, and `own` is the way back; with `near`, the phone is near another town. */
export default function TownLine({ town, own, near, close }: { town: Ooru; own?: Ooru; near?: { town: Ooru; km: number }; close: () => void }) {
  const { lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : lang === "te" ? te : en);
  // A town's second name is in its own language: Bengaluru's is in Kannada, so a Telugu line uses ABROAD, or the English one.
  const name = (t: Ooru) => (lang === "en" ? t.name_en : t.second_lang === lang ? t.name_te : ABROAD[lang]?.[t.slug] ?? t.name_en);
  if (own) {
    return (
      <div className="town-suggest" role="status" data-testid="town-opened">
        <span>📍 {say(`Opened ${name(town)}, the town nearest to you.`, `మీకు దగ్గరలోని ఊరు ${name(town)} తెరిచాం.`, `ನಿಮಗೆ ಹತ್ತಿರದ ಊರು ${name(town)} ತೆರೆದಿದ್ದೇವೆ.`)}</span>
        <span className="town-suggest-actions">
          <button type="button" className={`btn btn-small btn-quiet ${SLIM}`} onClick={() => { stayWith(own.slug, town.slug); chooseOoru(own.slug); }}>
            {say(`Go back to ${name(own)}`, `తిరిగి ${name(own)}కి`, `ಮರಳಿ ${name(own)}ಗೆ`)}</button>
          <button type="button" className={`btn btn-small ${SLIM}`} onClick={close}>{say("OK", "సరే", "ಸರಿ")}</button>
        </span>
      </div>);
  }
  if (!near) return null;
  const other = name(near.town);
  return (
    <div className="town-suggest" role="status">
      <span>📍 {near.km < 3
        ? say(`You seem to be in ${other}.`, `మీరు ${other}లో ఉన్నట్లున్నారు.`, `ನೀವು ${other}ನಲ್ಲಿ ಇರುವಂತಿದೆ.`)
        : say(`You seem to be near ${other} (${near.km} km).`, `మీరు ${other} దగ్గర ఉన్నట్లున్నారు (${near.km} కి.మీ).`, `ನೀವು ${other} ಹತ್ತಿರ ಇರುವಂತಿದೆ (${near.km} ಕಿ.ಮೀ).`)}</span>
      <span className="town-suggest-actions">
        <button type="button" className={`btn btn-small ${SLIM}`} onClick={() => chooseOoru(near.town.slug)}>{say(`Switch to ${other}`, `${other}కి మారండి`, `${other}ಗೆ ಬದಲಿಸಿ`)}</button>
        <button type="button" className={`btn btn-small btn-quiet ${SLIM}`} onClick={() => { stayWith(town.slug, near.town.slug); close(); }}>{say(`Stay on ${name(town)}`, `${name(town)}లోనే ఉండండి`, `${name(town)}ನಲ್ಲೇ ಇರಿ`)}</button>
      </span>
    </div>);
}
