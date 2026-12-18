import { Link } from "react-router-dom";
import { addLink } from "./AddPlace";
import { useCoverage } from "./CoverageStrip";
import { categoryLabel } from "./PilotStart";

/* The map data has few shops right around Sowmya Sankalp, so the lists are thinnest exactly where residents live.
   When a shop list has fewer than NEAR_FEW places within 1 km of the resident's starting point, this card asks them
   to add the ones they walk past (best done standing at the shop), credits neighbours who already did, and offers a
   WhatsApp message to ask others. Nothing is guessed: a shop joins once neighbours confirm it. */

export const NEAR_FEW = 10;

export function NearHomeAsk({ category, near, home, kn }: { category: string; near: number; home: string; kn: boolean }) {
  const cov = useCoverage();
  const added = cov.data?.categories[category]?.added_by_residents ?? 0;
  const t = (en: string, k: string) => (kn ? k : en);
  const what = categoryLabel(category, kn).toLowerCase();
  const share = typeof window === "undefined" ? "" : `${window.location.origin}/bengaluru/help-check?checks=shops`;
  const msg = kn
    ? `${home} ಹತ್ತಿರದ ಅಂಗಡಿಗಳನ್ನು ನಮ್ಮ ಊರು ಪಟ್ಟಿಗೆ ಸೇರಿಸಲು ಸಹಾಯ ಮಾಡಿ. ನಿಮಗೆ ಗೊತ್ತಿರುವ ಅಂಗಡಿ ಸೇರಿಸಿ ಅಥವಾ ಇತರರು ಸೇರಿಸಿದ್ದನ್ನು ದೃಢಪಡಿಸಿ: ${share}`
    : `Help list the shops near ${home} on Namma Ooru. Add one you know, or confirm what neighbours added: ${share}`;
  return <aside className="near-ask" data-testid="near-ask">
    <p className="near-ask-title"><strong>{near
      ? t(`Only ${near} ${what} within 1 km of ${home} on our list.`, `${home} ಇಂದ 1 ಕಿಮೀ ಒಳಗೆ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ${near} ${what} ಮಾತ್ರ.`)
      : t(`No ${what} within 1 km of ${home} on our list yet.`, `${home} ಇಂದ 1 ಕಿಮೀ ಒಳಗೆ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಇನ್ನೂ ${what} ಇಲ್ಲ.`)}</strong></p>
    <p className="small">{t("The map data misses most small shops near home. Know one? Add it in 20 seconds; standing at the shop is best.",
      "ಮನೆಯ ಹತ್ತಿರದ ಸಣ್ಣ ಅಂಗಡಿಗಳು ನಕ್ಷೆಯ ಮಾಹಿತಿಯಲ್ಲಿ ಹೆಚ್ಚಾಗಿ ಇಲ್ಲ. ಒಂದು ಗೊತ್ತೇ? 20 ಸೆಕೆಂಡಿನಲ್ಲಿ ಸೇರಿಸಿ; ಅಂಗಡಿಯ ಬಳಿ ನಿಂತು ಸೇರಿಸುವುದು ಉತ್ತಮ.")}</p>
    <div className="near-ask-actions">
      <Link className="btn" data-testid="near-ask-add" to={addLink("shop", "", category)}>{t("Add a shop near you", "ಹತ್ತಿರದ ಅಂಗಡಿ ಸೇರಿಸಿ")}</Link>
      <a className="btn btn-secondary" data-testid="near-ask-share" target="_blank" rel="noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(msg)}`}>{t("Ask neighbours", "ನೆರೆಯವರನ್ನು ಕೇಳಿ")}</a>
    </div>
    {added > 0 && <p className="small near-ask-credit" data-testid="near-ask-credit">{t(`${added} added by neighbours so far. Thank you!`, `ಇದುವರೆಗೆ ನೆರೆಯವರು ${added} ಸೇರಿಸಿದ್ದಾರೆ. ಧನ್ಯವಾದ!`)}</p>}
  </aside>;
}
