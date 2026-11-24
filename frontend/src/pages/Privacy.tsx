import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { setConsent, useConsent } from "../ads";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";

const UPDATED = "2026-11-24";

export function Privacy() {
  const { t, locale } = useLang();
  useTitle(t("privacy.title"));
  const consent = useConsent();
  const cfg = useQuery({ queryKey: ["site-config"], queryFn: api.siteConfig, staleTime: 30 * 60_000 });
  const google = !!cfg.data?.adsense.enabled;
  return (
    <div className="wrap article">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("privacy.title")}</nav>
      <h1>{t("privacy.title")}</h1>
      <p className="small muted">{t("privacy.updated", { d: formatDate(UPDATED, locale) })}</p>
      <p>{t("privacy.intro")}</p>
      <h2>{t("privacy.h1")}</h2><p>{t("privacy.p1")}</p>
      <h2>{t("privacy.h2")}</h2><p>{t("privacy.p2")}</p>
      <h2>{t("privacy.h3")}</h2><p>{t("privacy.p3")}</p>
      <h2>{t("privacy.h4")}</h2><p>{t("privacy.p4")}</p>
      {google && (
        <>
          <p>{t("privacy.p4google")}</p>
          <p><strong>{t("privacy.choice", { c: consent === "yes" ? t("privacy.allowed") : consent === "no" ? t("privacy.declined") : t("privacy.unset") })}</strong></p>
          <div className="btn-row">
            <button className="btn" onClick={() => setConsent("yes")} aria-pressed={consent === "yes"}>{t("consent.accept")}</button>
            <button className="btn btn-secondary" onClick={() => { setConsent("no"); if (consent === "yes") window.location.reload(); }} aria-pressed={consent === "no"}>{t("consent.decline")}</button>
          </div>
        </>
      )}
      <h2>{t("alerts.title")}</h2><p>{t("alerts.privacy")} <Link to="/alerts">{t("alerts.short")}</Link></p>
      <h2>{t("privacy.h5")}</h2><p>{t("privacy.p5")} <Link to="/contact?type=other">{t("nav.contact")}</Link></p>
    </div>
  );
}
