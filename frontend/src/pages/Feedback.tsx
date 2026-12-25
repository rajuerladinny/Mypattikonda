/* Share your feedback: an emoji rating, what to add next, an optional note. Only editors read it. */

import { forApp } from "../inApp";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";

const RATINGS: { v: number; icon: string; en: string; te: string }[] = [
  { v: 4, icon: "😍", en: "Love it", te: "చాలా బాగుంది" },
  { v: 3, icon: "🙂", en: "Good", te: "బాగుంది" },
  { v: 2, icon: "😐", en: "Okay", te: "పర్వాలేదు" },
  { v: 1, icon: "🙁", en: "Not good", te: "బాలేదు" },
];

const WANTS = forApp<{ k: string; icon: string; en: string; te: string }>([
  { k: "prices", icon: "🍅", en: "Market prices", te: "మార్కెట్ ధరలు" },
  { k: "doctors", icon: "🩺", en: "Doctors", te: "డాక్టర్లు" },
  { k: "buses", icon: "🚌", en: "Bus timings", te: "బస్సు టైమింగ్స్" },
  { k: "jobs", icon: "💼", en: "Local jobs", te: "స్థానిక ఉద్యోగాలు" },
  { k: "shops", icon: "🏪", en: "More shops", te: "మరిన్ని షాపులు" },
  { k: "news", icon: "📰", en: "Town news", te: "ఊరి వార్తలు" },
  { k: "alerts", icon: "🔔", en: "Alerts", te: "అలర్ట్‌లు" },
  { k: "other", icon: "✨", en: "Something else", te: "ఇంకేదైనా" },
]);

const SENT_KEY = "ptk-feedback-sent";
const wasSent = () => { try { return localStorage.getItem(SENT_KEY) === "1"; } catch { return false; } };

export function FeedbackForm({ compact = false }: { compact?: boolean }) {
  const { pick, lang } = useLang();
  const { pathname } = useLocation();
  const [rating, setRating] = useState<number | null>(null);
  const [wants, setWants] = useState<string[]>([]);
  const [body, setBody] = useState("");
  const [reply, setReply] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [already] = useState(wasSent);
  const m = useMutation({
    mutationFn: () => request("/feedback", { body: { rating, wants, body: body || null, page: pathname.slice(0, 120), name: reply ? name || null : null,
      contact_phone: reply ? phone || null : null, lang: lang === "en" ? "en" : "te", website: website || null } }),
    onSuccess: () => { try { localStorage.setItem(SENT_KEY, "1"); } catch { /* private mode */ } },
  });
  const toggle = (k: string) => setWants((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k]));

  if (m.isSuccess) return (
    <div className="fb-card fb-thanks" role="status">
      <p className="fb-big">🙏</p>
      <p className="fb-title">{pick("Thank you! We read every message.", "ధన్యవాదాలు! ప్రతి సందేశాన్ని మేము చదువుతాం.")}</p>
      <p className="fb-sub">{pick("Tell your friends about Mana Ooru too.", "మన ఊరు గురించి మీ స్నేహితులకు కూడా చెప్పండి.")}</p>
    </div>
  );
  return (
    <div className={`fb-card${compact ? " fb-compact" : ""}`}>
      <p className="fb-title">💬 {pick("How do you like Mana Ooru?", "మన ఊరు మీకు ఎలా ఉంది?")}</p>
      <p className="fb-sub">{already ? pick("Thanks for your earlier feedback! Anything new to tell us?", "మీ అభిప్రాయానికి ధన్యవాదాలు! ఇంకా ఏమైనా చెప్పాలా?")
        : pick("Tap one. It takes ten seconds and helps us improve.", "ఒకటి నొక్కండి. పది సెకన్లు చాలు, మేము మెరుగుపడటానికి సహాయం.")}</p>
      <div className="fb-ratings" role="radiogroup" aria-label={pick("Rating", "రేటింగ్")}>
        {RATINGS.map((r) => (
          <button key={r.v} type="button" role="radio" aria-checked={rating === r.v} className={`fb-rate${rating === r.v ? " is-on" : ""}`} onClick={() => setRating(r.v)}>
            <span aria-hidden="true">{r.icon}</span>{pick(r.en, r.te)}
          </button>))}
      </div>
      {rating !== null && (
        <form className="fb-more" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <p className="fb-q">{rating <= 2 ? pick("Sorry! What should we fix or add?", "క్షమించండి! ఏమి సరిచేయాలి లేదా చేర్చాలి?") : pick("What should we add next?", "తర్వాత ఏమి చేర్చాలి?")} <span className="muted small">{pick("(tap any)", "(ఏవైనా నొక్కండి)")}</span></p>
          <div className="fb-wants">
            {WANTS.map((w) => (
              <button key={w.k} type="button" aria-pressed={wants.includes(w.k)} className="fb-want" onClick={() => toggle(w.k)}>{w.icon} {pick(w.en, w.te)}</button>))}
          </div>
          <label className="fb-label" htmlFor="fb-body">{pick("Anything else? (optional)", "ఇంకా ఏమైనా? (ఐచ్ఛికం)")}</label>
          <textarea id="fb-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={800} rows={3}
            placeholder={pick("e.g. Please add the timings of the Kurnool bus", "ఉదా: కర్నూలు బస్సు టైమింగ్స్ చేర్చండి")} />
          <label className="check fb-reply"><input type="checkbox" checked={reply} onChange={(e) => setReply(e.target.checked)} /> {pick("I'd like a reply", "నాకు సమాధానం కావాలి")}</label>
          {reply && (
            <div className="fb-row">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={pick("Your name", "మీ పేరు")} aria-label={pick("Your name", "మీ పేరు")} />
              <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={pick("Mobile (never shown)", "మొబైల్ (ఎప్పుడూ చూపించం)")} aria-label={pick("Mobile", "మొబైల్")} autoComplete="tel" />
            </div>)}
          <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={website} onChange={(e) => setWebsite(e.target.value)} /></label></div>
          {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
          <button className="btn" disabled={m.isPending}>{pick("Send feedback", "అభిప్రాయం పంపండి")}</button>
          <p className="small muted fb-private">🔒 {pick("Only our editors see this. It is never shown on the site.", "దీన్ని మా ఎడిటర్లు మాత్రమే చూస్తారు. సైట్‌లో ఎప్పుడూ చూపించం.")}</p>
        </form>)}
    </div>
  );
}

export function Feedback() {
  const { pick } = useLang();
  useTitle(pick("Share your feedback", "మీ అభిప్రాయం చెప్పండి"));
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Feedback", "అభిప్రాయం")}</nav>
      <h1>{pick("Share your feedback", "మీ అభిప్రాయం చెప్పండి")}</h1>
      <p className="muted">{pick("Mana Ooru is new and made for {town}. Tell us what works, what doesn't, and what you want next.",
        "మన ఊరు కొత్తది, {townTe} కోసం తయారైంది. ఏది బాగుంది, ఏది బాలేదు, తర్వాత ఏమి కావాలో చెప్పండి.")}</p>
      <FeedbackForm />
      <p className="small muted" style={{ marginTop: 20 }}>{pick("Found wrong information on a page, or a problem in town like a power cut?", "ఏదైనా పేజీలో తప్పు సమాచారం ఉందా, లేదా ఊరిలో కరెంట్ కోత లాంటి సమస్యా?")}
        {" "}<Link to="/report">{pick("Report it here", "ఇక్కడ తెలియజేయండి")}</Link> · <Link to="/contact">{pick("Contact us", "సంప్రదించండి")}</Link></p>
    </div>
  );
}
