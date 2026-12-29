import { useEffect, useState } from "react";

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
