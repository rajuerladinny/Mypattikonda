import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useLang } from "../i18n";
import { siteUrl } from "../ooru";

/** The address to share for a page of this town: it opens in the language the sender is reading, whatever the other
 *  phone is set to. An English page gets no language, so it opens in the reader's own choice.
 *  `area` is only for a page that shows one area's list, when the sender chose to share that area: never add it
 *  quietly, because it can tell people where the sender lives. */
export function shareLink(path: string, lang: string, area?: string): string {
  if (/^https?:\/\//.test(path)) return path; // a news story on its publisher's site: the address as it is
  const url = new URL(siteUrl(path));
  if (lang !== "en") url.searchParams.set("lang", lang);
  if (area) url.searchParams.set("area", area);
  return url.href;
}

/** The address of the page on screen, without anything typed or chosen on it. */
export function thisPageLink(lang: string): string {
  const url = new URL(window.location.origin + window.location.pathname);
  if (lang !== "en") url.searchParams.set("lang", lang);
  return url.href;
}

const servedLang = typeof document === "undefined" ? "en" : document.documentElement.lang || "en";

/** Browsers share a page's canonical address, which the server wrote for the first page opened. After moving to another
 *  page (or language) here, keep it in step, so "Share" in the browser's menu sends the page on screen. */
export function CanonicalInStep() {
  const { pathname } = useLocation();
  const { lang } = useLang();
  const first = useRef(pathname);
  const moved = useRef(false);
  useEffect(() => {
    if (pathname !== first.current || lang !== servedLang) moved.current = true;
    if (!moved.current) return; // exactly as the server sent it, which is what search engines read
    const href = thisPageLink(lang);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", href);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", href);
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((l) => l.remove()); // the first page's
  }, [pathname, lang]);
  return null;
}
