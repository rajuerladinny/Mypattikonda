import { useLang } from "../i18n";
import { chooseOoru, type Ooru } from "../ooru";
import { stayWith } from "../townOpening";

/** The line above the page about which town is open (TownSuggest.tsx decides when): with `own`, this town was opened
 *  because the phone is near it, and `own` is the way back; with `near`, the phone is near another town. */
export default function TownLine({ town, own, near, close }: { town: Ooru; own?: Ooru; near?: { town: Ooru; km: number }; close: () => void }) {
  const { pick, lang } = useLang();
  if (own) {
    const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : lang === "te" ? te : en);
    // A town's second name is in its own language: Bengaluru's is in Kannada, so a Telugu line uses the English one.
    const name = (t: Ooru) => (lang === "en" || t.second_lang !== lang ? t.name_en : t.name_te);
    return (
      <div className="town-suggest" role="status" data-testid="town-opened">
        <span>📍 {say(`Opened ${name(town)}, the town nearest to you.`, `మీకు దగ్గరలోని ఊరు ${name(town)} తెరిచాం.`, `ನಿಮಗೆ ಹತ್ತಿರದ ಊರು ${name(town)} ತೆರೆದಿದ್ದೇವೆ.`)}</span>
        <span className="town-suggest-actions">
          <button type="button" className="btn btn-small btn-quiet" onClick={() => { stayWith(own.slug, town.slug); chooseOoru(own.slug); }}>
            {say(`Go back to ${name(own)}`, `తిరిగి ${name(own)}కి`, `ಮರಳಿ ${name(own)}ಗೆ`)}</button>
          <button type="button" className="btn btn-small" onClick={close}>{say("OK", "సరే", "ಸರಿ")}</button>
        </span>
      </div>);
  }
  if (!near) return null;
  const other = lang === "en" ? near.town.name_en : near.town.name_te;
  return (
    <div className="town-suggest" role="status">
      <span>📍 {near.km < 3
        ? pick(`You seem to be in ${other}.`, `మీరు ${other}లో ఉన్నట్లున్నారు.`)
        : pick(`You seem to be near ${other} (${near.km} km).`, `మీరు ${other} దగ్గర ఉన్నట్లున్నారు (${near.km} కి.మీ).`)}</span>
      <span className="town-suggest-actions">
        <button type="button" className="btn btn-small" onClick={() => chooseOoru(near.town.slug)}>{pick(`Switch to ${near.town.name_en}`, `${other}కి మారండి`)}</button>
        <button type="button" className="btn btn-small btn-quiet" onClick={() => { stayWith(town.slug, near.town.slug); close(); }}>{pick(`Stay on ${town.name_en}`, `${lang === "en" ? town.name_en : town.name_te}లోనే ఉండండి`)}</button>
      </span>
    </div>);
}
