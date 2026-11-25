import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n";

// Browser speech recognition (Chrome on Android supports Telugu). Not in TypeScript's DOM types.
type Recognition = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SpeechRec: (new () => Recognition) | undefined = typeof window !== "undefined"
  ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognition) | undefined
  : undefined;

export function SearchBox({ initial = "", autoFocus = false, variant = "default" }: { initial?: string; autoFocus?: boolean; variant?: "default" | "hero" | "compact" }) {
  const { t, lang } = useLang();
  const [q, setQ] = useState(initial);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  useEffect(() => () => rec.current?.abort(), []);

  const listen = () => {
    if (!SpeechRec) return;
    if (listening) { rec.current?.abort(); return; }
    const r = new SpeechRec();
    r.lang = lang === "te" ? "te-IN" : "en-IN";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript?.trim();
      if (said) {
        setQ(said);
        navigate(`/search?q=${encodeURIComponent(said)}`);
      }
    };
    r.onerror = (e) => setVoiceNote(e.error === "not-allowed" || e.error === "service-not-allowed" ? t("voice.denied") : t("voice.failed"));
    r.onend = () => setListening(false);
    rec.current = r;
    setVoiceNote(null);
    setListening(true);
    r.start();
  };
  const id = useId();
  const navigate = useNavigate();
  useEffect(() => {
    setQ(initial);
  }, [initial]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
  };

  return (
    <form role="search" className={`search search-${variant}`} onSubmit={submit}>
      <label htmlFor={id} className={variant === "default" ? undefined : "visually-hidden"}>{t("search.label")}</label>
      <div className="search-row">
        {variant !== "default" && <span className="search-icon" aria-hidden="true">🔍</span>}
        <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search.placeholder")}
          autoComplete="off" enterKeyHint="search" autoFocus={autoFocus} aria-describedby={`${id}-hint`} />
        {SpeechRec && (
          <button type="button" className={`mic-btn${listening ? " on" : ""}`} onClick={listen} aria-pressed={listening}
            aria-label={listening ? t("voice.stop") : t("voice.start")} title={listening ? t("voice.stop") : t("voice.start")}>
            <span aria-hidden="true">🎤</span>
          </button>
        )}
        <button className="btn" type="submit">{t("search.button")}</button>
      </div>
      <p className={variant === "compact" ? "visually-hidden" : "hint"} id={`${id}-hint`}>{listening ? t("voice.listening") : voiceNote ?? t("search.hint")}</p>
    </form>
  );
}
