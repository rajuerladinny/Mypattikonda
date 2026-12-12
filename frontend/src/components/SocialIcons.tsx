import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { trackShare } from "./shareCount";
import { useLang } from "../i18n";

interface Links { channel_url: string | null; bot_number: string | null; bot_on: boolean; instagram?: string | null; facebook?: string | null }

/** The town's WhatsApp channel, Instagram and Facebook, as set in Admin → WhatsApp. Shared cache with the footer. */
export function useSocialLinks() {
  const d = useQuery({ queryKey: ["wa-links"], staleTime: 3600_000, queryFn: () => request<Links>("/whatsapp/links") }).data;
  const out: { key: "whatsapp" | "instagram" | "facebook"; href: string; en: string; te: string }[] = [];
  if (d?.channel_url) out.push({ key: "whatsapp", href: d.channel_url, en: "WhatsApp channel", te: "వాట్సాప్ ఛానల్" });
  if (d?.instagram) out.push({ key: "instagram", href: `https://www.instagram.com/${d.instagram}/`, en: "Instagram", te: "ఇన్‌స్టాగ్రామ్" });
  if (d?.facebook) out.push({ key: "facebook", href: `https://www.facebook.com/${d.facebook}`, en: "Facebook", te: "ఫేస్‌బుక్" });
  return { data: d, links: out };
}

function Glyph({ name }: { name: "whatsapp" | "instagram" | "facebook" }) {
  if (name === "facebook")
    return (<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor"
      d="M13.6 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.6V21z" /></svg>);
  if (name === "instagram")
    return (<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" /></svg>);
  return (<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" d="M12 3.3a8.7 8.7 0 0 0-7.5 13.1L3.3 20.7l4.4-1.1A8.7 8.7 0 1 0 12 3.3z" />
    <path fill="currentColor" d="M9.1 7.6c.2 0 .4 0 .6.4l.8 1.9c.1.2 0 .4-.1.6l-.6.7c-.1.1-.2.3 0 .5.7 1.2 1.7 2.1 2.9 2.7.2.1.4.1.5-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.4.4 0 .5-.1 1.1-.5 1.5-.5.5-1.3.8-2.1.6-1.6-.4-3.1-1.3-4.3-2.5-1.2-1.2-2-2.6-2.4-4.1-.2-.8.1-1.6.6-2.1.3-.3.7-.5 1.1-.5z" /></svg>);
}

/** Round brand-coloured buttons for the town's WhatsApp channel, Instagram and Facebook. Shows only the ones an
 *  admin has set, and nothing at all until at least one is set, so there is never a dead icon.
 *  "hero": on the green banner with a short label; "menu": in the phone menu; "footer": in the dark footer. */
export function SocialIcons({ variant }: { variant: "hero" | "menu" | "footer" }) {
  const { pick } = useLang();
  const { links } = useSocialLinks();
  if (!links.length) return null;
  const label = pick("Follow us", "మమ్మల్ని ఫాలో అవ్వండి");
  return (
    <div className={`social-row social-${variant}`}>
      {variant !== "footer" && <span className="social-label">{label}</span>}
      <ul className="social-list" aria-label={label}>
        {links.map((l) => (
          <li key={l.key}>
            <a className={`social-btn social-${l.key}`} href={l.href} target="_blank" rel="noopener noreferrer"
              aria-label={pick(l.en, l.te)} title={pick(l.en, l.te)}
              onClick={() => { if (l.key !== "facebook") trackShare(l.key === "whatsapp" ? "channel" : "instagram"); }}>
              <Glyph name={l.key} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
