import { useEffect, useRef, useState, type RefObject } from "react";
import { useLang } from "../i18n";

/** Reads a part of the page aloud with the phone's own text-to-speech (nothing is sent anywhere).
 * Reads headings, paragraphs and list items inside `target`, skipping anything inside
 * `[data-noread]`, buttons and navigation. */

const BLOCKS = "h1,h2,h3,h4,p,li,dt,dd,figcaption,blockquote,td";
const TELUGU = /[\u0C00-\u0C7F]/;
const SKIP = "[data-noread],button,nav,script,style,[aria-hidden='true']";

export function pageText(root: HTMLElement): string[] {
  const out: string[] = [];
  root.querySelectorAll<HTMLElement>(BLOCKS).forEach((el) => {
    if (el.closest(SKIP)) return;
    const parent = el.parentElement?.closest(BLOCKS);
    if (parent && root.contains(parent)) return; // read the outer block once
    const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    if (text) out.push(text);
  });
  return out;
}

/** Engines cut off long utterances; speak in pieces of about a sentence or two. */
export function chunks(blocks: string[], max = 180): string[] {
  const out: string[] = [];
  for (const block of blocks) {
    const sentences = block.match(/[^.!?।]+[.!?।]*\s*/g) ?? [block];
    let cur = "";
    for (const s of sentences) {
      if ((cur + s).length > max && cur) {
        out.push(cur.trim());
        cur = "";
      }
      if (s.length > max) {
        for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max).trim());
      } else cur += s;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out.filter(Boolean);
}

function pickVoice(lang: "en" | "te"): SpeechSynthesisVoice | null | undefined {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return undefined; // not loaded yet: let the engine choose
  const want = lang === "te" ? ["te-IN", "te"] : ["en-IN", "en-GB", "en-US", "en"];
  for (const w of want) {
    const v = voices.find((x) => x.lang.replace("_", "-").toLowerCase().startsWith(w.toLowerCase()));
    if (v) return v;
  }
  return null;
}

export function ReadAloud({ target, intro }: { target: RefObject<HTMLElement | null>; intro?: string | (string | null | undefined)[] }) {
  const { t, lang } = useLang();
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const run = useRef(0);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

  useEffect(() => () => {
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);
  useEffect(() => {
    if (supported && speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    // Stop when the language changes: the text on screen is different now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  if (!supported) return null;

  function stop() {
    run.current++;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  function start() {
    const root = target.current;
    if (!root) return;
    const head = (Array.isArray(intro) ? intro : [intro]).filter((x): x is string => !!x);
    const parts = chunks([...head, ...pageText(root)]);
    if (parts.length === 0) return;
    // Each piece is read in the voice of its script: some pages mix Telugu and English text.
    const langs = parts.map((p) => (TELUGU.test(p) ? "te" : "en") as "te" | "en");
    const voices = { te: langs.includes("te") ? pickVoice("te") : undefined, en: langs.includes("en") ? pickVoice("en") : undefined };
    if (voices.te === null || voices.en === null) {
      setNote(voices.te === null ? t("read.noTe") : t("read.noVoice"));
      return;
    }
    setNote(null);
    window.speechSynthesis.cancel();
    const id = ++run.current;
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      const voice = voices[langs[i]];
      u.lang = voice?.lang ?? (langs[i] === "te" ? "te-IN" : "en-IN");
      if (voice) u.voice = voice;
      u.rate = 0.9;
      if (i === parts.length - 1) u.onend = () => { if (run.current === id) setSpeaking(false); };
      u.onerror = (e) => {
        if (run.current === id && e.error !== "interrupted" && e.error !== "canceled") {
          setSpeaking(false);
          setNote(langs[i] === "te" ? t("read.noTe") : t("read.noVoice"));
        }
      };
      window.speechSynthesis.speak(u);
    });
    setSpeaking(true);
  }

  return (
    <span className="read-aloud" data-noread>
      <button type="button" className="btn btn-quiet btn-small" aria-pressed={speaking} onClick={speaking ? stop : start}>
        <span aria-hidden="true">{speaking ? "■" : "🔊"}</span> {speaking ? t("read.stop") : t("read.listen")}
      </button>
      {note && <span className="small muted" role="status" style={{ display: "block", marginTop: 4 }}>{note}</span>}
    </span>
  );
}
