import { Img } from "./lowData";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";

/* The weekly photo contest: the phone's random id (for one vote a week), and the home page card. */

const KEY = "mana-ooru-device";

/** A random id kept on this phone, so it gets one vote a week. Nothing else about the phone is sent. */
export function contestDevice(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(KEY, id); }
    return id;
  } catch {
    return (window as unknown as { __mo_device?: string }).__mo_device ??= crypto.randomUUID();
  }
}

type Theme = { emoji: string; en: string; te: string; kn: string };
type Small = { enabled: boolean; number?: number; theme?: Theme; entries?: unknown[]; winners?: { name: string; src: string }[] };

/** Home page card: this week's theme, and last week's winning photo when there is one. */
export function ContestTeaser() {
  const { lang, pick } = useLang();
  const q = useQuery({ queryKey: ["contest-teaser"], queryFn: () => request<Small>("/contest"), staleTime: 5 * 60_000 });
  const c = q.data;
  if (!c?.enabled || !c.theme) return null;
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const champ = c.winners?.[0];
  return (
    <Link to="/photo-contest" className="pc-teaser">
      {champ ? <Img src={champ.src} alt="" className="pc-teaser-img" loading="lazy" /> : <span aria-hidden="true" className="pc-teaser-icon">📸</span>}
      <span className="pc-teaser-text">
        <span className="pc-teaser-label">{say("Photo contest", "ఫోటో పోటీ", "ಫೋಟೋ ಸ್ಪರ್ಧೆ")} · {say(`week ${c.number}`, `వారం ${c.number}`, `ವಾರ ${c.number}`)}</span>
        <strong>{c.theme.emoji} {say(c.theme.en, c.theme.te, c.theme.kn)}</strong>
        <span className="small">{champ ? say(`🏆 Last week: ${champ.name} · send yours →`, `🏆 గత వారం: ${champ.name} · మీ ఫోటో పంపండి →`, `🏆 ಕಳೆದ ವಾರ: ${champ.name} · ನಿಮ್ಮದು ಕಳುಹಿಸಿ →`)
          : say("Send a photo, vote for your favourite →", "ఫోటో పంపండి, నచ్చినదానికి ఓటు వేయండి →", "ಫೋಟೋ ಕಳುಹಿಸಿ, ಇಷ್ಟವಾದದ್ದಕ್ಕೆ ಮತ ಹಾಕಿ →")}</span>
      </span>
    </Link>);
}
