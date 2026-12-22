import { useLang } from "../i18n";
import { trackShare } from "./shareCount";
import { shareLink } from "./shareLink";

// Only a public listing name and link. Never include the visitor's origin or route.
export function ListingShare({ name, path, kn }: { name: string; path: string; kn: boolean }) {
  const { lang } = useLang();
  const message = name + " · Mana Ooru Bengaluru\n" + shareLink(path, lang);
  return <a className="listing-share" data-testid="listing-share" target="_blank" rel="noopener noreferrer"
    aria-label={kn ? name + " ಅನ್ನು WhatsApp ಮೂಲಕ ಹಂಚಿಕೊಳ್ಳಿ" : "Share " + name + " on WhatsApp"}
    href={"https://wa.me/?text=" + encodeURIComponent(message)} onClick={() => trackShare("directory")}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 21l1.4-5a9 9 0 1 1 3.6 3.6L3 21Z"/><path strokeLinecap="round" d="M8 8q1 6 7 8l1-2m-8-6 2-1"/>
    </svg><span>WhatsApp</span>
  </a>;
}
