/** Ad consent (stored on this device only) and the Google AdSense loader. */
import { useEffect, useState } from "react";

export type Consent = "yes" | "no" | null;
const KEY = "ptk-ads-consent";
const EVENT = "ptk-consent-change";

export function getConsent(): Consent {
  try {
    const v = localStorage.getItem(KEY);
    return v === "yes" || v === "no" ? v : null;
  } catch {
    return null;
  }
}

export function setConsent(v: Consent) {
  try {
    if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY);
  } catch { /* storage unavailable: choice lasts for this page only */ }
  window.dispatchEvent(new Event(EVENT));
}

export function useConsent(): Consent {
  const [c, setC] = useState<Consent>(getConsent);
  useEffect(() => {
    const on = () => setC(getConsent());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return c;
}

let loaded = false;
export function loadAdSense(client: string) {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const s = document.createElement("script");
  s.async = true;
  s.crossOrigin = "anonymous";
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(s);
}
