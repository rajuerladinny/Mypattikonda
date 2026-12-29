import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { StoryButton } from "./StoryCard";

/* Two home-page cards that run by themselves: the next festival's countdown (from published festival
   events and the state's holiday list) and the scam alert of the week (turns over each Monday). */

interface Coming {
  kind: "event" | "holiday"; id: number; title_en: string; title_te: string | null; day: string; ends: string;
  days_left: number; live: boolean; venue: string | null; time: string | null;
}

/** The coming festivals and holidays, nearest first; one that is over leaves by itself. */
export const useCountdown = () => useQuery({ queryKey: ["countdown"], staleTime: 600_000, queryFn: () => request<Coming[]>("/countdown") });

export function FestivalCountdown() {
  const { lang, pick, locale } = useLang();
  const q = useCountdown();
  const next = q.data?.[0];
  if (!next) return null;
  const name = (c: Coming) => (lang === "en" ? c.title_en : c.title_te || c.title_en);
  const date = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  const when = (c: Coming, te: boolean) => {
    const say = (en: string, tel: string, kn: string) => (te ? tel : lang === "kn" ? kn : en);
    if (c.live) return say("Happening now", "ఇప్పుడు జరుగుతోంది", "ಈಗ ನಡೆಯುತ್ತಿದೆ");
    if (c.days_left === 0) return say("Today", "ఈరోజే", "ಇಂದು");
    if (c.days_left === 1) return say("Tomorrow", "రేపే", "ನಾಳೆ");
    return say(`In ${c.days_left} days`, `ఇంకా ${c.days_left} రోజులు`, `ಇನ್ನು ${c.days_left} ದಿನ`);
  };
  const te = lang === "te";
  return (
    <section className={`countdown${next.live ? " is-live" : ""}`} aria-labelledby="cd-h">
      <p className="countdown-eyebrow">🎉 {pick("Festival countdown", "పండుగ కౌంట్‌డౌన్")}</p>
      <h2 id="cd-h" className="countdown-title">{name(next)}</h2>
      <p className="countdown-big">{when(next, te)}</p>
      <p className="small countdown-when">{date(next.day)}{next.ends !== next.day && ` – ${date(next.ends)}`}{next.time && ` · ${next.time}`}{next.venue && ` · ${next.venue}`}</p>
      {next.live ? (
        <Link className="btn btn-small" to="/share-photos">📷 {pick("Share your photos", "మీ ఫోటోలు పంపండి")}</Link>
      ) : (
        <StoryButton small file="countdown" make={(t) => ({
          eyebrow: t ? "పండుగ కౌంట్‌డౌన్" : "Festival countdown",
          title: t ? (next.title_te || next.title_en) : next.title_en,
          big: when(next, t),
          lines: [new Date(`${next.day}T00:00:00`).toLocaleDateString(t ? "te-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" }), ...(next.venue ? [next.venue] : [])],
          path: next.kind === "event" ? "/events" : "/holidays",
        })} />
      )}
      {q.data!.length > 1 && (
        <ul className="countdown-more small">
          {q.data!.slice(1).map((c) => <li key={`${c.kind}-${c.id}`}><strong>{name(c)}</strong> · {when(c, te)}</li>)}
        </ul>)}
      <p className="small" style={{ margin: "8px 0 0" }}>
        <Link to="/local-news/post?c=heritage">🪔 {pick("Know how it's celebrated here? Tell the town's story", "ఇక్కడ ఎలా జరుపుకుంటారో తెలుసా? ఊరి కథ చెప్పండి")} →</Link>
      </p>
    </section>
  );
}

interface Alert {
  key: string; icon: string; more: string;
  title_en: string; title_te: string; title_kn: string; body_en: string; body_te: string; body_kn: string;
  help_en: string; help_te: string; help_kn: string;
}

export function ScamAlert() {
  const { lang, pick } = useLang();
  const a = useQuery({ queryKey: ["scam-alert"], staleTime: 3600_000, queryFn: () => request<Alert>("/scam-alert") }).data;
  if (!a) return null;
  const l = lang === "kn" ? "kn" : lang === "te" ? "te" : "en";
  return (
    <section className="scam-alert" aria-labelledby="scam-h">
      <p className="scam-eyebrow">⚠️ {lang === "kn" ? "ಈ ವಾರದ ಮೋಸ ಎಚ್ಚರಿಕೆ" : pick("Scam alert of the week", "ఈ వారం మోసం హెచ్చరిక")}</p>
      <h2 id="scam-h" className="scam-title"><span aria-hidden="true">{a.icon}</span> {a[`title_${l}`]}</h2>
      <p className="scam-body">{a[`body_${l}`]}</p>
      <p className="small scam-help">📞 {a[`help_${l}`]}</p>
      <Link className="small" to={a.more}>{lang === "kn" ? "ಇನ್ನಷ್ಟು ತಿಳಿಯಿರಿ" : pick("Learn more", "మరింత తెలుసుకోండి")} →</Link>
    </section>
  );
}
