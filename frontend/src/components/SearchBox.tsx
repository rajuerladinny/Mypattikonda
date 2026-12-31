import { ActionIcon } from "./ActionIcon";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { useSections } from "../sections";
import { useOoru } from "../ooru";
import { clearSearches, recentSearches, rememberSearch } from "./recentSearches";
import { useSmartSearch } from "./smartSearch";

// Browser speech recognition (Chrome on Android supports Telugu). Not in TypeScript's DOM types.
type Recognition = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SpeechRec: (new () => Recognition) | undefined = typeof window !== "undefined"
  ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognition) | undefined
  : undefined;

export function SearchBox({ initial = "", autoFocus = false, variant = "default", onAsk, prompt, action }: { onAsk?: (value: string) => void; prompt?: string; action?: string; initial?: string; autoFocus?: boolean; variant?: "default" | "hero" | "compact" }) {
  const { t, lang } = useLang();
  const { town } = useOoru();
  const w = (en: string, te: string, kn: string) => (lang === "te" ? te : lang === "kn" ? kn : en);
  const [q, setQ] = useState(initial);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  // Suggestions as you type, worked out on the phone (Rust/WebAssembly); loaded the first time the box is used.
  const [used, setUsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const { has } = useSections();
  const smart = useSmartSearch(used && !onAsk, has, lang);
  // An empty box offers what was typed before on this phone, and a way to clear it.
  const recent = !onAsk && open && !q.trim() ? recentSearches(town.slug) : [];
  const hits: { name: string; url: string; icon: string; sub?: string; clear?: boolean }[] = recent.length
    ? [...recent.map((r) => ({ name: r, url: `/search?q=${encodeURIComponent(r)}`, icon: "🕘" })),
      { name: w("Clear recent searches", "పాత శోధనలు తీసేయండి", "ಹಿಂದಿನ ಹುಡುಕಾಟ ಅಳಿಸಿ"), url: "", icon: "✕", clear: true }]
    : !onAsk && open ? smart.suggest(q, 6) : [];
  const rec = useRef<Recognition | null>(null);
  useEffect(() => () => rec.current?.abort(), []);

  const listen = () => {
    if (!SpeechRec) return;
    if (listening) { rec.current?.abort(); return; }
    const r = new SpeechRec();
    r.lang = lang === "kn" ? "kn-IN" : lang === "te" ? "te-IN" : "en-IN";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript?.trim();
      if (said) {
        typed.current = false;
        setQ(said);
        if (onAsk) { onAsk(said); return; }
        rememberSearch(town.slug, said);
        navigate(`/search?q=${encodeURIComponent(said)}`);
      }
    };
    r.onerror = (e) => setVoiceNote(e.error === "not-allowed" || e.error === "service-not-allowed" ? t("voice.denied") : t("voice.failed"));
    r.onend = () => setListening(false);
    rec.current = r;
    setVoiceNote(null);
    setListening(true);
    try { r.start(); } catch { setListening(false); setVoiceNote(t("voice.failed")); }
  };
  const id = useId();
  const navigate = useNavigate();
  // The page for a search can open a moment after it was sent. Anything typed meanwhile stays.
  const typed = useRef(false);
  const closing = useRef(0); // the list closes a moment after leaving the box, unless the box is used again
  useEffect(() => {
    if (!typed.current) setQ(initial);
    typed.current = false;
  }, [initial]);

  const choose = (h: (typeof hits)[number]) => {
    setOpen(false);
    setActive(-1);
    typed.current = false;
    if (h.clear) { clearSearches(town.slug); return; }
    rememberSearch(town.slug, recent.length ? h.name : q); // a suggestion: what was typed, not the place opened
    navigate(h.url);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (active >= 0 && hits[active]) { choose(hits[active]); return; }
    setOpen(false);
    typed.current = false;
    const term = q.trim();
    if (onAsk) { if (term) onAsk(term); return; }
    rememberSearch(town.slug, term);
    navigate(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
  };

  return (
    <form role="search" className={`search search-${variant}`} onSubmit={submit} style={{ position: "relative" }}>
      <label htmlFor={id} className={variant === "default" ? undefined : "visually-hidden"}>{prompt ?? t("search.label")}</label>
      <div className="search-row">
        {variant !== "default" && <span className="search-icon" aria-hidden="true"><ActionIcon name="search" /></span>}
        <input id={id} type="search" value={q} maxLength={onAsk ? 160 : undefined} placeholder={prompt ?? t("search.placeholder")}
          onChange={(e) => { typed.current = true; setQ(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => { window.clearTimeout(closing.current); setUsed(true); setOpen(true); }}
          onBlur={() => { closing.current = window.setTimeout(() => setOpen(false), 150); }}
          onKeyDown={(e) => {
            if (!hits.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % hits.length); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? hits.length - 1 : a - 1)); }
            else if (e.key === "Escape") setOpen(false);
          }}
          role={onAsk ? undefined : "combobox"} aria-expanded={onAsk ? undefined : hits.length > 0} aria-controls={onAsk ? undefined : `${id}-sugg`} aria-autocomplete={onAsk ? undefined : "list"}
          aria-activedescendant={active >= 0 ? `${id}-s${active}` : undefined}
          autoComplete="off" enterKeyHint="search" autoFocus={autoFocus} aria-describedby={`${id}-hint`} />
        {SpeechRec && (
          <button type="button" className={`mic-btn${listening ? " on" : ""}`} onClick={listen} aria-pressed={listening}
            aria-label={listening ? t("voice.stop") : t("voice.start")} title={listening ? t("voice.stop") : t("voice.start")}>
            <span aria-hidden="true"><ActionIcon name="mic" /></span>
          </button>
        )}
        <button className="btn" type="submit">{variant === "hero" && !action
          ? <><span className="search-go" aria-hidden="true"><ActionIcon name="search" /></span><span className="search-word">{t("search.button")}</span></>
          : action ?? t("search.button")}</button>
      </div>
      {hits.length > 0 && (
        <ul id={`${id}-sugg`} role="listbox" aria-label={recent.length ? w("Recent searches", "ఇటీవలి శోధనలు", "ಇತ್ತೀಚಿನ ಹುಡುಕಾಟಗಳು") : t("search.label")} className="search-suggest">
          {hits.map((h, i) => (
            <li key={h.url + h.name} id={`${id}-s${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(h); }}>
              <span aria-hidden="true">{h.icon}</span>
              <span className="min-w-0"><span className="block truncate">{h.name}</span>{h.sub && <span className="block truncate small muted">{h.sub}</span>}</span>
            </li>))}
        </ul>)}
      <p className={variant === "compact" ? "visually-hidden" : "hint"} id={`${id}-hint`}>{listening ? t("voice.listening") : voiceNote ?? (onAsk ? "" : t("search.hint"))}</p>
    </form>
  );
}
