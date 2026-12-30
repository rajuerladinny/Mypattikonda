/* "Mana Ooru" ("our town") is a common phrase and other apps use it. This says plainly which site this
 * is, so nobody mistakes it for another app with a similar name, or the other way round. */
import { useLang } from "../i18n";

export const SITE_DOMAIN = "mana-ooru.com";

export function IndependentNote({ className = "small muted" }: { className?: string }) {
  const { lang, pick } = useLang();
  const text = lang === "kn"
    ? `${SITE_DOMAIN} ಒಂದು ಸ್ವತಂತ್ರ ಸೈಟ್. "ನಮ್ಮ ಊರು" ಹೆಸರಿನ ಬೇರೆ ಯಾವುದೇ ಆ್ಯಪ್ ಅಥವಾ ಸೈಟ್‌ಗೆ (ಉದಾ. manaooru.co.in) ಇದಕ್ಕೆ ಸಂಬಂಧವಿಲ್ಲ, ಮತ್ತು ಇದು ಸರ್ಕಾರಿ ಸೈಟ್ ಅಲ್ಲ.`
    : pick(`${SITE_DOMAIN} is an independent site. It is not connected to any other app or site named "Mana Ooru" (such as manaooru.co.in), and it is not a government site.`,
      `${SITE_DOMAIN} ఒక స్వతంత్ర సైట్. "మన ఊరు" పేరుతో ఉన్న ఇతర యాప్‌లు లేదా సైట్‌లతో (ఉదా. manaooru.co.in) దీనికి సంబంధం లేదు, ఇది ప్రభుత్వ సైట్ కాదు.`);
  // Google used to quote this under every result instead of what the page is about.
  return <div data-nosnippet=""><p className={className}>{text}</p></div>;
}
