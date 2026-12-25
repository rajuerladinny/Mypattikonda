import { IN_APP } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, request } from "../api";
import { setConsent, useConsent } from "../ads";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";

const UPDATED = "2026-12-23";

type Retention = { rules: { key: string; days: number; after?: boolean; what_en: string; what_kn: string; what_te: string; why_en: string; why_kn: string; why_te: string }[]; runs_every_hours: number };

export function Privacy() {
  const { t, locale, pick } = useLang();
  useTitle(t("privacy.title"));
  const consent = useConsent();
  const cfg = useQuery({ queryKey: ["site-config"], queryFn: api.siteConfig, staleTime: 30 * 60_000 });
  const google = !!cfg.data?.adsense.enabled;
  // Straight from the server's retention rules (backend/app/retention.py), so this list is what the code does.
  const kept = useQuery({ queryKey: ["privacy-retention"], queryFn: () => request<Retention>("/privacy/retention"), staleTime: 60 * 60_000, retry: false });
  const { lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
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
        "బోర్డు పోస్టుల్లో మీరు చూపించమన్న పేరు, ఫోన్ నంబర్ పోస్ట్ ముగిసే వరకు లేదా మీరు తీసేసే వరకు కనిపిస్తాయి. రక్తదాతల పేర్లు, నంబర్లు ఎన్‌క్రిప్ట్ చేస్తాం, సైట్‌లో ఎప్పుడూ చూపించం; రోగికి మీ గ్రూప్ రక్తం అవసరమైనప్పుడు ఫోన్ చేయడానికి మా వాలంటీర్లు మాత్రమే చూస్తారు. రక్తదాతల పేజీలో ఎప్పుడైనా తొలగించుకోవచ్చు. దుకాణ యజమానుల మార్పులను ఎడిటర్ పరిశీలించాకే ప్రచురిస్తాం. మీరు పోస్టుపై ఫిర్యాదు చేసినప్పుడు, ఒకే వ్యక్తి పదే పదే ఫిర్యాదు చేయకుండా మీ ఇంటర్నెట్ చిరునామా నుంచి తయారైన ఒక కోడ్‌ను మాత్రమే (చిరునామాను కాదు) ఉంచుతాం. పేజీలో ఏదైనా లోపం వస్తే, మీ బ్రౌజర్ ఆ లోపం సందేశాన్ని, పేజీ చిరునామాను మాత్రమే పంపుతుంది; వ్యక్తిగతమైనది ఏదీ కాదు.")} {!IN_APP && <Link to="/blood">{pick("Blood donors", "రక్తదాతలు")}</Link>}</p>
      {IN_APP && <p data-testid="privacy-app">{say("The Android app has no doctors, clinic tokens or blood donors. Those are only on the website, and this policy covers both.", "ఆండ్రాయిడ్ యాప్‌లో వైద్యులు, క్లినిక్ టోకెన్లు, రక్తదాతలు ఉండవు. అవి వెబ్‌సైట్‌లో మాత్రమే ఉంటాయి; ఈ విధానం రెండింటికీ వర్తిస్తుంది.", "ಆಂಡ್ರಾಯ್ಡ್ ಆ್ಯಪ್‌ನಲ್ಲಿ ವೈದ್ಯರು, ಕ್ಲಿನಿಕ್ ಟೋಕನ್, ರಕ್ತದಾನಿಗಳು ಇಲ್ಲ. ಅವು ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಮಾತ್ರ; ಈ ನೀತಿ ಎರಡಕ್ಕೂ ಅನ್ವಯಿಸುತ್ತದೆ.")}</p>}
      <h2 id="kept">{say("Kept for a while, then deleted automatically", "కొంతకాలం ఉంచి, ఆ తర్వాత ఆటోమేటిక్‌గా తొలగిస్తాం", "ಸ್ವಲ್ಪ ಕಾಲ ಇಟ್ಟು, ನಂತರ ತಾನಾಗಿಯೇ ಅಳಿಸಲಾಗುತ್ತದೆ")}</h2>
      <p>{say("Some things you send are only needed for a short time. A clean-up runs on its own every few hours and deletes each of these when its time is up. Nobody has to remember to do it.",
        "మీరు పంపే కొన్ని వివరాలు కొద్దికాలం మాత్రమే అవసరం. ప్రతి కొన్ని గంటలకు ఒకసారి తనంతట తానే నడిచే శుభ్రపరిచే పని, గడువు ముగిసినవాటిని తొలగిస్తుంది. ఎవరూ గుర్తుపెట్టుకోవాల్సిన అవసరం లేదు.",
        "ನೀವು ಕಳುಹಿಸುವ ಕೆಲವು ವಿವರಗಳು ಸ್ವಲ್ಪ ಕಾಲ ಮಾತ್ರ ಬೇಕು. ಕೆಲವು ಗಂಟೆಗಳಿಗೊಮ್ಮೆ ತಾನಾಗಿಯೇ ನಡೆಯುವ ಸ್ವಚ್ಛತಾ ಕೆಲಸ, ಅವಧಿ ಮುಗಿದವನ್ನು ಅಳಿಸುತ್ತದೆ. ಯಾರೂ ನೆನಪಿಟ್ಟುಕೊಳ್ಳಬೇಕಿಲ್ಲ.")}</p>
      {kept.data ? <ul className="kept-list" data-testid="privacy-retention">{kept.data.rules.map((r) => (
        <li key={r.key}><strong>{r.after ? say(`Deleted after ${r.days} days`, `${r.days} రోజుల తర్వాత తొలగింపు`, `${r.days} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ`)
          : say(`Deleted within ${r.days} days`, `${r.days} రోజుల్లో తొలగింపు`, `${r.days} ದಿನಗಳೊಳಗೆ ಅಳಿಸಲಾಗುತ್ತದೆ`)}</strong>
          <span>{say(r.what_en, r.what_te, r.what_kn)}</span>
          <span className="muted">{say(r.why_en, r.why_te, r.why_kn)}</span></li>))}</ul>
        : <p className="small muted">{say("\"I'm here\" readings are deleted once used, and always within 30 days.", "\"నేను ఇక్కడ ఉన్నాను\" సమాచారాన్ని ఉపయోగించిన వెంటనే, ఎలాగైనా 30 రోజుల్లో తొలగిస్తాం.", "\"ನಾನು ಇಲ್ಲಿದ್ದೇನೆ\" ಮಾಹಿತಿಯನ್ನು ಬಳಸಿದ ತಕ್ಷಣ, ಹೇಗಾದರೂ 30 ದಿನಗಳೊಳಗೆ ಅಳಿಸಲಾಗುತ್ತದೆ.")}</p>}
      <p>{say("If you switch low data mode on or off, that choice is kept on your phone and sent with each page you open, so the page comes without photos. We don't store it.",
        "తక్కువ డేటా మోడ్‌ను ఆన్ లేదా ఆఫ్ చేస్తే, ఆ ఎంపిక మీ ఫోన్‌లో ఉంటుంది. మీరు తెరిచే ప్రతి పేజీతో పాటు అది మాకు వస్తుంది, అందుకే పేజీ ఫోటోలు లేకుండా వస్తుంది. మేము దాన్ని దాచుకోము.",
        "ಕಡಿಮೆ ಡೇಟಾ ಮೋಡ್ ಆನ್ ಅಥವಾ ಆಫ್ ಮಾಡಿದರೆ, ಆ ಆಯ್ಕೆ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲಿ ಇರುತ್ತದೆ. ನೀವು ತೆರೆಯುವ ಪ್ರತಿ ಪುಟದೊಂದಿಗೆ ಅದು ನಮಗೆ ಬರುತ್ತದೆ, ಆದ್ದರಿಂದ ಪುಟ ಫೋಟೋಗಳಿಲ್ಲದೆ ಬರುತ್ತದೆ. ನಾವು ಅದನ್ನು ಉಳಿಸಿಕೊಳ್ಳುವುದಿಲ್ಲ.")}</p>
      <p>{say("Your last few searches are kept on your phone, so you can tap them again. We don't get that list, and you can clear it from the search box.",
        "మీ చివరి కొన్ని శోధనలు మళ్ళీ నొక్కడానికి వీలుగా మీ ఫోన్‌లోనే ఉంటాయి. ఆ జాబితా మాకు రాదు. శోధన పెట్టె నుండి దాన్ని తీసేయవచ్చు.",
        "ನಿಮ್ಮ ಕೊನೆಯ ಕೆಲವು ಹುಡುಕಾಟಗಳು ಮತ್ತೆ ಒತ್ತಲು ಅನುಕೂಲವಾಗುವಂತೆ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತವೆ. ಆ ಪಟ್ಟಿ ನಮಗೆ ಬರುವುದಿಲ್ಲ. ಹುಡುಕಾಟ ಪೆಟ್ಟಿಗೆಯಿಂದ ಅದನ್ನು ಅಳಿಸಬಹುದು.")}</p>
      <p>{say("If you hide someone's posts, that list stays on your phone. We don't get it, and they aren't told.",
        "మీరు ఎవరి పోస్టులైనా దాచితే, ఆ జాబితా మీ ఫోన్‌లోనే ఉంటుంది. అది మాకు రాదు, వారికీ తెలియదు.",
        "ನೀವು ಯಾರ ಪೋಸ್ಟ್‌ಗಳನ್ನಾದರೂ ಮರೆಮಾಡಿದರೆ, ಆ ಪಟ್ಟಿ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ. ಅದು ನಮಗೆ ಬರುವುದಿಲ್ಲ, ಅವರಿಗೂ ತಿಳಿಯುವುದಿಲ್ಲ.")}</p>
      <h2>{say("Delete what we keep about you", "మీ గురించి ఉంచినవి తొలగించండి", "ನಿಮ್ಮ ಬಗ್ಗೆ ಇಟ್ಟಿರುವುದನ್ನು ಅಳಿಸಿ")}</h2>
      <p>{say("Remove a post, stop alerts, make this phone forget your location, or ask us to delete everything under your phone number.",
        "పోస్ట్ తీసేయండి, అలర్ట్స్ ఆపండి, ఈ ఫోన్ మీ లొకేషన్ మర్చిపోయేలా చేయండి, లేదా మీ ఫోన్ నంబర్‌పై ఉన్నవన్నీ తొలగించమని అడగండి.",
        "ಪೋಸ್ಟ್ ತೆಗೆದುಹಾಕಿ, ಎಚ್ಚರಿಕೆ ನಿಲ್ಲಿಸಿ, ಈ ಫೋನ್ ನಿಮ್ಮ ಸ್ಥಳ ಮರೆಯುವಂತೆ ಮಾಡಿ, ಅಥವಾ ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆಯ ಅಡಿಯಲ್ಲಿರುವ ಎಲ್ಲವನ್ನೂ ಅಳಿಸಲು ಕೇಳಿ.")}{" "}
        <Link to="/delete-my-data">{say("Delete my data", "నా వివరాలు తొలగించండి", "ನನ್ನ ಮಾಹಿತಿ ಅಳಿಸಿ")}</Link></p>
      <h2>{t("privacy.h5")}</h2><p>{t("privacy.p5")} <Link to="/contact?type=other">{t("nav.contact")}</Link></p>
    </div>
  );
}
