import { RemindMe } from "../components/remind";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TownLeague } from "../components/league";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { trackShare } from "../components/shareCount";
import { shareLink } from "../components/shareLink";

/* The weekly town quiz: five questions made from the site's own checked information (prices, buses,
   holidays, history, places), the same for everyone, new every Monday. Each answer links to its page. */

type Opt = { en: string; te: string };
type Question = { kind: string; en: string; te: string; options: Opt[]; answer: number; link: string };
type Stats = { players: number; average: number | null; better_than_pct?: number };
interface Quiz { enabled: true; week: string; number: number; next: string; questions: Question[]; stats: Stats }
type Saved = { week: string; picks: number[]; seconds: number; stats?: Stats };

export const QUIZ_KEY = "mana-ooru-quiz";
export function playedThisWeek(slug: string, week: string): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(`${QUIZ_KEY}:${slug}`) ?? "null") as Saved | null;
    return s && s.week === week ? s : null;
  } catch { return null; }
}

/** Every week's score on this phone, for the badges page. */
function recordQuiz(slug: string, week: string, score: number) {
  try {
    const key = `${QUIZ_KEY}-history:${slug}`;
    const all = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, number>;
    if (all[week] == null) { all[week] = score; localStorage.setItem(key, JSON.stringify(all)); }
  } catch { /* private mode */ }
}

const ICON: Record<string, string> = { "price-high": "💰", "price-up": "📈", "bus-first": "🚌", train: "🚆", holiday: "🎉", history: "📜", "place-kind": "📍", "place-name": "🔤" };

export function Quiz() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  useTitle(say("Town quiz", "ఊరి క్విజ్", "ಊರಿನ ಕ್ವಿಜ್"));
  const q = useQuery({ queryKey: ["quiz"], queryFn: () => request<Quiz | { enabled: false }>("/games/quiz") });
  const [step, setStep] = useState(-1); // -1 intro, 0..4 questions, 5 done
  const [picks, setPicks] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const started = useRef(0);
  const qc = useQueryClient();
  const result = useMutation({
    mutationFn: (b: { week: string; score: number; seconds: number }) => request<Stats>("/games/quiz/result", { body: b }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["league"] }),
  });
  const data = q.data && q.data.enabled ? q.data : null;
  useEffect(() => { if (data) setSaved(playedThisWeek(town.slug, data.week)); }, [data, town.slug]);

  if (!q.data) return <div className="wrap" style={{ paddingTop: 40 }}><h1>🧠 {say("Town quiz", "ఊరి క్విజ్", "ಊರಿನ ಕ್ವಿಜ್")}</h1><p className="muted">…</p></div>;
  if (!data) return <div className="wrap" style={{ paddingTop: 40 }}><h1>🧠 {say("Town quiz", "ఊరి క్విజ్", "ಊರಿನ ಕ್ವಿಜ್")}</h1><p>{say("There is no quiz in this town yet.", "ఈ ఊరిలో ఇంకా క్విజ్ లేదు.", "ಈ ಊರಿನಲ್ಲಿ ಇನ್ನೂ ಕ್ವಿಜ್ ಇಲ್ಲ.")}</p></div>;
  const qs = data.questions;
  const text = (o: Opt) => (lang === "kn" ? o.en : pick(o.en, o.te));
  const name = lang === "kn" ? town.name_en : pick(town.name_en, town.name_te);

  const finish = (all: number[]) => {
    const seconds = Math.max(1, Math.round((Date.now() - started.current) / 1000));
    const score = all.filter((p, i) => p === qs[i].answer).length;
    const s: Saved = { week: data.week, picks: all, seconds };
    recordQuiz(town.slug, data.week, score);
    result.mutate({ week: data.week, score, seconds }, {
      onSuccess: (stats) => {
        const full = { ...s, stats };
        try { localStorage.setItem(`${QUIZ_KEY}:${town.slug}`, JSON.stringify(full)); } catch { /* private mode */ }
        setSaved(full);
      },
    });
    try { localStorage.setItem(`${QUIZ_KEY}:${town.slug}`, JSON.stringify(s)); } catch { /* private mode */ }
    setSaved(s);
    setStep(qs.length);
  };

  const answer = (i: number) => {
    if (chosen !== null) return;
    setChosen(i);
  };
  const next = () => {
    const all = [...picks, chosen!];
    setPicks(all);
    setChosen(null);
    if (all.length === qs.length) finish(all); else setStep(all.length);
  };

  // ----- results (also when coming back later in the week) -----
  if (saved && (step === -1 || step === qs.length)) {
    const score = saved.picks.filter((p, i) => p === qs[i]?.answer).length;
    const grid = saved.picks.map((p, i) => (p === qs[i]?.answer ? "🟩" : "🟥")).join("");
    const stats = result.data ?? saved.stats;
    const url = shareLink("/quiz", lang);
    const share = `🧠 ${name} quiz #${data.number}\n${grid} ${score}/${qs.length} · ${saved.seconds}s\n${say("How well do you know our town?", "మన ఊరు మీకెంత తెలుసు?", "ನಮ್ಮ ಊರು ನಿಮಗೆಷ್ಟು ಗೊತ್ತು?")} ${url}`;
    const days = Math.max(0, Math.ceil((new Date(`${data.next}T00:00:00+05:30`).getTime() - Date.now()) / 86_400_000));
    return (
      <div className="wrap qz">
        <section className="qz-card qz-done">
          <h1 className="qz-kicker">🧠 {say(`Town quiz #${data.number}`, `ఊరి క్విజ్ #${data.number}`, `ಊರಿನ ಕ್ವಿಜ್ #${data.number}`)}</h1>
          <p className="qz-score">{score}<span>/{qs.length}</span></p>
          <p className="qz-grid" aria-label={`${score} of ${qs.length}`}>{grid}</p>
          <p className="qz-verdict">{score === qs.length ? say("Perfect! You know this town inside out 🔥", "పర్ఫెక్ట్! మన ఊరు మీకు పూర్తిగా తెలుసు 🔥", "ಪರ್ಫೆಕ್ಟ್! ನಮ್ಮ ಊರು ನಿಮಗೆ ಪೂರ್ತಿ ಗೊತ್ತು 🔥")
            : score >= 3 ? say("Nice! A true local 💪", "బాగుంది! నిజమైన స్థానికులు 💪", "ಚೆನ್ನಾಗಿದೆ! ನಿಜವಾದ ಸ್ಥಳೀಯರು 💪")
              : say("Good try! The answers below will help next week 📚", "మంచి ప్రయత్నం! కింది జవాబులు వచ్చే వారం సహాయపడతాయి 📚", "ಒಳ್ಳೆಯ ಪ್ರಯತ್ನ! ಕೆಳಗಿನ ಉತ್ತರಗಳು ಮುಂದಿನ ವಾರ ಸಹಾಯ ಮಾಡುತ್ತವೆ 📚")}</p>
          {stats && stats.players > 1 && (
            <p className="qz-stats">👥 {say(`${stats.players} played this week`, `ఈ వారం ${stats.players} మంది ఆడారు`, `ಈ ವಾರ ${stats.players} ಜನ ಆಡಿದ್ದಾರೆ`)}
              {stats.better_than_pct != null && <> · 🏅 {say(`better than ${stats.better_than_pct}% of the town`, `ఊరిలో ${stats.better_than_pct}% కంటే మెరుగు`, `ಊರಿನ ${stats.better_than_pct}% ಗಿಂತ ಉತ್ತಮ`)}</>}</p>)}
          <div className="btn-row" style={{ justifyContent: "center" }}>
            <button type="button" className="btn qz-share" onClick={() => {
              trackShare("quiz");
              if (navigator.share) navigator.share({ text: share }).catch(() => {});
              else window.open(`https://wa.me/?text=${encodeURIComponent(share)}`, "_blank", "noopener");
            }}>📤 {say("Challenge your friends", "స్నేహితులకు సవాలు", "ಸ್ನೇಹಿತರಿಗೆ ಸವಾಲು")}</button>
            <Link className="btn btn-quiet" to="/me">🏅 {say("My badges", "నా బ్యాడ్జ్‌లు", "ನನ್ನ ಬ್ಯಾಡ್ಜ್‌ಗಳು")}</Link>
          </div>
          <p className="small" style={{ opacity: 0.85 }}>⏳ {say(`New questions in ${days} day${days === 1 ? "" : "s"} (Monday)`, `${days} రోజుల్లో కొత్త ప్రశ్నలు (సోమవారం)`, `${days} ದಿನಗಳಲ್ಲಿ ಹೊಸ ಪ್ರಶ್ನೆಗಳು (ಸೋಮವಾರ)`)}</p>
          <RemindMe className="on-dark" />
          <TownLeague dark />
        </section>
        <h2>{say("The answers", "జవాబులు", "ಉತ್ತರಗಳು")}</h2>
        <ol className="qz-review">
          {qs.map((x, i) => (
            <li key={i} className={saved.picks[i] === x.answer ? "ok" : "no"}>
              <p className="qz-q">{ICON[x.kind] ?? "❓"} {lang === "kn" ? x.en : pick(x.en, x.te)}</p>
              <p>✅ <strong>{text(x.options[x.answer])}</strong>
                {saved.picks[i] !== x.answer && saved.picks[i] != null && <span className="muted"> · {say("you said", "మీ జవాబు", "ನಿಮ್ಮ ಉತ್ತರ")} {text(x.options[saved.picks[i]])}</span>}</p>
              <Link to={x.link} className="small">{say("See it on the site →", "సైట్‌లో చూడండి →", "ಸೈಟ್‌ನಲ್ಲಿ ನೋಡಿ →")}</Link>
            </li>))}
        </ol>
      </div>);
  }

  // ----- intro -----
  if (step === -1) {
    return (
      <div className="wrap qz">
        <section className="qz-card qz-intro">
          <span aria-hidden="true" className="qz-big">🧠</span>
          <p className="qz-kicker">{say(`Town quiz #${data.number} · new every Monday`, `ఊరి క్విజ్ #${data.number} · ప్రతి సోమవారం కొత్తది`, `ಊರಿನ ಕ್ವಿಜ್ #${data.number} · ಪ್ರತಿ ಸೋಮವಾರ ಹೊಸದು`)}</p>
          <h1>{say(`How well do you know ${name}?`, `${name} మీకెంత తెలుసు?`, `${name} ನಿಮಗೆಷ್ಟು ಗೊತ್ತು?`)}</h1>
          <p>{say("5 questions about this week's prices, buses, holidays and places. Same questions for the whole town. Fast and right beats slow!",
            "ఈ వారం ధరలు, బస్సులు, సెలవులు, ప్రదేశాల గురించి 5 ప్రశ్నలు. ఊరంతటికీ అవే ప్రశ్నలు. వేగంగా, సరిగ్గా చెప్పినవారే గెలుస్తారు!",
            "ಈ ವಾರದ ಬೆಲೆ, ಬಸ್, ರಜೆ, ಸ್ಥಳಗಳ ಬಗ್ಗೆ 5 ಪ್ರಶ್ನೆಗಳು. ಊರಿನ ಎಲ್ಲರಿಗೂ ಅದೇ ಪ್ರಶ್ನೆಗಳು. ವೇಗವಾಗಿ, ಸರಿಯಾಗಿ ಹೇಳಿದವರು ಗೆಲ್ಲುತ್ತಾರೆ!")}</p>
          {data.stats.players > 0 && <p className="qz-stats">👥 {say(`${data.stats.players} already played · average ${data.stats.average}/5`, `ఇప్పటికే ${data.stats.players} మంది ఆడారు · సగటు ${data.stats.average}/5`, `ಈಗಾಗಲೇ ${data.stats.players} ಜನ ಆಡಿದ್ದಾರೆ · ಸರಾಸರಿ ${data.stats.average}/5`)}</p>}
          <button type="button" className="btn qz-start" onClick={() => { started.current = Date.now(); setStep(0); }}>{say("Start", "మొదలుపెట్టండి", "ಆರಂಭಿಸಿ")} ⚡</button>
        </section>
      </div>);
  }

  // ----- a question -----
  const x = qs[step];
  return (
    <div className="wrap qz">
      <section className="qz-card">
        <div className="qz-progress" aria-hidden="true">{qs.map((_, i) => <span key={i} className={i < step ? (picks[i] === qs[i].answer ? "ok" : "no") : i === step ? "now" : ""} />)}</div>
        <p className="qz-kicker">{say(`Question ${step + 1} of ${qs.length}`, `ప్రశ్న ${step + 1} / ${qs.length}`, `ಪ್ರಶ್ನೆ ${step + 1} / ${qs.length}`)}</p>
        <h1 className="qz-question"><span aria-hidden="true">{ICON[x.kind] ?? "❓"}</span> {lang === "kn" ? x.en : pick(x.en, x.te)}</h1>
        <div className="qz-options">
          {x.options.map((o, i) => {
            const state = chosen === null ? "" : i === x.answer ? " right" : i === chosen ? " wrong" : " dim";
            return <button key={i} type="button" className={`qz-option${state}`} onClick={() => answer(i)} disabled={chosen !== null}>
              <span className="qz-letter">{"ABCD"[i]}</span>{text(o)}</button>;
          })}
        </div>
        {chosen !== null && (
          <div className="qz-feedback" role="status">
            <strong>{chosen === x.answer ? say("✅ Correct!", "✅ సరైనది!", "✅ ಸರಿ!") : say("❌ Not quite", "❌ కాదు", "❌ ಅಲ್ಲ")}</strong>
            <button type="button" className="btn qz-next" onClick={next}>{step + 1 === qs.length ? say("See my score", "నా స్కోరు చూడండి", "ನನ್ನ ಸ್ಕೋರ್ ನೋಡಿ") : say("Next", "తర్వాత", "ಮುಂದೆ")} →</button>
          </div>)}
      </section>
    </div>);
}
