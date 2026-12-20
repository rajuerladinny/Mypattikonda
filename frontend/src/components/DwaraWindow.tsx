import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";

const start = Date.parse("2026-12-20T00:00:00+05:30");
const end = Date.parse("2026-12-30T00:00:00+05:30");

export function useDwaraWindow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (now >= end) return;
    const refresh = () => setNow(Date.now());
    const timer = window.setTimeout(refresh, Math.min((now < start ? start : end) - now, 86400000));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [now]);
  return now >= start && now < end;
}

export function DwaraLink() {
  const { lang } = useLang();
  if (!useDwaraWindow()) return null;
  return <div className="wrap mt-4">
    <Link to="/tirumala" className="flex items-center gap-3 rounded-2xl bg-amber-50 p-4 font-bold text-amber-950 no-underline ring-1 ring-amber-200 hover:bg-amber-100">
      <span aria-hidden="true" className="text-2xl">🛕</span>
      <span>{lang === "te" ? "తిరుమల వైకుంఠ ఏకాదశి · టోకెన్లు, రద్దీ" : lang === "kn" ? "ತಿರುಮಲ ವೈಕುಂಠ ಏಕಾದಶಿ · ಟೋಕನ್ ಮತ್ತು ಜನದಟ್ಟಣೆ" : "Tirumala Vaikunta Ekadasi · Tokens and queues"}</span>
      <span className="ml-auto" aria-hidden="true">→</span>
    </Link>
  </div>;
}
