import { useState, type ReactNode } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { contestDevice } from "./contest";

/** "Is this still right? ✅" — residents confirm old details. Three phones (from two connections)
 *  renew the last-checked date on the server; this phone remembers that it already answered. */
export function StillRight({ path, storeKey, show, question, hint, wrong, compact }: {
  path: string; storeKey: string; show: boolean; question?: string; hint?: string; wrong: ReactNode; compact?: boolean;
}) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const key = `mana-ooru-confirmed:${storeKey}`;
  const [done, setDone] = useState<null | "thanks" | "renewed">(() => { try { return localStorage.getItem(key) ? "thanks" : null; } catch { return null; } });
  if (!show && done !== "renewed") return null;
  if (done) return (
    <p className={`small still-right done${compact ? " compact" : ""}`} role="status">✅ {done === "renewed"
      ? say("Thank you! Enough neighbours confirmed it: marked as checked today.", "ధన్యవాదాలు! సరిపడా మంది ధృవీకరించారు: ఈరోజు సరిచూసినట్లు గుర్తించాం.", "ಧನ್ಯವಾದ! ಸಾಕಷ್ಟು ಜನ ದೃಢಪಡಿಸಿದರು: ಇಂದು ಪರಿಶೀಲಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.")
      : say("Thank you for checking.", "సరిచూసినందుకు ధన్యవాదాలు.", "ಪರಿಶೀಲಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ.")}</p>);
  const yes = async () => {
    try {
      const r = await request<{ renewed: boolean }>(path, { body: { device: contestDevice() } });
      try { localStorage.setItem(key, "1"); } catch { /* private mode */ }
      setDone(r.renewed ? "renewed" : "thanks");
    } catch { setDone("thanks"); }
  };
  return (
    <div className={`still-right${compact ? " compact" : ""}`}>
      <p className="small"><strong>{question ?? say("Is this still right?", "ఇది ఇంకా సరైనదేనా?", "ಇದು ಇನ್ನೂ ಸರಿಯೇ?")}</strong>{hint && <> {hint}</>}</p>
      <div className="btn-row">
        <button type="button" className="btn btn-quiet" onClick={yes}>✅ {say("Yes, still right", "అవును, సరైనదే", "ಹೌದು, ಸರಿಯಿದೆ")}</button>
        {wrong}
      </div>
    </div>);
}

export function ConfirmedByResidents() {
  const { lang, pick } = useLang();
  return <>✅ {lang === "kn" ? "ನಿವಾಸಿಗಳು ದೃಢಪಡಿಸಿದ್ದಾರೆ" : pick("Confirmed by residents", "నివాసితులు ధృవీకరించారు")}</>;
}
