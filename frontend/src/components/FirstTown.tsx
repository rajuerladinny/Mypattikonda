import { useLang } from "../i18n";
import { chooseOoru, useOoru } from "../ooru";
import { logoUrl } from "./Logo";

/** The first time the Android app opens: "Which is your town?", above the home page. One tap opens that town and the
 *  phone remembers it, so it isn't asked again. */
export function FirstTown() {
  const { lang } = useLang();
  const { towns } = useOoru();
  if (towns.length < 2) return null;
  const T = (en: string, te: string, kn: string) => (lang === "en" ? en : lang === "te" ? te : kn);
  return (
    <section className="wrap" data-testid="first-town" aria-labelledby="first-town-h" style={{ paddingTop: 20, paddingBottom: 20 }}>
      {/* Asked in all three languages: until a town is chosen, the phone doesn't know which one its reader reads. */}
      <h2 id="first-town-h" style={{ marginTop: 0 }}>📍 {T("Which is your town?", "మీ ఊరు ఏది?", "ನಿಮ್ಮ ಊರು ಯಾವುದು?")}
        <span className="block text-base font-semibold text-ink-2">{[["en", "Which is your town?"], ["te", "మీ ఊరు ఏది?"], ["kn", "ನಿಮ್ಮ ಊರು ಯಾವುದು?"]]
          .filter(([l]) => l !== lang).map(([l, s], i) => <span key={l} lang={l}>{i > 0 && " · "}{s}</span>)}</span></h2>
      <p className="muted">{T("The app opens in this town from now on. You can change it any time from the menu.",
        "ఇకపై యాప్ ఈ ఊరితో తెరుచుకుంటుంది. మెనూ నుండి ఎప్పుడైనా మార్చుకోవచ్చు.", "ಇನ್ನು ಮುಂದೆ ಆ್ಯಪ್ ಈ ಊರಿನೊಂದಿಗೆ ತೆರೆಯುತ್ತದೆ. ಮೆನುವಿನಿಂದ ಯಾವಾಗ ಬೇಕಾದರೂ ಬದಲಿಸಬಹುದು.")}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {towns.map((t) => (
          <button key={t.slug} type="button" onClick={() => chooseOoru(t.slug)}
            style={{ fontFamily: "inherit" }} className="flex min-h-14 items-center gap-2 rounded-2xl border border-clay bg-white px-2 py-1.5 text-left font-semibold text-ink shadow-card hover:bg-sand">
            <img src={logoUrl(t.slug, t.logo_v)} width={30} height={30} alt="" className="shrink-0" />
            <span className="min-w-0 break-words">{lang === "en" ? t.name_en : t.name_te}<span className="small muted block font-normal">{lang === "en" ? t.name_te : t.name_en}</span></span>
          </button>))}
      </div>
      <button type="button" className="btn btn-quiet" style={{ marginTop: 12 }} onClick={() => window.dispatchEvent(new Event("mana:find-town"))}>
        🧭 {T("Find my town", "నా ఊరు కనుగొను", "ನನ್ನ ಊರು ಹುಡುಕಿ")}</button>
    </section>);
}
