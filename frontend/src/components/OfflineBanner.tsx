import { useEffect, useState } from "react";
import { useLang } from "../i18n";

export function OfflineBanner() {
  const { t } = useLang();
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
  return <div className="offline-banner" role="status">{t("offline")}</div>;
}
