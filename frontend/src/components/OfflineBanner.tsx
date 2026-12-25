import { IN_APP } from "../inApp";
import { useOldestSaved } from "./savedCopy";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { savedAt } from "./offlineReady";

/** Shown with no signal: what is saved on this phone, and when it was saved. */
export function OfflineBanner() {
  const { t, lang, pick, locale } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const [offline, setOffline] = useState(typeof navigator !== "undefined" && !navigator.onLine);
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  const oldest = useOldestSaved();
  const time = (at: number) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(at);
  const age = oldest === null ? null : oldest === 0
    ? say("Some of this page is a saved copy and may be old.", "ఈ పేజీలో కొంత సమాచారం ముందు సేవ్ అయినది, పాతది కావచ్చు.", "ಈ ಪುಟದ ಕೆಲವು ಮಾಹಿತಿ ಮೊದಲೇ ಉಳಿಸಿದ್ದು, ಹಳೆಯದಿರಬಹುದು.")
    : say(`Some of this page was saved on ${time(oldest)} and may have changed.`, `ఈ పేజీలో కొంత సమాచారం ${time(oldest)}న సేవ్ అయినది; ఇప్పుడు మారి ఉండవచ్చు.`, `ಈ ಪುಟದ ಕೆಲವು ಮಾಹಿತಿ ${time(oldest)}ರಂದು ಉಳಿಸಿದ್ದು; ಈಗ ಬದಲಾಗಿರಬಹುದು.`);
  if (!offline) return age && <div className="offline-banner" role="status" data-testid="saved-copy"><span>{say("Weak signal.", "సిగ్నల్ బలహీనంగా ఉంది.", "ಸಿಗ್ನಲ್ ದುರ್ಬಲವಾಗಿದೆ.")} {age}</span></div>;
  const at = savedAt();
  const when = at ? time(at) : null;
  return (
    <div className="offline-banner" role="status">
      <span>{t("offline")}</span>
      {age && <span data-testid="saved-copy">{age}</span>}
      {when && (
        <span className="offline-saved">
          {say(`Saved ${when}:`, `${when}న సేవ్ అయ్యాయి:`, `${when}ರಂದು ಉಳಿಸಲಾಗಿದೆ:`)}{" "}
          <Link to="/emergency">🆘 {t("nav.emergency")}</Link>
          <Link to="/buses">🚌 {t("footer.buses")}</Link>
          {!IN_APP && <Link to="/doctors">🩺 {t("doc.short")}</Link>}
          <Link to="/market-prices">📈 {t("footer.prices")}</Link>
        </span>)}
    </div>);
}
