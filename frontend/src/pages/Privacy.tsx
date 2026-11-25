import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { setConsent, useConsent } from "../ads";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";

const UPDATED = "2026-11-24";

export function Privacy() {
  const { t, locale, pick } = useLang();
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
      <h2>{pick("Community board, blood donors and shop owners", "కమ్యూనిటీ బోర్డు, రక్తదాతలు, దుకాణ యజమానులు")}</h2>
      <p>{pick("Board posts show the name and phone number you choose to show, until the post expires or you remove it. Blood donors' names and numbers are encrypted, never shown on the site, and seen only by our volunteers to call you when a patient needs your blood group; you can remove yourself any time on the Blood donors page. Shop owners' changes are checked by an editor before they go live. When you report a post, we keep a one-way code made from your internet address (not the address itself) only to stop the same person reporting a post many times. If something on a page breaks, your browser sends us the error message and the page address, nothing personal.",
        "బోర్డు పోస్టుల్లో మీరు చూపించమన్న పేరు, ఫోన్ నంబర్ పోస్ట్ ముగిసే వరకు లేదా మీరు తీసేసే వరకు కనిపిస్తాయి. రక్తదాతల పేర్లు, నంబర్లు ఎన్‌క్రిప్ట్ చేస్తాం, సైట్‌లో ఎప్పుడూ చూపించం; రోగికి మీ గ్రూప్ రక్తం అవసరమైనప్పుడు ఫోన్ చేయడానికి మా వాలంటీర్లు మాత్రమే చూస్తారు. రక్తదాతల పేజీలో ఎప్పుడైనా తొలగించుకోవచ్చు. దుకాణ యజమానుల మార్పులను ఎడిటర్ పరిశీలించాకే ప్రచురిస్తాం. మీరు పోస్టుపై ఫిర్యాదు చేసినప్పుడు, ఒకే వ్యక్తి పదే పదే ఫిర్యాదు చేయకుండా మీ ఇంటర్నెట్ చిరునామా నుంచి తయారైన ఒక కోడ్‌ను మాత్రమే (చిరునామాను కాదు) ఉంచుతాం. పేజీలో ఏదైనా లోపం వస్తే, మీ బ్రౌజర్ ఆ లోపం సందేశాన్ని, పేజీ చిరునామాను మాత్రమే పంపుతుంది; వ్యక్తిగతమైనది ఏదీ కాదు.")} <Link to="/blood">{pick("Blood donors", "రక్తదాతలు")}</Link></p>
      <h2>{t("privacy.h5")}</h2><p>{t("privacy.p5")} <Link to="/contact?type=other">{t("nav.contact")}</Link></p>
    </div>
  );
}
