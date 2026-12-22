import { useEffect, useSyncExternalStore, type ImgHTMLAttributes } from "react";
import { useLocation } from "react-router-dom";
import { useWords } from "./stockText";

/* Low data mode: no photos, map pictures or web fonts, and nothing downloaded in advance. It is on by itself when
   the phone asks to save data (Data Saver) or reports a 2G connection, and anyone can switch it on or off. The
   choice stays on this phone. A cookie carries it to the server too (pages.py), so the page arrives without the
   first photo and the fonts; the server only reads it, never stores it. */

const STORE = "mana-low-data";
type Connection = { saveData?: boolean; effectiveType?: string };

const asked = (() => {
  const c = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { connection?: Connection }).connection;
  return !!c?.saveData || /2g$/.test(c?.effectiveType ?? "");
})();
let choice: string | null = null;
try { choice = localStorage.getItem(STORE); } catch { /* private mode: the phone's own setting decides */ }

const state = { on: choice ? choice === "on" : asked, revealed: null as string | null, waiting: 0 };
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version += 1; listeners.forEach((f) => f()); };
const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version, () => version);

function tellPage() {
  if (typeof document === "undefined") return;
  document.documentElement.toggleAttribute("data-low-data", state.on);
  // "0" also matters: it says no to a phone that asks to save data on every request.
  document.cookie = `low_data=${state.on ? 1 : 0}; path=/; SameSite=Lax; max-age=${state.on || asked ? 31536000 : 0}`;
}
tellPage();

export const lowData = () => state.on;
export function useLowData(): boolean { useStore(); return state.on; }

function setLowData(on: boolean) {
  state.on = on;
  state.revealed = null;
  try { localStorage.setItem(STORE, on ? "on" : "off"); } catch { /* lasts for this visit */ }
  tellPage();
  changed();
}

/** Whether this page may load photos now. While it may not, the bar at the top offers to show them. */
export function usePhotos(needed = true): boolean {
  useStore();
  const { pathname } = useLocation();
  const shown = !state.on || state.revealed === pathname || pathname.startsWith("/admin");
  useEffect(() => {
    if (shown || !needed) return;
    state.waiting += 1; changed();
    return () => { state.waiting -= 1; changed(); };
  }, [shown, needed]);
  return shown;
}

/** An <img> that waits in low data mode. A small box marks where it goes. */
export function Img(props: ImgHTMLAttributes<HTMLImageElement>) {
  const shown = usePhotos();
  if (shown) return <img {...props} />;
  const { alt, className = "", width, height, style } = props;
  return <span className={`photo-off ${className}`} role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}
    style={{ ...(width && height ? { aspectRatio: `${width} / ${height}` } : {}), ...style }}>📷</span>;
}

export function LowDataBar() {
  useStore();
  const { pathname } = useLocation();
  const { w } = useWords();
  if (!state.on || !state.waiting) return null;
  return (
    <div className="low-data-bar" data-testid="low-data-bar">
      <p>{w("Low data mode: photos and map pictures are off.", "తక్కువ డేటా మోడ్: ఫోటోలు, మ్యాప్ చిత్రాలు ఆపి ఉన్నాయి.", "ಕಡಿಮೆ ಡೇಟಾ ಮೋಡ್: ಫೋಟೋ, ನಕ್ಷೆ ಚಿತ್ರಗಳು ಆಫ್ ಆಗಿವೆ.")}</p>
      <button type="button" onClick={() => { state.revealed = pathname; changed(); }}>{w("Show on this page", "ఈ పేజీలో చూపించు", "ಈ ಪುಟದಲ್ಲಿ ತೋರಿಸಿ")}</button>
      <button type="button" onClick={() => setLowData(false)}>{w("Turn off", "మోడ్ ఆపండి", "ಮೋಡ್ ಆಫ್ ಮಾಡಿ")}</button>
    </div>
  );
}

export function LowDataSwitch() {
  const on = useLowData();
  const { w } = useWords();
  return (
    <button type="button" role="switch" aria-checked={on} className="low-data-switch" onClick={() => setLowData(!on)}>
      <span className="low-data-track" aria-hidden="true" />
      <span><b>{w("Low data mode", "తక్కువ డేటా మోడ్", "ಕಡಿಮೆ ಡೇಟಾ ಮೋಡ್")}</b>
        <small>{w("No photos, map pictures or web fonts until you ask", "మీరు అడిగే వరకు ఫోటోలు, మ్యాప్ చిత్రాలు, వెబ్ ఫాంట్‌లు రావు", "ನೀವು ಕೇಳುವವರೆಗೆ ಫೋಟೋ, ನಕ್ಷೆ ಚಿತ್ರ, ವೆಬ್ ಫಾಂಟ್ ಬರುವುದಿಲ್ಲ")}</small></span>
    </button>
  );
}
