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
  if (!offline) return null;
  const at = savedAt();
  const when = at ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(at) : null;
  return (
    <div className="offline-banner" role="status">
      <span>{t("offline")}</span>
      {when && (
        <span className="offline-saved">
          {say(`Saved ${when}:`, `${when}న సేవ్ అయ్యాయి:`, `${when}ರಂದು ಉಳಿಸಲಾಗಿದೆ:`)}{" "}
          <Link to="/emergency">🆘 {t("nav.emergency")}</Link>
          <Link to="/buses">🚌 {t("footer.buses")}</Link>
          <Link to="/doctors">🩺 {t("doc.short")}</Link>
          <Link to="/market-prices">📈 {t("footer.prices")}</Link>
        </span>)}
    </div>);
}
