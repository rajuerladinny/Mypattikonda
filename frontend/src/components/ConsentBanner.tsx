import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import { setConsent, useConsent } from "../ads";
import { useLang } from "../i18n";

/** Asks once for permission to load Google ads. Shown only when AdSense is switched on. */
export function ConsentBanner() {
  const { t } = useLang();
  const consent = useConsent();
  const { pathname } = useLocation();
  const cfg = useQuery({ queryKey: ["site-config"], queryFn: api.siteConfig, staleTime: 30 * 60_000 });
  if (!cfg.data?.adsense.enabled || consent !== null || pathname.startsWith("/admin")) return null;
  return (
    <div className="consent-bar" role="region" aria-label={t("consent.more")}>
      <div className="wrap consent-inner">
        <p>{t("consent.text")} <Link to="/privacy">{t("consent.more")}</Link></p>
        <div className="btn-row">
          <button className="btn" onClick={() => setConsent("yes")}>{t("consent.accept")}</button>
          <button className="btn btn-secondary" onClick={() => setConsent("no")}>{t("consent.decline")}</button>
        </div>
      </div>
    </div>
  );
}
