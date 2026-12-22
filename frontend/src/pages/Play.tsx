import { RemindMe } from "../components/remind";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TownLeague } from "../components/league";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { pickT, type T3 } from "../components/Deadline";
import { loadEngine, type Engine, type Puzzle } from "../components/padham";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { useTitle } from "../util";
import { trackShare } from "../components/shareCount";
import { shareLink } from "../components/shareLink";

/* Padham (పదం / ಪದ): one word a day for the whole town. An emoji clue, the word's letters shuffled with a
   few decoys: tap them in order before the clock runs away. Stars for fewer hints, a streak for coming
   back every day, a card to share on WhatsApp, and how you did against the rest of the town. Practice
   rounds after the daily one. The letters, shuffling and answer check run on the phone (Rust, wasm/game);
   only an anonymous time is sent, to count the town's players. */

type Word = { text: string; emoji: string; meaning_en: string; category: string };
type Stats = { players: number; median_seconds: number | null; faster_than_pct?: number };
type Game = { enabled: false } | {
  enabled: true; lang: "te" | "kn" | "en"; day: string; number: number; word: Word;
  categories: Record<string, { en: string; local: string }>; stats: Stats; practice: Word[];
};
type Done = { seconds: number; hints: number; misses: number; grid: string };
type Saved = { days: Record<string, Done & { stats?: Stats }>; streak: number; best: number; last: string | null };

const DECOYS = 2;
const MAX_HINTS = 2;
const storeKey = (slug: string) => `mana-ooru-padham:${slug}`;
const LATIN_KEY = "mana-ooru-padham-latin";

function load(slug: string): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey(slug)) ?? "null");
    if (s && typeof s === "object" && s.days) return s as Saved;
  } catch { /* private window */ }
  return { days: {}, streak: 0, best: 0, last: null };
}
function save(slug: string, s: Saved) {
  try { localStorage.setItem(storeKey(slug), JSON.stringify(s)); } catch { /* private window */ }
}
const dayBefore = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const stars = (hints: number) => "⭐".repeat(Math.max(1, 3 - hints));

/** Time left until midnight in India, when the next word drops. */
function useCountdown() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ist = now + 5.5 * 3_600_000;
  const left = Math.floor((86_400_000 - (ist % 86_400_000)) / 1000);
  return `${Math.floor(left / 3600)}:${String(Math.floor(left / 60) % 60).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 36 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.6, dur: 1.6 + Math.random() * 1.2,
    color: ["#ff4d8d", "#ffd23f", "#3bceac", "#7b61ff", "#ff8c42"][i % 5], rot: Math.random() * 360,
  })), []);
  return (
    <div className="pd-confetti" aria-hidden="true">
      {bits.map((b, i) => <span key={i} style={{ left: `${b.left}%`, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, transform: `rotate(${b.rot}deg)` }} />)}
    </div>);
}

/** One round: the daily word or a practice word. */
function Round({ engine, word, seed, others, latin, category, T, onDone }: {
  engine: Engine; word: Word; seed: string; others: string[]; latin: boolean; category: string;
  T: (x: T3) => string; onDone: (d: Done) => void;
}) {
  const puzzle: Puzzle = useMemo(() => engine.puzzle(word.text, seed, others, DECOYS), [engine, word.text, seed, others]);
  const answer = useMemo(() => puzzle.tiles.filter((t) => t.at !== null).sort((a, b) => a.at! - b.at!).map((t) => t.text), [puzzle]);
  const [order, setOrder] = useState(() => puzzle.tiles.map((_, i) => i)); // display order of the tray
  const [slots, setSlots] = useState<(number | null)[]>(() => answer.map(() => null));
  const [locked, setLocked] = useState<boolean[]>(() => answer.map(() => false));
  const [hints, setHints] = useState(0);
  const [misses, setMisses] = useState(0);
  const [shake, setShake] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [start] = useState(() => Date.now());
  const [secs, setSecs] = useState(0);
  const finished = useRef(false);
  useEffect(() => { const t = setInterval(() => setSecs(Math.floor((Date.now() - start) / 1000)), 250); return () => clearInterval(t); }, [start]);

  const finish = (lockedNow: boolean[], h: number) => {
    if (finished.current) return;
    finished.current = true;
    navigator.vibrate?.(40);
    onDone({ seconds: Math.max(1, Math.round((Date.now() - start) / 1000)), hints: h, misses,
             grid: lockedNow.map((l) => (l ? "🟨" : "🟩")).join("") });
  };
  const evaluate = (next: (number | null)[]) => {
    if (next.some((s) => s === null)) return;
    if (next.every((s, k) => puzzle.tiles[s!].text === answer[k])) { finish(locked, hints); return; }
    setMisses((m) => m + 1);
    setShake(true);
    setTimeout(() => { setShake(false); setSlots((cur) => cur.map((s, k) => (locked[k] ? s : null))); }, 550);
  };
  const tapTile = (i: number) => {
    if (slots.includes(i) || finished.current) return;
    const k = slots.indexOf(null);
    if (k < 0) return;
    const next = slots.slice(); next[k] = i;
    setSlots(next);
    evaluate(next);
  };
  const tapSlot = (k: number) => { if (!locked[k] && slots[k] !== null) setSlots(slots.map((s, j) => (j === k ? null : s))); };
  const hint = () => {
    if (hints >= Math.min(MAX_HINTS, answer.length - 1)) return;
    const k = answer.findIndex((a, j) => !locked[j] && (slots[j] === null || puzzle.tiles[slots[j]!].text !== a));
    if (k < 0) return;
    const tile = puzzle.tiles.findIndex((t, i) => t.text === answer[k] && !slots.some((s, j) => s === i && locked[j]));
    const next = slots.map((s, j) => (locked[j] ? s : null));
    next[k] = tile;
    const nextLocked = locked.slice(); nextLocked[k] = true;
    setSlots(next); setLocked(nextLocked); setHints(hints + 1);
    if (next.every((s) => s !== null) && next.every((s, j) => puzzle.tiles[s!].text === answer[j])) finish(nextLocked, hints + 1);
  };
  const shuffle = () => setOrder((o) => { const a = o.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; });
  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (engine.check(word.text, typed)) {
      const all = answer.map(() => false);
      setSlots(answer.map((a) => puzzle.tiles.findIndex((t) => t.text === a)));
      finish(all, hints);
    } else { setMisses((m) => m + 1); setShake(true); setTimeout(() => setShake(false), 550); }
  };
  const show = (i: number) => (latin ? puzzle.tiles[i].latin : puzzle.tiles[i].text);

  return (
    <div className="pd-round">
      <div className="pd-top">
        <span className="pd-chip">⏱️ {clock(secs)}</span>
        <span className="pd-chip">{category}</span>
        <span className="pd-chip">{answer.length} {T(["letters", "అక్షరాలు", "ಅಕ್ಷರಗಳು"])}</span>
      </div>
      <div className="pd-emoji" aria-label={T(["Clue", "సూచన", "ಸುಳಿವು"])}>{word.emoji}</div>
      {hints >= 2 && <p className="pd-meaning">💡 {word.meaning_en}</p>}
      <div className={`pd-slots${shake ? " pd-shake" : ""}`} role="group" aria-label={T(["Your answer", "మీ జవాబు", "ನಿಮ್ಮ ಉತ್ತರ"])}>
        {slots.map((s, k) => (
          <button key={k} type="button" className={`pd-slot${s !== null ? " filled" : ""}${locked[k] ? " locked" : ""}`} onClick={() => tapSlot(k)}
            aria-label={s === null ? T(["Empty", "ఖాళీ", "ಖಾಲಿ"]) : show(s)}>{s === null ? "" : show(s)}</button>))}
      </div>
      <div className="pd-tray" role="group" aria-label={T(["Letters", "అక్షరాలు", "ಅಕ್ಷರಗಳು"])}>
        {order.map((i) => (
          <button key={i} type="button" className="pd-tile" disabled={slots.includes(i)} onClick={() => tapTile(i)}>{show(i)}</button>))}
      </div>
      <div className="pd-tools">
        <button type="button" className="pd-tool" onClick={hint} disabled={hints >= Math.min(MAX_HINTS, answer.length - 1)}>
          💡 {T(["Hint", "సూచన", "ಸುಳಿವು"])} ({Math.min(MAX_HINTS, answer.length - 1) - hints})</button>
        <button type="button" className="pd-tool" onClick={shuffle}>🔀 {T(["Shuffle", "కలుపు", "ಕಲಸು"])}</button>
        <button type="button" className="pd-tool" onClick={() => setSlots(slots.map((s, k) => (locked[k] ? s : null)))}>⌫ {T(["Clear", "తుడుపు", "ಅಳಿಸು"])}</button>
        <button type="button" className="pd-tool" aria-pressed={typing} onClick={() => setTyping(!typing)}>⌨️ {T(["Type it", "టైప్ చేయి", "ಟೈಪ್ ಮಾಡು"])}</button>
      </div>
      {typing && (
        <form className="pd-type" onSubmit={submitTyped}>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus data-no-script="1" autoComplete="off" autoCapitalize="none"
            placeholder={T(["In Telugu/Kannada or English letters", "తెలుగు లేదా ఇంగ్లీష్ అక్షరాల్లో", "ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳಲ್ಲಿ"])} aria-label={T(["Type the word", "పదం టైప్ చేయండి", "ಪದ ಟೈಪ್ ಮಾಡಿ"])} />
          <button className="btn">{T(["Check", "చూడు", "ನೋಡು"])}</button>
        </form>)}
      {misses > 0 && <p className="pd-misses">{T(["Not quite 😅 tries:", "ఇంకా కాదు 😅 ప్రయత్నాలు:", "ಇನ್ನೂ ಇಲ್ಲ 😅 ಪ್ರಯತ್ನಗಳು:"])} {misses}</p>}
    </div>);
}

export function Play() {
  const { lang } = useLang();
  const T = (x: T3) => pickT(lang, x);
  const { town } = useOoru();
  const qc = useQueryClient();
  const { has } = useSections();
  const title = T(["Padham: the daily word drop", "పదం: రోజుకో పదం", "ಪದ: ದಿನಕ್ಕೊಂದು ಪದ"]);
  useTitle(title);
  // Reading in English: the English word game, with its own word, streak and town count.
  const en = lang === "en";
  const slug = en ? `${town.slug}:en` : town.slug;
  const q = useQuery({ queryKey: ["padham", town.slug, en], queryFn: () => request<Game>("/games/padham", { params: en ? { lang: "en" } : undefined }), staleTime: 60_000 });
  const engineQ = useQuery({ queryKey: ["padham-wasm"], queryFn: loadEngine, enabled: !!q.data?.enabled, staleTime: Infinity, gcTime: Infinity, retry: 1 });
  const [saved, setSaved] = useState<Saved>(() => load(slug));
  const [latin, setLatin] = useState(() => { try { return localStorage.getItem(LATIN_KEY) === "1"; } catch { return false; } });
  const [mode, setMode] = useState<"intro" | "daily" | "result" | "practice" | "practiceDone">("intro");
  const [practice, setPractice] = useState<{ word: Word; seed: string; done?: Done } | null>(null);
  const [practiceCount, setPracticeCount] = useState(0);
  const countdown = useCountdown();
  useEffect(() => { setSaved(load(slug)); setMode("intro"); setPractice(null); }, [slug]);
  const g = q.data?.enabled ? q.data : null;
  const today = g ? saved.days[g.day] : undefined;
  useEffect(() => { if (today && mode === "intro") setMode("result"); }, [today, mode]);
  const others = useMemo(() => (g ? g.practice.map((w) => w.text) : []), [g]);
  const toggleLatin = () => { const v = !latin; setLatin(v); try { localStorage.setItem(LATIN_KEY, v ? "1" : "0"); } catch { /* private */ } };

  const head = (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{T(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / {title}</nav>
      {has("/quiz") && <Link to="/quiz" className="qz-chip">🧠 {T(["Also: this week's town quiz", "ఇంకా: ఈ వారం ఊరి క్విజ్", "ಜೊತೆಗೆ: ಈ ವಾರದ ಊರಿನ ಕ್ವಿಜ್"])} →</Link>}
    </>);
  if (q.isLoading) return <div className="wrap" style={{ maxWidth: 560 }}>{head}<p className="muted">…</p></div>;
  if (!g) return (
    <div className="wrap" style={{ maxWidth: 560 }}>{head}<h1>🧩 {title}</h1>
      <p>{T(["The word game opens here soon.", "పదాల ఆట త్వరలో ఇక్కడ మొదలవుతుంది.", "ಪದಗಳ ಆಟ ಶೀಘ್ರದಲ್ಲೇ ಇಲ್ಲಿ ಆರಂಭ."])}</p></div>);

  const cat = (k: string) => { const c = g.categories[k]; return c ? (lang === "en" ? c.en : c.local) : k; };
  const onDaily = async (d: Done) => {
    const s = load(slug);
    if (s.days[g.day]) return;
    const streak = s.last === dayBefore(g.day) ? s.streak + 1 : 1;
    const next: Saved = { days: { ...s.days, [g.day]: d }, streak, best: Math.max(s.best, streak), last: g.day };
    save(slug, next); setSaved(next);
    setTimeout(() => setMode("result"), 700);
    try {
      const stats = await request<Stats>("/games/padham/result", { method: "POST", body: { day: g.day, seconds: d.seconds, hints: d.hints, ...(g.lang === "en" ? { lang: "en" } : {}) } });
      const withStats: Saved = { ...next, days: { ...next.days, [g.day]: { ...d, stats } } };
      save(slug, withStats); setSaved(withStats);
      qc.invalidateQueries({ queryKey: ["league"] });
    } catch { /* offline: the result stays on the phone */ }
  };
  const newPractice = () => {
    const pool = g.practice.filter((w) => w.text !== g.word.text && w.text !== practice?.word.text);
    setPractice({ word: pool[Math.floor(Math.random() * pool.length)], seed: String(Math.random()) });
    setMode("practice");
  };
  const name = lang === "en" ? town.name_en : (town.name_te || town.name_en);
  const shareText = today ? `🧩 Padham${g.lang === "en" ? " (English)" : ""} #${g.number} · ${town.name_en}\n${today.grid} ${stars(today.hints)} ${clock(today.seconds)}${saved.streak > 1 ? ` 🔥${saved.streak}` : ""}\n${T(["Can you beat me?", "నన్ను దాటగలరా?", "ನನ್ನನ್ನು ಮೀರಿಸುತ್ತೀರಾ?"])} ${shareLink("/play", lang)}` : "";
  const share = async () => {
    trackShare("padham");
    if (navigator.share) { try { await navigator.share({ text: shareText }); return; } catch { /* closed */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener");
  };
  const players = today?.stats?.players ?? g.stats.players;

  return (
    <div className="wrap" style={{ maxWidth: 560 }}>
      {head}
      <section className="padham" aria-labelledby="pd-title">
        <header className="pd-head">
          <h1 id="pd-title">🧩 Padham <span className="pd-num">#{g.number}</span></h1>
          <div className="pd-head-chips">
            {saved.streak > 0 && <span className="pd-chip pd-fire" title={T(["Days in a row", "వరుస రోజులు", "ಸತತ ದಿನಗಳು"])}>🔥 {saved.streak}</span>}
            {g.lang !== "en" && <button type="button" className="pd-chip pd-switch" aria-pressed={latin} onClick={toggleLatin}
              title={T(["Show the letters in English letters", "అక్షరాలను ఇంగ్లీష్‌లో చూపించు", "ಅಕ್ಷರಗಳನ್ನು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ತೋರಿಸು"])}>
              {latin ? "Aa" : g.lang === "kn" ? "ಅ" : "అ"} ⇄</button>}
          </div>
        </header>

        {mode === "intro" && (
          <div className="pd-intro">
            <p className="pd-big">{T(["Today's word just dropped 👀", "నేటి పదం వచ్చేసింది 👀", "ಇಂದಿನ ಪದ ಬಂದಿದೆ 👀"])}</p>
            <ol className="pd-how">
              <li>{T(["Look at the emoji clue", "ఎమోజీ సూచన చూడండి", "ಎಮೋಜಿ ಸುಳಿವು ನೋಡಿ"])} 🧐</li>
              <li>{T(["Tap the letters in order (some are decoys 😈)", "అక్షరాలను వరుసగా నొక్కండి (కొన్ని మోసపు అక్షరాలు 😈)", "ಅಕ್ಷರಗಳನ್ನು ಕ್ರಮವಾಗಿ ಒತ್ತಿ (ಕೆಲವು ಮೋಸದ ಅಕ್ಷರಗಳು 😈)"])}</li>
              <li>{T(["Fewer hints = more ⭐, come back daily for your 🔥 streak", "తక్కువ సూచనలు = ఎక్కువ ⭐, రోజూ ఆడితే 🔥 వరుస", "ಕಡಿಮೆ ಸುಳಿವು = ಹೆಚ್ಚು ⭐, ದಿನವೂ ಆಡಿದರೆ 🔥 ಸರಣಿ"])}</li>
            </ol>
            {players > 0 && <p className="pd-social">👥 {players} {T(["from", "మంది", "ಜನ"])} {lang === "en" ? name : ""} {T(["played today", "ఈరోజు ఆడారు", "ಇಂದು ಆಡಿದ್ದಾರೆ"])}</p>}
            <button type="button" className="pd-play" onClick={() => setMode("daily")} disabled={!engineQ.data}>
              {engineQ.data ? T(["▶ Start the clock", "▶ మొదలుపెట్టు", "▶ ಆರಂಭಿಸಿ"]) : "…"}</button>
            {engineQ.isError && <p role="alert">{T(["The game could not load. Please refresh.", "ఆట లోడ్ కాలేదు. రిఫ్రెష్ చేయండి.", "ಆಟ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ರಿಫ್ರೆಶ್ ಮಾಡಿ."])}</p>}
          </div>)}

        {mode === "daily" && engineQ.data && !today && (
          <Round engine={engineQ.data} word={g.word} seed={`${town.slug} ${g.day}`} others={others} latin={latin && g.lang !== "en"} category={cat(g.word.category)} T={T} onDone={onDaily} />)}

        {(mode === "result" || (mode === "daily" && today)) && today && (
          <div className="pd-result">
            <Confetti />
            <p className="pd-solved">{g.word.emoji} <strong>{g.word.text}</strong> <span className="pd-eq">= {g.word.meaning_en}</span></p>
            <p className="pd-stars" aria-label={`${Math.max(1, 3 - today.hints)} stars`}>{stars(today.hints)}</p>
            <div className="pd-stat-row">
              <div><b>{clock(today.seconds)}</b><span>{T(["time", "సమయం", "ಸಮಯ"])}</span></div>
              <div><b>🔥 {saved.streak}</b><span>{T(["streak", "వరుస", "ಸರಣಿ"])}</span></div>
              <div><b>{saved.best}</b><span>{T(["best", "అత్యుత్తమం", "ಅತ್ಯುತ್ತಮ"])}</span></div>
            </div>
            {today.stats?.faster_than_pct !== undefined && (
              <p className="pd-social">🚀 {T(["Faster than", "వీరికంటే వేగం:", "ಇವರಿಗಿಂತ ವೇಗ:"])} <b>{today.stats.faster_than_pct}%</b> {T([`of ${town.name_en} today`, `ఈరోజు ${town.name_te || town.name_en}లో`, `ಇಂದು ${town.name_en}ನಲ್ಲಿ`])}</p>)}
            {players > 0 && <p className="small pd-dim">👥 {players} {T(["played today", "మంది ఈరోజు ఆడారు", "ಜನ ಇಂದು ಆಡಿದ್ದಾರೆ"])}</p>}
            <button type="button" className="pd-play" onClick={share}>📲 {T(["Share your score", "మీ స్కోరు షేర్ చేయండి", "ನಿಮ್ಮ ಸ್ಕೋರ್ ಹಂಚಿ"])}</button>
            <RemindMe />
            <TownLeague />
            <Link to="/me" className="pd-badges">🏅 {T(["My badges", "నా బ్యాడ్జ్‌లు", "ನನ್ನ ಬ್ಯಾಡ್ಜ್‌ಗಳು"])} →</Link>
            <button type="button" className="pd-ghost" onClick={newPractice}>⚡ {T(["Practice round", "ప్రాక్టీస్ రౌండ్", "ಅಭ್ಯಾಸ ಸುತ್ತು"])}</button>
            <p className="pd-next">⏳ {T(["Next word in", "తర్వాతి పదం", "ಮುಂದಿನ ಪದ"])} <b>{countdown}</b></p>
          </div>)}

        {mode === "practice" && practice && engineQ.data && (
          <>
            <p className="pd-badge">⚡ {T(["Practice: doesn't count", "ప్రాక్టీస్: లెక్కలోకి రాదు", "ಅಭ್ಯಾಸ: ಲೆಕ್ಕಕ್ಕಿಲ್ಲ"])}{practiceCount > 0 && ` · ${practiceCount} ✅`}</p>
            <Round key={practice.seed} engine={engineQ.data} word={practice.word} seed={practice.seed} others={others} latin={latin && g.lang !== "en"} category={cat(practice.word.category)} T={T}
              onDone={(d) => { setPractice({ ...practice, done: d }); setPracticeCount((c) => c + 1); setTimeout(() => setMode("practiceDone"), 600); }} />
          </>)}

        {mode === "practiceDone" && practice?.done && (
          <div className="pd-result">
            <p className="pd-solved">{practice.word.emoji} <strong>{practice.word.text}</strong> <span className="pd-eq">= {practice.word.meaning_en}</span></p>
            <p className="pd-stars">{stars(practice.done.hints)} · {clock(practice.done.seconds)}</p>
            <button type="button" className="pd-play" onClick={newPractice}>⚡ {T(["Next one", "ఇంకోటి", "ಇನ್ನೊಂದು"])}</button>
            <button type="button" className="pd-ghost" onClick={() => setMode(today ? "result" : "intro")}>↩ {T(["Back to today's", "నేటి పదానికి", "ಇಂದಿನ ಪದಕ್ಕೆ"])}</button>
          </div>)}
      </section>
      <p className="small muted" style={{ marginTop: 12 }}>{T([
        "Your streak stays on this phone. Only your time is counted for the town's numbers, with no name or number.",
        "మీ వరుస ఈ ఫోన్‌లోనే ఉంటుంది. ఊరి లెక్కల కోసం మీ సమయం మాత్రమే, పేరు లేదా నంబర్ లేకుండా.",
        "ನಿಮ್ಮ ಸರಣಿ ಈ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ. ಊರಿನ ಲೆಕ್ಕಕ್ಕೆ ನಿಮ್ಮ ಸಮಯ ಮಾತ್ರ, ಹೆಸರು ಅಥವಾ ಸಂಖ್ಯೆ ಇಲ್ಲದೆ."])}</p>
    </div>);
}
