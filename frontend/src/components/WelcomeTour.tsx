import { appWords } from "../inApp";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useLang } from "../i18n";

/** A short guided tour for first-time visitors on the Home page: it dims the page, lights up one
 *  thing at a time (search, the section grid, "Add your shop", the live feed, language, menu) and
 *  explains it in a line. It shows once per phone; "Take a tour" in the footer (/?tour=1) replays it.
 *  Steps whose element isn't on the page (a hidden section) are skipped. */

const DONE_KEY = "mana-ooru-tour-done";

export interface Step { target?: string; en: [string, string]; te?: [string, string]; kn?: [string, string] }

const STEPS: Step[] = [
  { en: ["Welcome to Mana Ooru 👋", appWords("Everything about {town} in one place: prices, buses, doctors, notices and more. A quick 30-second tour?", "Everything about {town} in one place: prices, buses, notices and more. A quick 30-second tour?")],
    te: ["మన ఊరుకి స్వాగతం 👋", appWords("{townTe} సమాచారం అంతా ఒకే చోట: ధరలు, బస్సులు, డాక్టర్లు, నోటీసులు ఇంకా ఎన్నో. 30 సెకన్ల పరిచయం చూస్తారా?", "{townTe} సమాచారం అంతా ఒకే చోట: ధరలు, బస్సులు, నోటీసులు ఇంకా ఎన్నో. 30 సెకన్ల పరిచయం చూస్తారా?")] },
  { target: "search", en: ["Search anything", appWords("Type a shop, doctor or place in Telugu or English, or tap 🎤 and just speak.", "Type a shop or place in Telugu or English, or tap 🎤 and just speak.")],
    te: ["ఏదైనా వెతకండి", appWords("దుకాణం, డాక్టర్ లేదా ప్రదేశం పేరు తెలుగులో లేదా ఇంగ్లీష్‌లో రాయండి, లేదా 🎤 నొక్కి మాట్లాడండి.", "దుకాణం లేదా ప్రదేశం పేరు తెలుగులో లేదా ఇంగ్లీష్‌లో రాయండి, లేదా 🎤 నొక్కి మాట్లాడండి.")] },
  { target: "grid", en: ["Everyday sections", appWords("Prices, weather, buses, doctors, emergency numbers and more, one tap away.", "Prices, weather, buses, emergency numbers and more, one tap away.")],
    te: ["రోజూ కావాల్సినవి", appWords("ధరలు, వాతావరణం, బస్సులు, డాక్టర్లు, అత్యవసర నంబర్లు, అన్నీ ఒక్క టచ్‌లో.", "ధరలు, వాతావరణం, బస్సులు, అత్యవసర నంబర్లు, అన్నీ ఒక్క టచ్‌లో.")] },
  { target: "shop", en: ["Have a shop?", "Add your shop so people in town can find you, call you and get directions."],
    te: ["మీకు దుకాణం ఉందా?", "మీ దుకాణం చేర్చండి, ఊరి వాళ్లు మిమ్మల్ని వెతికి, ఫోన్ చేసి, దారి తెలుసుకుంటారు."] },
  { target: "live", en: ["What's happening now", "Notices, prices and town news as they come in. Use the share button to send any update on WhatsApp, Facebook or Instagram."],
    te: ["ఇప్పుడు ఏం జరుగుతోంది", "నోటీసులు, ధరలు, ఊరి వార్తలు వచ్చిన వెంటనే. షేర్ బటన్‌తో ఏ అప్‌డేట్ అయినా వాట్సాప్, ఫేస్‌బుక్, ఇన్‌స్టాగ్రామ్‌లో పంపండి."] },
  { target: "games", en: ["Play every day", "A daily Telugu word game, a weekly town quiz and a photo contest. Beat your friends and climb the town league."],
    te: ["రోజూ ఆడండి", "రోజువారీ తెలుగు పద ఆట, వారానికో ఊరి క్విజ్, ఫోటో పోటీ. స్నేహితులను ఓడించి ఊరి లీగ్‌లో పైకి రండి."] },
  { target: "lang", en: ["తెలుగు / English", "Switch the language any time with this button."],
    te: ["తెలుగు / English", "ఈ బటన్‌తో ఎప్పుడైనా భాష మార్చుకోండి."] },
  { target: "menu", en: ["Every page is here", "The menu lists all sections. You can replay this tour from \"Take a tour\" at the bottom of the page."],
    te: ["అన్ని పేజీలు ఇక్కడ", "మెనూలో అన్ని విభాగాలు ఉన్నాయి. పేజీ కింద \"పరిచయం చూడండి\" నుంచి ఈ టూర్ మళ్లీ చూడవచ్చు."] },
];

const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).getClientRects().length > 0;
const find = (s: Step) => (s.target ? document.querySelector(`[data-tour="${s.target}"]`) : null);

export function WelcomeTour() {
  return <GuidedTour steps={STEPS} doneKey={DONE_KEY} />;
}

/** The tour itself, for any page: pass the steps (each lights up its [data-tour] element) and a
 *  storage key so each page's tour shows once. ?tour=1 replays it. Text is English, Telugu or Kannada. */
export function GuidedTour({ steps: STEPS, doneKey: DONE_KEY }: { steps: Step[]; doneKey: string }) {
  const { pick, lang } = useLang();
  const say = (en: string, te?: string, kn?: string) => (lang === "kn" ? kn ?? en : pick(en, te ?? en));
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);

  // First visit: start after the page has settled. ?tour=1 (the footer link) starts it again.
  useEffect(() => {
    const asked = new URLSearchParams(location.search).get("tour") === "1";
    let done = false;
    try { done = !!localStorage.getItem(DONE_KEY); } catch { done = true; /* no storage: don't nag */ }
    if (!asked && (done || navigator.webdriver || /bot|crawl|spider/i.test(navigator.userAgent))) return; // tests and crawlers only on ?tour=1
    const t = setTimeout(() => setStep(0), asked ? 300 : 1500);
    return () => clearTimeout(t);
  }, [location.search]);

  const finish = useCallback(() => {
    try { localStorage.setItem(DONE_KEY, "1"); } catch { /* private mode */ }
    setStep(null);
    const q = new URLSearchParams(location.search);
    if (q.get("tour")) { q.delete("tour"); navigate({ pathname: location.pathname, search: q.toString() }, { replace: true }); }
  }, [location.pathname, location.search, navigate, DONE_KEY]);

  const go = useCallback((from: number, dir: 1 | -1) => {
    let n = from + dir;
    while (n > 0 && n < STEPS.length && !visible(find(STEPS[n]))) n += dir;
    if (n >= STEPS.length) finish();
    else setStep(Math.max(0, n));
  }, [finish, STEPS]);

  // Bring the step's element into view, then measure it (and keep measuring while the page moves).
  useLayoutEffect(() => {
    if (step === null) return;
    const el = find(STEPS[step]);
    if (!visible(el)) { setRect(null); return; }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const measure = () => setRect(el.getBoundingClientRect());
    const t = setTimeout(measure, 350);
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure); };
  }, [step, STEPS]);

  useEffect(() => {
    if (step === null) return;
    card.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") go(step, 1);
      if (e.key === "ArrowLeft" && step > 0) go(step, -1);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [step, go, finish]);

  if (step === null) return null;
  const s = STEPS[step];
  const [title, text] = say(s.en.join("\u0000"), s.te?.join("\u0000"), s.kn?.join("\u0000")).split("\u0000");
  const pad = 8;
  const vw = window.innerWidth, vh = window.innerHeight;
  const width = Math.min(360, vw - 32);
  // The card sits below the lit-up element, or above it when there's no room below; centred without one.
  let top = vh / 2 - 110, left = (vw - width) / 2;
  if (rect) {
    left = Math.min(Math.max(16, rect.left + rect.width / 2 - width / 2), vw - width - 16);
    top = rect.bottom + pad + 12 + 200 < vh ? rect.bottom + pad + 12 : Math.max(16, rect.top - pad - 12 - 210);
  }
  const last = step === STEPS.length - 1 || STEPS.slice(step + 1).every((x) => !visible(find(x)));
  const count = STEPS.filter((x, i) => i === 0 || i === step || visible(find(x))).length;
  const pos = STEPS.slice(0, step + 1).filter((x, i) => i === 0 || i === step || visible(find(x))).length;

  // On <body>, so the sticky header (its own layer) is dimmed and lit up like everything else.
  return createPortal(
    <div className="fixed inset-0 z-[1000]" role="presentation">
      {rect ? (
        <div aria-hidden="true" className="pointer-events-none fixed rounded-2xl ring-2 ring-turmeric-400 transition-all duration-300"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: "0 0 0 9999px rgb(10 30 20 / 0.62)" }} />
      ) : <div aria-hidden="true" className="fixed inset-0" style={{ background: "rgb(10 30 20 / 0.62)" }} />}
      <div ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text"
        className="fixed rounded-3xl bg-white p-5 text-ink shadow-lift outline-none transition-all duration-300" style={{ top, left, width }}>
        <p className="m-0 mb-1 text-xs font-bold uppercase tracking-wider text-tomato-600">{pos} / {count}</p>
        <h2 id="tour-title" className="m-0 mb-1.5 text-xl">{title}</h2>
        <p id="tour-text" className="m-0 mb-4 text-[0.975rem] leading-snug text-ink-2">{text}</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={finish} className="min-h-11 cursor-pointer rounded-full border-0 bg-transparent px-3 font-semibold text-ink-2 hover:bg-sand">
            {step === 0 ? say("No thanks", "వద్దు", "ಬೇಡ") : say("Skip", "దాటవేయి", "ಬಿಡಿ")}</button>
          <span className="flex-1" />
          {step > 0 && <button type="button" onClick={() => go(step, -1)} className="min-h-11 cursor-pointer rounded-full border border-clay bg-white px-4 font-semibold text-ink hover:bg-sand">{say("Back", "వెనక్కి", "ಹಿಂದೆ")}</button>}
          <button type="button" onClick={() => (last ? finish() : go(step, 1))} className="min-h-11 cursor-pointer rounded-full border-0 bg-leaf-700 px-5 font-bold text-white hover:bg-leaf-900">
            {step === 0 ? say("Show me", "చూపించండి", "ತೋರಿಸಿ") : last ? say("Done 👍", "అయిపోయింది 👍", "ಮುಗಿಯಿತು 👍") : say("Next", "తర్వాత", "ಮುಂದೆ")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
