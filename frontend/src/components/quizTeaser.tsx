import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

/* Home page nudge for the weekly town quiz, shown only until this phone has played this week's quiz. */

export function QuizTeaser() {
  const { lang, pick } = useLang();
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["quiz"], queryFn: () => request<{ enabled: boolean; week?: string; number?: number }>("/games/quiz"), staleTime: 5 * 60_000 });
  const d = q.data;
  if (!d?.enabled || !d.week) return null;
  try {
    const s = JSON.parse(localStorage.getItem(`mana-ooru-quiz:${town.slug}`) ?? "null") as { week?: string } | null;
    if (s?.week === d.week) return null;
  } catch { /* private mode: show it */ }
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  return (
    <Link to="/quiz" className="qz-teaser">
      <span aria-hidden="true" className="qz-teaser-icon">🧠</span>
      <span><strong>{say(`Town quiz #${d.number} is live`, `ఊరి క్విజ్ #${d.number} వచ్చేసింది`, `ಊರಿನ ಕ್ವಿಜ್ #${d.number} ಬಂದಿದೆ`)}</strong>
        <span className="qz-teaser-sub">{say("5 questions · how well do you know our town?", "5 ప్రశ్నలు · మన ఊరు మీకెంత తెలుసు?", "5 ಪ್ರಶ್ನೆ · ನಮ್ಮ ಊರು ನಿಮಗೆಷ್ಟು ಗೊತ್ತು?")}</span></span>
      <span aria-hidden="true">→</span>
    </Link>);
}
