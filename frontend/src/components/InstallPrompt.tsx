import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLang } from "../i18n";

/** "Add Pattikonda to your home screen", shown from the second visit, never on editor pages, and not
 *  again for 30 days after "Not now". Android/Chrome gets the real install button; iPhone gets the
 *  Share → Add to Home Screen hint. */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const VISITS = "ptk-visits", SNOOZE = "ptk-install-snooze";
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

export function InstallPrompt() {
  const { pick } = useLang();
  const loc = useLocation();
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (standalone) return;
    const visits = Number(store.get(VISITS) ?? "0") + 1;
    store.set(VISITS, String(visits));
    const snoozed = Number(store.get(SNOOZE) ?? "0") > Date.now();
    if (visits < 2 || snoozed) return;
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); setHidden(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS/.test(navigator.userAgent)) {
      setIos(true);
      setHidden(false);
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || loc.pathname.startsWith("/admin") || loc.pathname.startsWith("/owner") || (!evt && !ios)) return null;
  const snooze = () => { store.set(SNOOZE, String(Date.now() + 30 * 86_400_000)); setHidden(true); };
  return (
    <div className="install-bar" role="region" aria-label={pick("Install the app", "యాప్‌గా పెట్టుకోండి")}>
      <img src="/icons/apple-touch-icon.png" alt="" width={40} height={40} />
      <p>{ios
        ? pick("Add Pattikonda to your home screen: tap Share, then “Add to Home Screen”.", "హోమ్ స్క్రీన్‌పై పెట్టుకోండి: షేర్ నొక్కి, “Add to Home Screen” ఎంచుకోండి.")
        : pick("Open Pattikonda like an app, even with weak signal.", "బలహీన సిగ్నల్‌లో కూడా పత్తికొండను యాప్‌లా తెరవండి.")}</p>
      <div className="btn-row">
        {evt && <button type="button" className="btn btn-small" onClick={async () => { await evt.prompt(); await evt.userChoice.catch(() => undefined); setHidden(true); }}>{pick("Install", "ఇన్‌స్టాల్")}</button>}
        <button type="button" className="btn btn-quiet btn-small" onClick={snooze}>{pick("Not now", "ఇప్పుడు కాదు")}</button>
      </div>
    </div>
  );
}
