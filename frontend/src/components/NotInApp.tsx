import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useTitle } from "../util";

/** In the Android app, instead of a health page an old link opens (see inApp.ts). */
export function NotInApp() {
  const { pick, lang } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const title = say("This page isn't part of the app", "ఈ పేజీ యాప్‌లో లేదు", "ಈ ಪುಟ ಆ್ಯಪ್‌ನಲ್ಲಿ ಇಲ್ಲ");
  useTitle(title);
  return (
    <div className="wrap" style={{ paddingTop: 48, maxWidth: 720 }} data-testid="not-in-app">
      <h1>{title}</h1>
      <p>{say("In an emergency, call 112 or 108.", "అత్యవసరమైతే 112 లేదా 108కి ఫోన్ చేయండి.", "ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ 112 ಅಥವಾ 108ಕ್ಕೆ ಕರೆ ಮಾಡಿ.")}</p>
      <p className="btn-row"><Link className="btn" to="/">{say("Home", "హోమ్", "ಮುಖಪುಟ")}</Link>
        <Link className="btn btn-secondary" to="/emergency">{say("Emergency numbers", "అత్యవసర నంబర్లు", "ತುರ್ತು ಸಂಖ್ಯೆಗಳು")}</Link></p>
    </div>
  );
}
