/* Type Telugu (or Kannada, in Kannada towns) with English letters, in any text box on the site.
   While a text box is focused, a small switch shows at the bottom of the screen. When it is on, each word
   turns into Telugu letters as it is finished (space, full stop, comma, new line): "namaskaaram " →
   "నమస్కారం ". Backspace straight after undoes that word. The conversion runs on the phone, in a small Rust
   program compiled to WebAssembly (wasm/typing); nothing typed is sent anywhere.
   Works with the site's React forms by setting the box's value the way typing would and announcing it. */

import { useEffect, useRef, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import wasmUrl from "../wasm/typing.wasm?url";

type Exports = {
  memory: WebAssembly.Memory;
  alloc: (n: number) => number;
  dealloc: (p: number, n: number) => void;
  typing_convert: (p: number, n: number, script: number) => bigint;
};

let engine: Promise<(text: string, script: number) => string> | null = null;
function loadEngine() {
  engine ??= (async () => {
    const { instance } = await WebAssembly.instantiate(await (await fetch(wasmUrl)).arrayBuffer(), {});
    const w = instance.exports as unknown as Exports;
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    return (text: string, script: number) => {
      const b = enc.encode(text);
      const p = w.alloc(b.length);
      new Uint8Array(w.memory.buffer, p, b.length).set(b);
      const v = BigInt.asUintN(64, w.typing_convert(p, b.length, script));
      w.dealloc(p, b.length);
      const rp = Number(v >> 32n), rn = Number(v & 0xffffffffn);
      const out = dec.decode(new Uint8Array(w.memory.buffer, rp, rn));
      w.dealloc(rp, rn);
      return out;
    };
  })();
  engine.catch(() => { engine = null; });
  return engine;
}

const KEY = "mana-ooru-script-typing";
const SKIP_TYPES = new Set(["email", "url", "tel", "number", "password", "search", "date", "time", "datetime-local", "month", "week", "color", "range", "file", "checkbox", "radio", "hidden", "submit", "button"]);
type Box = HTMLInputElement | HTMLTextAreaElement;

function typeable(el: EventTarget | null): el is Box {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled && !el.dataset.noScript;
  if (el instanceof HTMLInputElement) return !SKIP_TYPES.has(el.type) && !el.readOnly && !el.disabled && !el.dataset.noScript && el.inputMode !== "numeric";
  return false;
}

/** Put a new value into a React-controlled box, as if typed, with the caret at `caret`. */
function setValue(el: Box, value: string, caret: number) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.setSelectionRange(caret, caret);
}

export function ScriptTyping() {
  const { lang } = useLang();
  const { town } = useOoru();
  const script = town.second_lang === "kn" ? 1 : 0;
  const [focused, setFocused] = useState<Box | null>(null);
  const [wanted, setOn] = useState(() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } });
  const on = wanted && town.second_lang !== "hi";
  const convert = useRef<((t: string, s: number) => string) | null>(null);
  const undo = useRef<{ el: Box; start: number; end: number; original: string } | null>(null);
  const keepEnglish = useRef<{ el: Box; start: number; word: string } | null>(null); // a word the writer undid

  useEffect(() => { if (on) loadEngine().then((f) => { convert.current = f; }).catch(() => setOn(false)); }, [on]);

  useEffect(() => {
    let blurTimer = 0;
    const focusIn = (e: FocusEvent) => { if (typeable(e.target)) { clearTimeout(blurTimer); setFocused(e.target); } };
    const focusOut = () => { blurTimer = window.setTimeout(() => setFocused(null), 200); };
    const onInput = (e: Event) => {
      const ie = e as InputEvent;
      const el = e.target;
      if (!on || !convert.current || !typeable(el) || ie.isComposing) return;
      const sep = ie.inputType === "insertLineBreak" ? "\n" : ie.inputType === "insertText" ? ie.data : null;
      if (!sep || !/^[\s.,!?;:)\]"'-]$/.test(sep)) return;
      const caret = el.selectionStart ?? el.value.length;
      const before = el.value.slice(0, caret - sep.length);
      const m = /[A-Za-z]+$/.exec(before);
      if (!m) return;
      const start = before.length - m[0].length;
      const k = keepEnglish.current;
      if (k && k.el === el && k.start === start && k.word === m[0]) { keepEnglish.current = null; return; }
      const converted = convert.current(m[0], script);
      if (converted === m[0]) return; // an abbreviation such as ATM stays
      const value = el.value.slice(0, start) + converted + el.value.slice(caret - sep.length);
      const newCaret = start + converted.length + sep.length;
      setValue(el, value, newCaret);
      undo.current = { el, start, end: newCaret, original: m[0] };
    };
    const onKey = (e: KeyboardEvent) => {
      const u = undo.current;
      if (e.key !== "Backspace" || !u || e.target !== u.el || u.el.selectionStart !== u.end) { if (e.key.length === 1 || e.key === "Backspace") undo.current = null; return; }
      e.preventDefault(); // undo: the English letters come back, without the space
      setValue(u.el, u.el.value.slice(0, u.start) + u.original + u.el.value.slice(u.end), u.start + u.original.length);
      keepEnglish.current = { el: u.el, start: u.start, word: u.original };
      undo.current = null;
    };
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    document.addEventListener("input", onInput, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [on, script]);

  if (!focused || town.second_lang === "hi") return null; // no typing help for Hindi yet
  const name = script === 1 ? "ಕನ್ನಡ" : "తెలుగు";
  const label = lang === "en" ? `${name} typing` : script === 1 ? "ಕನ್ನಡದಲ್ಲಿ ಟೈಪ್" : "తెలుగులో టైప్";
  const toggle = () => {
    const next = !on;
    setOn(next);
    try { localStorage.setItem(KEY, next ? "1" : "0"); } catch { /* private window */ }
    focused.focus();
  };
  return (
    <div className="script-typing" role="group" aria-label={label}>
      <button type="button" aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={toggle}
        title={lang === "en" ? `Type ${name} with English letters, as it sounds: amma → ${script === 1 ? "ಅಮ್ಮ" : "అమ్మ"}` : undefined}>
        <span aria-hidden="true" className="script-typing-mark">{script === 1 ? "ಅ" : "అ"}</span>
        {label}: <strong>{on ? (lang === "en" ? "on" : script === 1 ? "ಆನ್" : "ఆన్") : (lang === "en" ? "off" : script === 1 ? "ಆಫ್" : "ఆఫ్")}</strong>
      </button>
      {on && <span className="script-typing-hint">{lang === "en" ? "Type as it sounds, then space: amma → " : script === 1 ? "ಉಚ್ಚಾರಣೆಯಂತೆ ಟೈಪ್ ಮಾಡಿ, ನಂತರ ಸ್ಪೇಸ್: amma → " : "ఉచ్చారణ ప్రకారం టైప్ చేసి స్పేస్: amma → "}{script === 1 ? "ಅಮ್ಮ" : "అమ్మ"}</span>}
    </div>
  );
}
