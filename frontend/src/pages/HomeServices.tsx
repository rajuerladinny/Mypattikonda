import { ReportButton } from "../components/Share";
import { DirectoryFallback } from "../components/DirectoryFallback";
/* Home services: plumbers, electricians and other local workers. Residents pick a worker, a day and a time slot;
 * the worker accepts on their own private page. Workers join with a form; an editor calls them before they show. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { request, type Photo } from "../api";
import { useShrunkPhoto } from "../components/photoShrink";
import { useLang as useBaseLang } from "../i18n";
import { HS_KN, HS_KN_WORDS } from "./homeServicesKn";
import { AreaBar, useAreas, useMyArea, areaName } from "../components/AreaBar";
import { siteUrl, useOoru } from "../ooru";
import { useTitle } from "../util";
import { shareLink } from "../components/shareLink";

/** Like the site's useLang, plus Kannada: in a Kannada town, text comes from HS_KN (or the Kannada given to
 *  pickKn for text with names and numbers in it), never Telugu. */
function useLang() {
  const base = useBaseLang();
  const kn = base.lang === "kn";
  const pick = (en: string, te?: string | null) => (kn ? HS_KN[en] ?? en : base.pick(en, te));
  const pickKn = (knText: string, en: string, te?: string | null) => (kn ? knText : base.pick(en, te));
  return { ...base, pick, pickKn };
}

export const SKILLS: Record<string, { en: string; te: string; icon: string }> = {
  mechanic: { en: "Mechanic", te: "మెకానిక్", icon: "🔧" },
  plumber: { en: "Plumber", te: "ప్లంబర్", icon: "🚰" },
  electrician: { en: "Electrician", te: "ఎలక్ట్రీషియన్", icon: "💡" },
  carpenter: { en: "Carpenter", te: "వడ్రంగి", icon: "🪚" },
  painter: { en: "Painter", te: "పెయింటర్", icon: "🎨" },
  mason: { en: "Mason", te: "మేస్త్రీ", icon: "🧱" },
  "ac-repair": { en: "AC repair", te: "AC రిపేర్", icon: "❄️" },
  "appliance-repair": { en: "Fridge, TV, washing machine", te: "ఫ్రిజ్, టీవీ, వాషింగ్ మెషిన్", icon: "🔌" },
  "borewell-motor": { en: "Borewell & motor", te: "బోరు & మోటార్", icon: "💧" },
  welder: { en: "Welder", te: "వెల్డర్", icon: "🔥" },
  "house-cleaning": { en: "House cleaning", te: "ఇల్లు శుభ్రం", icon: "🧹" },
  "pest-control": { en: "Pest control", te: "పురుగుల నివారణ", icon: "🐜" },
  beautician: { en: "Beautician (at home)", te: "బ్యూటీషియన్ (ఇంటికే)", icon: "💇" },
  mehendi: { en: "Mehendi", te: "మెహందీ", icon: "🌿" },
  cook: { en: "Cook for functions", te: "శుభకార్యాలకు వంట", icon: "🍲" },
  driver: { en: "Driver", te: "డ్రైవర్", icon: "🚗" },
  tailor: { en: "Tailor", te: "టైలర్", icon: "🧵" },
};

const SLOTS: Record<string, [string, string]> = {
  "08-11": ["8 – 11 am", "ఉదయం 8 – 11"],
  "11-14": ["11 am – 2 pm", "ఉదయం 11 – మ. 2"],
  "14-17": ["2 – 5 pm", "మధ్యాహ్నం 2 – 5"],
  "17-20": ["5 – 8 pm", "సాయంత్రం 5 – 8"],
};

type SlotState = "free" | "taken" | "past" | "off";
interface Day { day: string; slots: Record<string, SlotState> }
export interface Worker {
  id: number; name: string; phone: string; skills: string[]; area: string | null; about: string | null;
  charges: string | null; years: number | null; verified: boolean; rating: number | null; rating_count: number;
  jobs_done: number; photo: Photo | null;
}
interface Review { id: number; author?: string; stars: number; review: string | null; name: string; skill: string; at: string }
interface ResidentBooking {
  reference: string; status: string; skill: string; day: string; slot: string; name: string; area: string | null;
  address: string | null; problem: string; worker_note: string | null; stars: number | null; review: string | null;
  worker: { id: number; name: string; verified: boolean; rating: number | null; photo: Photo | null; phone: string | null };
}
interface WorkerBooking {
  id: number; reference: string; status: string; skill: string; day: string; slot: string; name: string; phone: string;
  area: string | null; address: string | null; problem: string; worker_note: string | null; stars: number | null; review: string | null;
}
interface Me extends Worker { status: string; reference: string; off_days: string[]; days: Day[]; bookings: WorkerBooking[] }

/* ---------- small helpers ---------- */

interface SavedBooking { ref: string; key: string; worker: string; phone: string; skill: string; day: string; slot: string }
const BOOKINGS_KEY = "hs-bookings";
const WORKER_KEY = "hs-worker-key";
const store = {
  get<T>(k: string, fallback: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const savedBookings = () => store.get<SavedBooking[]>(BOOKINGS_KEY, []);
function saveBooking(b: SavedBooking) { store.set(BOOKINGS_KEY, [b, ...savedBookings().filter((x) => x.ref !== b.ref)].slice(0, 20)); }

/** Read the private key from "#k=…", keep it on this phone, and take it out of the address bar. */
let fromHash: { path: string; key: string } | null = null; // survives a remount after the hash is gone
function useHashKey(fallback: () => string | null): string | null {
  const [key] = useState(() => {
    const m = /[#&]k=([^&]+)/.exec(window.location.hash);
    if (m) {
      fromHash = { path: window.location.pathname, key: decodeURIComponent(m[1]) };
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
    }
    if (fromHash && fromHash.path === window.location.pathname) return fromHash.key;
    return fallback();
  });
  return key;
}

const photoUrl = (p: Photo, want = 320) => (p.variants.find((v) => v.width >= want) ?? p.variants[p.variants.length - 1])?.url ?? p.src;
const waLink = (phone: string, text: string) => `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;

function useSkill() {
  const { pick } = useLang();
  return (k: string) => { const s = SKILLS[k]; return s ? pick(s.en, s.te) : k; };
}
function useDayLabel() {
  const { lang } = useLang();
  return (iso: string, long = false) => {
    const d = new Date(`${iso}T00:00:00+05:30`);
    const loc = lang === "te" ? "te-IN" : lang === "kn" ? "kn-IN" : "en-IN";
    return d.toLocaleDateString(loc, { timeZone: "Asia/Kolkata", weekday: long ? "long" : "short", day: "numeric", month: "short" });
  };
}
function useSlot() {
  const { pick } = useLang();
  return (s: string) => (SLOTS[s] ? pick(SLOTS[s][0], SLOTS[s][1]) : s);
}

function Avatar({ w, size = 64 }: { w: { name: string; photo: Photo | null }; size?: number }) {
  return w.photo
    ? <img className="hs-avatar" src={photoUrl(w.photo, size * 2)} alt="" width={size} height={size} />
    : <span className="hs-avatar hs-avatar-letter" style={{ width: size, height: size, fontSize: size / 2.4 }} aria-hidden="true">{w.name.trim()[0]?.toUpperCase()}</span>;
}

function Stars({ rating, count }: { rating: number | null; count: number }) {
  const { pick } = useLang();
  if (!rating) return <span className="small muted">{pick("New", "కొత్త")}</span>;
  return <span className="hs-stars" aria-label={`${rating} / 5`}>★ {rating.toFixed(1)} <span className="muted">({count})</span></span>;
}

const STATUS: Record<string, [string, string]> = {
  requested: ["Waiting for the worker to accept", "వర్కర్ ఒప్పుకోవాలి"],
  accepted: ["Accepted. The worker will come.", "ఒప్పుకున్నారు. వర్కర్ వస్తారు."],
  declined: ["The worker can't come", "వర్కర్ రాలేరు"],
  cancelled: ["Cancelled", "రద్దు చేశారు"],
  done: ["Work done", "పని పూర్తయింది"],
};
const WORKER_STATUS: Record<string, [string, string]> = {
  requested: ["New", "కొత్తది"], accepted: ["Accepted", "ఒప్పుకున్నారు"], declined: ["Declined", "వద్దన్నారు"],
  cancelled: ["Cancelled by resident", "వారు రద్దు చేశారు"], done: ["Done", "పూర్తయింది"],
};
function StatusPill({ s, worker = false }: { s: string; worker?: boolean }) {
  const { pick } = useLang();
  const t = (worker ? WORKER_STATUS : STATUS)[s];
  return <span className={`hs-status hs-${s}`}>{t ? pick(t[0], t[1]) : s}</span>;
}

/* ---------- common problems and search ---------- */

/** One-tap problems for each kind of work (they fill in "What is the problem?"). */
export const PROBLEMS: Record<string, [string, string][]> = {
  mechanic: [["Bike repair", "బైక్ రిపేర్"], ["Car repair", "కారు రిపేర్"], ["Flat tyre", "టైర్ పంక్చర్"]],
  plumber: [["Tap leaking", "కుళాయి కారుతోంది"], ["Pipe burst or leak", "పైపు పగిలింది / లీక్"], ["Toilet flush not working", "టాయిలెట్ ఫ్లష్ పనిచేయడం లేదు"], ["Drain blocked", "డ్రైనేజ్ బ్లాక్ అయింది"], ["Water tank fitting", "నీళ్ల ట్యాంక్ ఫిట్టింగ్"]],
  electrician: [["Fan not working", "ఫ్యాన్ తిరగడం లేదు"], ["Switch or socket repair", "స్విచ్ / సాకెట్ రిపేర్"], ["New light fitting", "కొత్త లైట్ ఫిట్టింగ్"], ["Wiring problem", "వైరింగ్ సమస్య"], ["Inverter connection", "ఇన్వర్టర్ కనెక్షన్"]],
  carpenter: [["Door not closing", "తలుపు మూసుకోవడం లేదు"], ["Furniture repair", "ఫర్నిచర్ రిపేర్"], ["New shelf or cupboard", "కొత్త అలమారా"], ["Lock fitting", "తాళం ఫిట్టింగ్"]],
  painter: [["Paint one room", "ఒక గది పెయింట్"], ["Full house painting", "ఇల్లంతా పెయింట్"], ["Damp patch on wall", "గోడ మీద తేమ మచ్చ"], ["Gate or grill painting", "గేటు / గ్రిల్ పెయింట్"]],
  mason: [["Wall crack", "గోడ పగులు"], ["Floor tiles", "ఫ్లోర్ టైల్స్"], ["Plastering", "ప్లాస్టరింగ్"], ["Small construction work", "చిన్న నిర్మాణ పని"]],
  "ac-repair": [["AC not cooling", "AC చల్లగా లేదు"], ["AC service", "AC సర్వీస్"], ["AC fitting", "AC ఫిట్టింగ్"], ["Water dripping from AC", "AC నుంచి నీళ్లు కారుతున్నాయి"]],
  "appliance-repair": [["Fridge not cooling", "ఫ్రిజ్ చల్లగా లేదు"], ["Washing machine not working", "వాషింగ్ మెషిన్ పనిచేయడం లేదు"], ["TV repair", "టీవీ రిపేర్"], ["Mixer or grinder repair", "మిక్సీ / గ్రైండర్ రిపేర్"]],
  "borewell-motor": [["Motor not starting", "మోటార్ ఆన్ అవ్వడం లేదు"], ["Less water from borewell", "బోరులో నీళ్లు తక్కువ"], ["Motor rewinding", "మోటార్ రివైండింగ్"], ["Starter repair", "స్టార్టర్ రిపేర్"]],
  welder: [["Gate repair", "గేటు రిపేర్"], ["New grill", "కొత్త గ్రిల్"], ["Window frame", "కిటికీ ఫ్రేమ్"]],
  "house-cleaning": [["Full house cleaning", "ఇల్లంతా శుభ్రం"], ["Kitchen cleaning", "వంటగది శుభ్రం"], ["Bathroom cleaning", "బాత్రూమ్ శుభ్రం"], ["Cleaning before a festival", "పండుగ ముందు శుభ్రం"]],
  "pest-control": [["Cockroaches", "బొద్దింకలు"], ["Termites", "చెదలు"], ["Mosquitoes", "దోమలు"], ["Rats", "ఎలుకలు"]],
  beautician: [["Bridal makeup", "పెళ్లి మేకప్"], ["Facial", "ఫేషియల్"], ["Haircut", "హెయిర్ కట్"], ["Threading or waxing", "థ్రెడింగ్ / వ్యాక్సింగ్"]],
  mehendi: [["Bridal mehendi", "పెళ్లి మెహందీ"], ["Function mehendi", "శుభకార్యానికి మెహందీ"], ["Simple design", "సింపుల్ డిజైన్"]],
  cook: [["Cooking for a function", "శుభకార్యానికి వంట"], ["Daily cook", "రోజూ వంట"], ["Festival sweets", "పండుగ స్వీట్లు"]],
  driver: [["Local trip", "లోకల్ ట్రిప్"], ["Outstation trip", "బయటి ఊరి ట్రిప్"], ["Daily driver", "రోజూ డ్రైవర్"]],
  tailor: [["Blouse stitching", "బ్లౌజ్ కుట్టడం"], ["Alterations", "ఆల్టరేషన్"], ["School uniform", "స్కూల్ యూనిఫాం"], ["Kids' clothes", "పిల్లల బట్టలు"]],
};

/** Extra words people type for each kind of work (English, Telugu and common Tenglish). */
const WORDS: Record<string, string> = {
  mechanic: "motorbike scooter puncture mechanic bike car tyre garage మెకానిక్ ಬೈಕ್ ಕಾರು ಮೆಕ್ಯಾನಿಕ್",
  plumber: "tap pipe leak water toilet flush drain tank bathroom kulai kolai nalla కుళాయి పైపు నీళ్లు ట్యాంక్ లీక్",
  electrician: "fan light switch socket wire wiring current power shock mcb bulb tubelight inverter ఫ్యాన్ లైట్ కరెంట్ వైరు స్విచ్",
  carpenter: "door wood furniture cupboard table chair lock shelf window తలుపు చెక్క కుర్చీ",
  painter: "paint colour color wall damp whitewash పెయింట్ రంగు సున్నం",
  mason: "wall crack tiles floor cement plaster brick construction గోడ టైల్స్ సిమెంట్",
  "ac-repair": "ac air conditioner cooling gas service ఏసీ",
  "appliance-repair": "fridge refrigerator washing machine tv mixer grinder oven geyser ఫ్రిజ్ టీవీ మిక్సీ",
  "borewell-motor": "motor bore borewell pump starter water సబ్మెర్సిబుల్ మోటార్ బోరు",
  welder: "gate grill iron welding steel గేటు గ్రిల్ వెల్డింగ్",
  "house-cleaning": "clean cleaning dust sweep deep wash శుభ్రం క్లీనింగ్",
  "pest-control": "cockroach termite mosquito rat bug ants pest బొద్దింక చెదలు దోమ ఎలుక చీమలు",
  beautician: "makeup facial hair parlour bridal threading wax మేకప్ పార్లర్",
  mehendi: "mehndi henna gorintaku గోరింటాకు",
  cook: "cook food catering function vanta వంట భోజనం",
  driver: "driver car trip drive డ్రైవర్ కారు",
  tailor: "stitch stitching blouse dress uniform alteration కుట్టు బ్లౌజ్",
};

const STOP = new Set(["not", "no", "is", "are", "the", "a", "an", "my", "in", "on", "of", "for", "and", "to", "it", "working", "work", "repair", "problem", "need", "new", "fix", "broken", "please", "help", "at", "home", "house", "కావాలి", "లేదు", "పనిచేయడం", "రిపేర్", "సమస్య"]);

export function matchSkills(q: string): string[] {
  const words = q.toLowerCase().split(/[\s,.;]+/).filter((w) => w.length >= 2 && !STOP.has(w));
  if (!words.length) return [];
  const scored = Object.keys(SKILLS).map((k) => {
    const hay = [SKILLS[k].en, SKILLS[k].te, HS_KN[SKILLS[k].en] ?? "", WORDS[k] ?? "", HS_KN_WORDS[k] ?? "",
      ...(PROBLEMS[k] ?? []).flatMap(([en, te]) => [en, te, HS_KN[en] ?? ""])].join(" ").toLowerCase();
    const tokens = new Set(hay.split(/[\s,/()&.'-]+/));
    return [k, words.filter((w) => (w.length < 4 ? tokens.has(w) : hay.includes(w))).length] as const;
  });
  return scored.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 4);
}

/* ---------- list ---------- */

type ListWorker = Worker & { next_free: { day: string; slot: string } | null };
type Sort = "best" | "rating" | "soon";

export function HomeServices() {
  const { pick, pickKn, lang } = useLang();
  const city = useOoru().town.slug === "bengaluru";
  const [selectedArea, setArea] = useMyArea();

  const skillName = useSkill();
  useTitle(pick("Home services: plumber, electrician and more", "ఇంటి సేవలు: ప్లంబర్, ఎలక్ట్రీషియన్ ఇంకా"));
  const [params, setParams] = useSearchParams();
  const area = city ? selectedArea : "";
  const skill = params.get("skill") ?? "";
  const verified = city && params.get("verified") === "1";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("best");
  const q = useQuery({
    queryKey: ["home-services", skill, area, verified],
    queryFn: () => request<{ skills: string[]; counts: Record<string, number>; workers: ListWorker[] }>("/home-services", { params: { skill: skill || undefined, area: area || undefined, verified: verified ? "true" : undefined } }),
  });
  const mine = useMemo(savedBookings, []);
  const workerKey = store.get<string | null>(WORKER_KEY, null);
  const skills = q.data?.skills ?? Object.keys(SKILLS);
  const matches = useMemo(() => matchSkills(query), [query]);
  const choose = (k: string) => {
    setParams({...(params.has("area") ? {area} : {}), ...(k ? {skill:k} : {}), ...(verified ? {verified:"1"} : {})}, {replace:true});
    setQuery("");
    if (k) setTimeout(() => document.getElementById("hs-workers")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const workers = useMemo(() => {
    const list = [...(q.data?.workers ?? [])];
    const when = (w: ListWorker) => (w.next_free ? `${w.next_free.day} ${w.next_free.slot}` : "9");
    if (sort === "rating") list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.rating_count - a.rating_count);
    if (sort === "soon") list.sort((a, b) => when(a).localeCompare(when(b)));
    return list;
  }, [q.data, sort]);
  const steps: [string, string, string][] = [
    ["🔍", "Choose the work", "పని ఎంచుకోండి"],
    ["🗓️", "Pick a day and time", "రోజు, సమయం ఎంచుకోండి"],
    ["🏠", "Worker comes home. Pay after the work.", "పనివారు ఇంటికి వస్తారు. పని అయ్యాక డబ్బు ఇవ్వండి."],
  ];

  return (
    <div className="wrap" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <section className="hs-hero">
        <p className="hs-eyebrow">{pick("Home services", "ఇంటి సేవలు")}</p>
        <h1>{pick("Trusted workers at your doorstep", "నమ్మకమైన పనివారు మీ ఇంటికే")}</h1>
        <label htmlFor="hs-search" className="sr-only">{pick("What needs fixing?", "ఏం రిపేర్ చేయాలి?")}</label>
        <div className="hs-search">
          <span aria-hidden="true">🔍</span>
          <input id="hs-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off"
            placeholder={pick("What needs fixing? e.g. tap leaking, fan not working", "ఏం రిపేర్ చేయాలి? ఉదా: కుళాయి కారుతోంది, ఫ్యాన్")} />
        </div>
        {query.trim().length >= 2 && (
          <div className="hs-suggest" role="list" aria-live="polite">
            {matches.length === 0 && <p className="small muted" style={{ margin: 0 }}>{pick("No match. Pick from the list below.", "సరిపోలలేదు. కింది జాబితాలో ఎంచుకోండి.")}</p>}
            {matches.map((k) => (
              <button key={k} type="button" role="listitem" className="hs-suggest-item" onClick={() => choose(k)}>
                <span className="hs-skill-icon" aria-hidden="true">{SKILLS[k].icon}</span>
                <span><strong>{skillName(k)}</strong><span className="small muted"> · {q.data?.counts[k] ? pickKn(`${q.data.counts[k]} ಜನ ಲಭ್ಯ`, `${q.data.counts[k]} available`, `${q.data.counts[k]} మంది ఉన్నారు`) : pick("none yet", "ఇంకా ఎవరూ లేరు")}</span></span>
                <span aria-hidden="true" className="hs-go">›</span>
              </button>))}
          </div>)}
        <ol className="hs-how">
          {steps.map(([icon, en, te], i) => <li key={i}><span className="hs-how-icon" aria-hidden="true">{icon}</span><span><strong>{i + 1}.</strong> {pick(en, te)}</span></li>)}
        </ol>
      </section>
      {city && <div className="my-4">
        <AreaBar share="/home-services" />
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="accent-emerald-800"
          checked={verified} onChange={e => setParams({...(params.has("area") ? {area} : {}), ...(skill ? {skill} : {}), ...(e.target.checked ? {verified:"1"} : {})}, {replace:true})} />
          {lang === "kn" ? "ಗುರುತಿನ ಚೀಟಿ ಪರಿಶೀಲಿಸಿದವರು ಮಾತ್ರ" : "ID-checked workers only"}</label>
      </div>}

      {params.has("bookings") && <h2 id="my-bookings">{lang==="kn" ? "ನನ್ನ ಬುಕಿಂಗ್‌ಗಳು" : "My bookings"}</h2>}
      {params.has("bookings") && !mine.length && <p>{lang==="kn" ? "ಈ ಸಾಧನದಲ್ಲಿ ಬುಕಿಂಗ್‌ಗಳಿಲ್ಲ." : "No bookings on this device yet."}</p>}
      {(mine.length > 0 || workerKey) && (
        <section className="hs-mine">
          {(params.has("bookings") ? mine : mine.slice(0, 3)).map((b) => (
            <Link key={b.ref} className="hs-mine-item" to={`/home-services/b/${b.ref}`}>
              <span className="hs-skill-icon" aria-hidden="true">{SKILLS[b.skill]?.icon}</span>
              <span style={{ minWidth: 0 }}><strong>{skillName(b.skill)} · {b.worker}</strong><span className="small muted"> {pick("My booking", "నా బుకింగ్")} {b.ref}</span></span>
              <span aria-hidden="true" className="hs-go">›</span>
            </Link>))}
          {workerKey && <Link className="hs-mine-item" to={"/home-services/my"}><span className="hs-skill-icon" aria-hidden="true">🧰</span><strong>{pick("My worker page", "నా వర్కర్ పేజీ")}</strong><span aria-hidden="true" className="hs-go">›</span></Link>}
        </section>)}

      <h2 className="h3" style={{ marginTop: 24 }}>{pick("All services", "అన్ని సేవలు")}</h2>
      <div className="hs-skills" role="list">
        {skills.map((k) => (
          <button key={k} type="button" role="listitem" className="hs-skill" aria-pressed={skill === k} onClick={() => choose(skill === k ? "" : k)}>
            <span className="hs-skill-icon" aria-hidden="true">{SKILLS[k]?.icon ?? "🔧"}</span>
            <span>{skillName(k)}</span>
            {q.data?.counts[k] ? <span className="hs-count">{q.data.counts[k]}</span> : null}
          </button>))}
      </div>

      <div id="hs-workers" className="hs-list-head">
        <h2 className="h3" style={{ margin: 0 }}>
          {skill ? <>{SKILLS[skill]?.icon} {skillName(skill)}</> : pick("All workers", "అందరు పనివారు")}
          {q.data && <span className="small muted"> · {pickKn(`${workers.length} ಜನ ಲಭ್ಯ`, `${workers.length} available`, `${workers.length} మంది`)}</span>}
        </h2>
        {skill && <button type="button" className="btn btn-quiet btn-small" onClick={() => choose("")}>✕ {pick("Show all", "అన్నీ చూపించు")}</button>}
      </div>
      {workers.length > 1 && (
        <div className="seg hs-sort" role="group" aria-label={pick("Sort", "క్రమం")}>
          {([["best", "Recommended", "సిఫార్సు"], ["rating", "Top rated", "ఎక్కువ రేటింగ్"], ["soon", "Free soonest", "త్వరగా ఖాళీ"]] as const).map(([k, en, te]) => (
            <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)}>{pick(en, te)}</button>))}
        </div>)}

      {q.isLoading && <div className="hs-grid">{[0, 1, 2].map((i) => <div key={i} className="hs-card hs-skeleton" aria-hidden="true" />)}</div>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {q.data && workers.length === 0 && (
        <div className="panel panel-mist" style={{ marginTop: 12 }}>
          {area || verified ? <div className="mb-4">
            <p>{lang === "kn" ? "ಈ ಆಯ್ಕೆಗಳಿಗೆ ಹೊಂದುವ ಸೇವಾದಾರರು ಸಿಗಲಿಲ್ಲ." : "No workers match these filters."}</p>
            {area && <button className="btn btn-small" onClick={() => params.has("area") ? setParams({...Object.fromEntries(params),area:""}) : setArea("")}>
              {lang === "kn" ? "ಇಡೀ ಬೆಂಗಳೂರಿನಲ್ಲಿ ಹುಡುಕಿ" : "Search all Bengaluru"}</button>}
          </div> : <p style={{ marginTop: 0 }}><strong>{skill ? pickKn(`ಇನ್ನೂ ಯಾವ ${skillName(skill)} ಸೇರಿಲ್ಲ.`, `No ${skillName(skill).toLowerCase()} has joined yet.`, `ఇంకా ${skillName(skill)} ఎవరూ చేరలేదు.`) : pick("No workers have joined yet.", "ఇంకా పనివారు ఎవరూ చేరలేదు.")}</strong></p>}
          {city && <DirectoryFallback category={SKILLS[skill]?.en ?? "Home services"} />}
          <p className="small">{pick("Know a good worker? Send them this page so they can join for free.", "మంచి పనివారు తెలుసా? ఉచితంగా చేరడానికి ఈ పేజీ వారికి పంపండి.")}</p>
          <a className="btn btn-small" href={`https://wa.me/?text=${encodeURIComponent(pick("Get home-service bookings from people in our town on Mana Ooru, free: ", "మన ఊరులో మా ఊరి వారి నుండి ఇంటి పని బుకింగ్‌లు ఉచితంగా పొందండి: ") + shareLink("/home-services/join", lang))}`} target="_blank" rel="noreferrer">
            {pick("Send on WhatsApp", "వాట్సాప్‌లో పంపండి")}</a>
        </div>
      )}
      <div className="hs-grid">
        {workers.map((w) => <WorkerCard key={w.id} w={w} skill={skill} />)}
      </div>

      <section className="hs-trust">
        {([["📞", "Every worker is called by our team before they show here. ✓ means we have also seen an ID.", "ఇక్కడ కనిపించే ముందు ప్రతి పనివారికి మా టీమ్ కాల్ చేస్తుంది. ✓ అంటే ID కూడా చూశాం."],
          ["🔒", "Your address goes to the worker only after they accept.", "వర్కర్ ఒప్పుకున్నాకే మీ అడ్రస్ వారికి కనిపిస్తుంది."],
          ["₹", "No booking fee, no commission. Agree the price with the worker and pay them after the work.", "బుకింగ్ ఫీజు లేదు, కమీషన్ లేదు. ధర వర్కర్‌తో మాట్లాడుకుని పని అయ్యాక ఇవ్వండి."],
          ["⭐", "Rate the work afterwards so neighbours can choose well.", "తర్వాత రేటింగ్ ఇవ్వండి, పొరుగువారికి సహాయం అవుతుంది."]] as const).map(([icon, en, te]) => (
          <div key={icon} className="hs-trust-item"><span className="hs-how-icon" aria-hidden="true">{icon}</span><span className="small">{pick(en, te)}</span></div>))}
      </section>
      <div className="hs-join-cta">
        <div><strong>{pick("Are you a plumber, electrician or other worker?", "మీరు ప్లంబర్, ఎలక్ట్రీషియన్ లేదా ఇతర పనివారా?")}</strong>
          <div className="small muted">{pick("Join free and get bookings from homes in your town.", "ఉచితంగా చేరి మీ ఊరి ఇళ్ల నుండి బుకింగ్‌లు పొందండి.")}</div></div>
        <Link className="btn btn-small" to={"/home-services/join"}>🧰 {pick("Join free", "ఉచితంగా చేరండి")}</Link>
      </div>
    </div>
  );
}

function FreeBadge({ next }: { next: { day: string; slot: string } | null }) {
  const { pick, pickKn } = useLang();
  const dayLabel = useDayLabel();
  const slotLabel = useSlot();
  if (!next) return <span className="hs-free hs-free-none">{pick("Fully booked this week", "ఈ వారం ఖాళీ లేదు")}</span>;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const day = next.day === today ? pick("today", "ఈరోజు") : next.day === tomorrow ? pick("tomorrow", "రేపు") : dayLabel(next.day);
  return <span className="hs-free">● {pickKn(`${day} ${slotLabel(next.slot)} ಲಭ್ಯ`, `Free ${day}, ${slotLabel(next.slot)}`, `${day} ${slotLabel(next.slot)} ఖాళీ`)}</span>;
}

function WorkerCard({ w, skill }: { w: ListWorker; skill: string }) {
  const { pick, pickKn } = useLang();
  const skillName = useSkill();
  const to = `/home-services/w/${w.id}${skill ? `?skill=${skill}` : ""}`;
  return (
    <article className="hs-card">
      <Link to={to} className="hs-card-top">
        <Avatar w={w} />
        <div style={{ minWidth: 0 }}>
          <h3 className="hs-name">{w.name}{w.verified && <span className="hs-verified" title={pick("ID checked", "ID చూశాం")}>✓</span>}</h3>
          <div className="small">{w.skills.map((s) => `${SKILLS[s]?.icon ?? ""} ${skillName(s)}`).join(" · ")}</div>
          <div className="small muted">{[w.area, w.years ? pickKn(`${w.years} ವರ್ಷ`, `${w.years} yrs`, `${w.years} ఏళ్లు`) : null, w.jobs_done ? pickKn(`ಇಲ್ಲಿ ${w.jobs_done} ಕೆಲಸ`, `${w.jobs_done} jobs here`, `ఇక్కడ ${w.jobs_done} పనులు`) : null].filter(Boolean).join(" · ")}</div>
          <FreeBadge next={w.next_free} />
        </div>
      </Link>
      <div className="hs-card-foot">
        <Stars rating={w.rating} count={w.rating_count} />
        {w.charges && <span className="small hs-charges">{w.charges}</span>}
        <Link className="btn btn-small" to={to}>{pick("Book", "బుక్")}</Link>
      </div>
    </article>
  );
}

/* ---------- worker profile and booking ---------- */

export function ServiceWorkerPage() {
  const { id } = useParams();
  const { pick, pickKn } = useLang();
  const skillName = useSkill();
  const q = useQuery({ queryKey: ["home-service-worker", id], queryFn: () => request<Worker & { days: Day[]; reviews: Review[] }>(`/home-services/workers/${id}`) });
  useTitle(q.data ? `${q.data.name}: ${q.data.skills.map((s) => SKILLS[s]?.en ?? s).join(", ")}` : pick("Home services", "ఇంటి సేవలు"));
  if (q.isLoading) return <div className="wrap" style={{ paddingTop: 24 }}><p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p></div>;
  if (q.isError || !q.data) return (
    <div className="wrap" style={{ paddingTop: 24 }}>
      <p className="error-box" role="alert">{q.error?.message ?? pick("Worker not found.", "వర్కర్ కనిపించలేదు.")}</p>
      <Link to={"/home-services"}>← {pick("All workers", "అందరు పనివారు")}</Link>
    </div>);
  const w = q.data;
  return (
    <div className="wrap" style={{ paddingTop: 16, paddingBottom: 40, maxWidth: 820 }}>
      <p className="small"><Link to={"/home-services"}>← {pick("All workers", "అందరు పనివారు")}</Link></p>
      <section className="panel hs-profile">
        <Avatar w={w} size={96} />
        <div style={{ minWidth: 0 }}>
          <h1 className="hs-name" style={{ fontSize: "1.5rem" }}>{w.name}{w.verified && <span className="hs-verified" title={pick("ID checked", "ID చూశాం")}>✓</span>}</h1>
          <div>{w.skills.map((s) => `${SKILLS[s]?.icon ?? ""} ${skillName(s)}`).join(" · ")}</div>
          <div className="small muted">{[w.area, w.years ? pickKn(`${w.years} ವರ್ಷಗಳ ಅನುಭವ`, `${w.years} years' experience`, `${w.years} ఏళ్ల అనుభవం`) : null, w.jobs_done ? pickKn(`ಇಲ್ಲಿ ${w.jobs_done} ಕೆಲಸ ಮಾಡಿದ್ದಾರೆ`, `${w.jobs_done} jobs done here`, `ఇక్కడ ${w.jobs_done} పనులు చేశారు`) : null].filter(Boolean).join(" · ")}</div>
          <div style={{ marginTop: 6 }}><Stars rating={w.rating} count={w.rating_count} /></div>
          {w.charges && <p className="small" style={{ margin: "6px 0 0" }}><strong>{pick("Charges", "ఛార్జీలు")}:</strong> {w.charges}</p>}
        </div>
      </section>
      {w.about && <p style={{ whiteSpace: "pre-wrap" }}>{w.about}</p>}
      <BookingForm w={w} />
      {w.reviews.length > 0 && (
        <section style={{ marginTop: 24 }}>
          <h2 className="h3">{pick("What neighbours said", "పొరుగువారు ఏమన్నారు")}</h2>
          <ul className="hs-reviews">
            {w.reviews.map((r, i) => (
              <li key={i}><span className="hs-stars">{"★".repeat(r.stars)}<span className="muted">{"★".repeat(5 - r.stars)}</span></span>
                {r.review && <p style={{ margin: "4px 0" }}>{r.review}</p>}
                <span className="small muted">{r.name && `${r.name} · `}{skillName(r.skill)}</span>
                <div><ReportButton kind="review" id={r.id} author={r.author} name={r.name} /></div></li>))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SlotPicker({ days, day, slot, onPick }: { days: Day[]; day: string; slot: string; onPick: (d: string, s: string) => void }) {
  const { pick } = useLang();
  const dayLabel = useDayLabel();
  const slotLabel = useSlot();
  const current = days.find((d) => d.day === day) ?? days[0];
  const freeIn = (d: Day) => Object.values(d.slots).filter((s) => s === "free").length;
  return (
    <>
      <div className="hs-days" role="radiogroup" aria-label={pick("Day", "రోజు")}>
        {days.map((d, i) => (
          <button key={d.day} type="button" role="radio" aria-checked={current?.day === d.day} className="hs-day" disabled={freeIn(d) === 0}
            onClick={() => onPick(d.day, "")}>
            <strong>{i === 0 ? pick("Today", "ఈరోజు") : i === 1 ? pick("Tomorrow", "రేపు") : dayLabel(d.day).split(",")[0]}</strong>
            <span className="small">{dayLabel(d.day)}</span>
          </button>))}
      </div>
      {current && (
        <div className="hs-slots" role="radiogroup" aria-label={pick("Time", "సమయం")}>
          {Object.entries(current.slots).map(([s, st]) => (
            <button key={s} type="button" role="radio" aria-checked={slot === s} className="hs-slot" disabled={st !== "free"} onClick={() => onPick(current.day, s)}>
              <span>{slotLabel(s)}</span>
              {st !== "free" && <span className="small muted">{st === "taken" ? pick("Booked", "బుక్ అయింది") : st === "off" ? pick("Day off", "సెలవు") : pick("Over", "అయిపోయింది")}</span>}
            </button>))}
        </div>
      )}
    </>
  );
}

function BookingForm({ w }: { w: Worker & { days: Day[] } }) {
  const { pick, pickKn } = useLang();
  const skillName = useSkill();
  const dayLabel = useDayLabel();
  const slotLabel = useSlot();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const asked = params.get("skill");
  const [step, setStep] = useState(0);
  const [skill, setSkill] = useState(asked && w.skills.includes(asked) ? asked : w.skills[0]);
  const firstFree = w.days.find((d) => Object.values(d.slots).includes("free"));
  const [day, setDay] = useState(firstFree?.day ?? w.days[0]?.day ?? "");
  const [slot, setSlot] = useState("");
  const last = store.get<{ name?: string; phone?: string; area?: string; address?: string }>("hs-me", {});
  const [f, setF] = useState({ name: last.name ?? "", phone: last.phone ?? "", area: last.area ?? "", address: last.address ?? "", problem: "", website: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const m = useMutation({
    mutationFn: () => request<{ reference: string; key: string; worker: { name: string; phone: string } }>("/home-services/bookings", {
      method: "POST", body: { worker_id: w.id, skill, day, slot, ...f, area: f.area || null, address: f.address || null } }),
    onSuccess: (r) => {
      store.set("hs-me", { name: f.name, phone: f.phone, area: f.area, address: f.address });
      saveBooking({ ref: r.reference, key: r.key, worker: r.worker.name, phone: r.worker.phone, skill, day, slot });
      qc.invalidateQueries({ queryKey: ["home-service-worker", String(w.id)] });
      navigate(`/home-services/b/${r.reference}?new=1`);
    },
    onError: (e: Error & { status?: number }) => {
      qc.invalidateQueries({ queryKey: ["home-service-worker", String(w.id)] });
      if (/slot|day|booked/i.test(e.message)) { setSlot(""); setStep(1); } // the time went: choose again
    },
  });
  const first = w.name.split(" ")[0];
  const problems = PROBLEMS[skill] ?? [];
  const toggleProblem = (text: string) => setF((x) => {
    const parts = x.problem.split(/,\s*/).map((t) => t.trim()).filter(Boolean);
    const next = parts.includes(text) ? parts.filter((t) => t !== text) : [...parts, text];
    return { ...x, problem: next.join(", ") };
  });
  const phoneOk = f.phone.replace(/\D/g, "").slice(-10).length === 10;
  const available=w.days.flatMap(d=>Object.entries(d.slots).filter(([,state])=>state==="free")
    .map(([time])=>({date:d.day,time}))).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const validSlot=available.some(x=>x.date===day&&x.time===slot);
  const canNext = [f.problem.trim().length >= 5, validSlot, f.name.trim().length >= 2 && phoneOk && validSlot, validSlot][step];
  const titles: [string, string][] = [["Problem", "సమస్య"], ["Time", "సమయం"], ["Your details", "మీ వివరాలు"], ["Confirm", "నిర్ధారించండి"]];
  const next = () => { if (!canNext) return; if (step < 3) { setStep(step + 1); document.getElementById("hs-book")?.scrollIntoView({ behavior: "smooth", block: "start" }); } else m.mutate(); };

  return (
    <form id="hs-book" className="form panel hs-book" onSubmit={(e: FormEvent) => { e.preventDefault(); next(); }}>
      <h2 className="h3" style={{ marginTop: 0 }}>{pickKn(`${first} ಅವರನ್ನು ಬುಕ್ ಮಾಡಿ`, `Book ${first}`, `${first} ని బుక్ చేయండి`)}</h2>
      <ol className="hs-steps" aria-label={pick("Steps", "దశలు")}>
        {titles.map(([en, te], i) => (
          <li key={i} className={i < step ? "done" : i === step ? "now" : ""} aria-current={i === step ? "step" : undefined}>
            <button type="button" disabled={i > step} onClick={() => setStep(i)}><span className="hs-step-n">{i < step ? "✓" : i + 1}</span><span className="hs-step-t">{pick(en, te)}</span></button>
          </li>))}
      </ol>

      {step>0&&slot&&!validSlot&&<p role="alert">{pick("This slot is no longer available. Choose another time.","మరో సమయం ఎంచుకోండి.")}</p>}
      {step===0&&<section className="rounded-2xl bg-leaf-50 p-4">
        <strong>{pickKn("ಮುಂದಿನ ಸಮಯಗಳು","Next available times","మొదటి ఖాళీ సమయాలు")}</strong>
        <p className="small">{pickKn("ಸಮಯ ಆರಿಸಿ. ದೃಢೀಕರಣ ಬಾಕಿ.","Pick a time now or choose later. This does not reserve it.","సమయం ఎంచుకోండి. ఇది బుకింగ్ కాదు.")}</p>
        <div className="hs-chips">
          {available.slice(0,3).map(({date,time})=><button type="button" className="chip" key={date+time}
            aria-pressed={date===day&&time===slot} onClick={()=>{setDay(date);setSlot(time);}}>
            {dayLabel(date)} · {slotLabel(time)}
          </button>)}
          {!available.length&&<Link to={"/home-services?skill="+encodeURIComponent(skill)}>{pick("Try another worker","మరొకరిని చూడండి")} →</Link>}
        </div>
      </section>}
      {step === 0 && <>
        {w.skills.length > 1 && (
          <div className="field"><span className="label">{pick("What work?", "ఏ పని?")}</span>
            <div className="hs-chips">
              {w.skills.map((s) => <button key={s} type="button" className="chip" aria-pressed={skill === s} onClick={() => { setSkill(s); setF((x) => ({ ...x, problem: "" })); }}>{SKILLS[s]?.icon} {skillName(s)}</button>)}
            </div></div>)}
        {problems.length > 0 && (
          <div className="field"><span className="label">{pick("Tap what's wrong", "సమస్యను నొక్కండి")}</span>
            <div className="hs-chips">
              {problems.map(([en, te]) => { const text = pick(en, te); return (
                <button key={en} type="button" className="chip" aria-pressed={f.problem.split(/,\s*/).includes(text)} onClick={() => toggleProblem(text)}>{text}</button>); })}
            </div></div>)}
        <div className="field"><label htmlFor="hs-problem">{pick("Tell a little more (optional if you tapped above)", "ఇంకొంచెం చెప్పండి")}</label>
          <textarea id="hs-problem" className="input" rows={3} value={f.problem} onChange={set("problem")} maxLength={600}
            placeholder={pick("e.g. Kitchen tap leaking since yesterday", "ఉదా: నిన్నటి నుంచి వంటగది కుళాయి కారుతోంది")} /></div>
      </>}

      {step === 1 && (
        <div className="field"><span className="label">{pickKn(`${first} ಯಾವಾಗ ಬರಬೇಕು?`, `When should ${first} come?`, `${first} ఎప్పుడు రావాలి?`)}</span>
          <SlotPicker days={w.days} day={day} slot={slot} onPick={(d, s) => { setDay(d); setSlot(s); }} /></div>)}

      {step === 2 && <>
        <div className="hs-two">
          <div className="field"><label htmlFor="hs-name">{pick("Your name", "మీ పేరు")}</label>
            <input id="hs-name" className="input" value={f.name} onChange={set("name")} required minLength={2} maxLength={80} autoComplete="name" /></div>
          <div className="field"><label htmlFor="hs-phone">{pick("Your mobile", "మీ మొబైల్")}</label>
            <input id="hs-phone" className="input" type="tel" inputMode="numeric" value={f.phone} onChange={set("phone")} required autoComplete="tel" placeholder="98xxxxxxxx" /></div>
        </div>
        <div className="field"><label htmlFor="hs-area">{pick("Area or colony", "ఏరియా లేదా కాలనీ")}</label>
          <input id="hs-area" className="input" value={f.area} onChange={set("area")} maxLength={120} /></div>
        <div className="field"><label htmlFor="hs-address">🔒 {pick("House address (shown to the worker only after they accept)", "ఇంటి అడ్రస్ (వర్కర్ ఒప్పుకున్నాకే చూపిస్తాం)")}</label>
          <input id="hs-address" className="input" value={f.address} onChange={set("address")} maxLength={240} autoComplete="street-address" /></div>
      </>}

      {step === 3 && (
        <div className="hs-summary">
          <div className="hs-card-top"><Avatar w={w} size={48} /><div><strong>{w.name}</strong><div className="small">{SKILLS[skill]?.icon} {skillName(skill)}</div></div></div>
          <dl className="hs-dl">
            <dt>{pick("Problem", "సమస్య")}</dt><dd>{f.problem} <button type="button" className="hs-link" onClick={() => setStep(0)}>{pick("Change", "మార్చు")}</button></dd>
            <dt>{pick("When", "ఎప్పుడు")}</dt><dd>{dayLabel(day, true)}, {slotLabel(slot)} <button type="button" className="hs-link" onClick={() => setStep(1)}>{pick("Change", "మార్చు")}</button></dd>
            <dt>{pick("You", "మీరు")}</dt><dd>{[f.name, f.phone, f.area, f.address].filter(Boolean).join(", ")} <button type="button" className="hs-link" onClick={() => setStep(2)}>{pick("Change", "మార్చు")}</button></dd>
            <dt>{pick("Price", "ధర")}</dt><dd>{w.charges ?? pick("Agree with the worker before work starts", "పని మొదలయ్యే ముందు మాట్లాడుకోండి")}</dd>
          </dl>
          <p className="small muted" style={{ margin: 0 }}>{pick("Free to book. You pay the worker directly, after the work. You can cancel any time before they come.",
            "బుకింగ్ ఉచితం. పని అయ్యాక నేరుగా వర్కర్‌కే డబ్బు ఇవ్వండి. వారు రాకముందు ఎప్పుడైనా రద్దు చేయవచ్చు.")}</p>
        </div>)}

      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div className="hs-book-nav">
        {step > 0 && <button type="button" className="btn btn-quiet" onClick={() => setStep(step - 1)}>← {pick("Back", "వెనక్కి")}</button>}
        <button className="btn hs-next" disabled={!canNext || m.isPending}>
          {step < 3 ? <>{pick("Next", "తర్వాత")}: {pick(titles[step + 1][0], titles[step + 1][1])} →</> : m.isPending ? pick("Booking…", "బుక్ చేస్తోంది…") : <>✓ {pick("Confirm booking", "బుకింగ్ నిర్ధారించండి")}</>}
        </button>
      </div>
      {step === 1 && slot && <p className="small" style={{ margin: "8px 0 0" }}>{pick("Chosen", "ఎంచుకున్నది")}: <strong>{dayLabel(day, true)}, {slotLabel(slot)}</strong></p>}
    </form>
  );
}

function Tracker({ status, stars, when, first }: { status: string; stars: number | null; when: string; first: string }) {
  const { pick, pickKn } = useLang();
  if (status === "declined" || status === "cancelled") return <StatusPill s={status} />;
  const at = { requested: 1, accepted: 2, done: stars == null ? 3 : 4 }[status] ?? 1;
  const steps: [string, string][] = [["Booked", "బుక్ అయింది"], ["Accepted", "ఒప్పుకున్నారు"], ["Work done", "పని పూర్తి"], ["Rated", "రేటింగ్"]];
  const nextText: Record<number, [string, string]> = {
    1: [`Waiting for ${first} to accept. Send a WhatsApp so they see it quickly. This page updates by itself.`, `${first} ఒప్పుకోవాలి. త్వరగా చూసేలా వాట్సాప్ పంపండి. ఈ పేజీ దానంతట అదే అప్‌డేట్ అవుతుంది.`],
    2: [`${first} will come on ${when}. They can now see your address and may call you. Agree the price before work starts.`, `${first} ${when} వస్తారు. ఇప్పుడు మీ అడ్రస్ వారికి కనిపిస్తుంది, కాల్ చేయవచ్చు. పని మొదలయ్యే ముందు ధర మాట్లాడుకోండి.`],
    3: ["Work done. Please rate it below. It helps neighbours.", "పని పూర్తయింది. కింద రేటింగ్ ఇవ్వండి. పొరుగువారికి సహాయం."],
    4: ["All done. Thank you!", "అంతా పూర్తయింది. ధన్యవాదాలు!"],
  };
  const nextKn: Record<number, string> = {
    1: `${first} ಒಪ್ಪಿಕೊಳ್ಳಬೇಕು. ಬೇಗ ನೋಡುವಂತೆ ವಾಟ್ಸಾಪ್ ಕಳುಹಿಸಿ. ಈ ಪುಟ ತಾನಾಗಿಯೇ ಅಪ್‌ಡೇಟ್ ಆಗುತ್ತದೆ.`,
    2: `${first} ${when} ಬರುತ್ತಾರೆ. ಈಗ ನಿಮ್ಮ ವಿಳಾಸ ಅವರಿಗೆ ಕಾಣುತ್ತದೆ, ಕರೆ ಮಾಡಬಹುದು. ಕೆಲಸ ಶುರುವಾಗುವ ಮೊದಲು ಬೆಲೆ ಮಾತನಾಡಿಕೊಳ್ಳಿ.`,
    3: HS_KN["Work done. Please rate it below. It helps neighbours."], 4: HS_KN["All done. Thank you!"],
  };
  return (
    <div className="hs-track">
      <ol>
        {steps.map(([en, te], i) => (
          <li key={i} className={i < at ? "done" : i === at ? "now" : ""}><span className="hs-step-n">{i < at ? "✓" : i + 1}</span><span className="small">{pick(en, te)}</span></li>))}
      </ol>
      <p className="small" style={{ margin: "10px 0 0" }}>{pickKn(nextKn[at], nextText[at][0], nextText[at][1])}</p>
    </div>
  );
}

/* ---------- resident's booking page ---------- */

export function ServiceBooking() {
  const { ref = "" } = useParams();
  const { pick, pickKn } = useLang();
  const skillName = useSkill();
  const dayLabel = useDayLabel();
  const slotLabel = useSlot();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const saved = savedBookings().find((b) => b.ref === ref.toUpperCase());
  const key = useHashKey(() => saved?.key ?? null);
  useTitle(pickKn(`ಬುಕಿಂಗ್ ${ref}`, `Booking ${ref}`, `బుకింగ్ ${ref}`));
  const qk = ["home-service-booking", ref];
  const q = useQuery({ queryKey: qk, enabled: !!key, refetchInterval: 60_000,
    queryFn: () => request<ResidentBooking>(`/home-services/bookings/${ref}`, { method: "POST", body: { key } }) });
  const act = useMutation({
    mutationFn: (body: { path: string; extra?: object }) => request<ResidentBooking>(`/home-services/bookings/${ref}${body.path}`, { method: "POST", body: { key, ...body.extra } }),
    onSuccess: (b) => qc.setQueryData(qk, b),
  });
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState("");
  useEffect(() => { // a booking opened from a shared link: keep it on this phone too
    if (key && q.data && !saved) saveBooking({ ref: q.data.reference, key, worker: q.data.worker.name, phone: q.data.worker.phone ?? "", skill: q.data.skill, day: q.data.day, slot: q.data.slot });
  }, [key, q.data, saved]);

  if (!key) return (
    <div className="wrap" style={{ paddingTop: 24 }}>
      <p className="panel panel-mist">{pick("Open this booking from the link on the phone you booked with.", "బుక్ చేసిన ఫోన్‌లోని లింక్‌తో ఈ బుకింగ్ తెరవండి.")}</p>
      <Link to={"/home-services"}>← {pick("Home services", "ఇంటి సేవలు")}</Link>
    </div>);
  const b = q.data;
  const phone = b?.worker.phone || saved?.phone || "";
  const when = b ? `${dayLabel(b.day, true)}, ${slotLabel(b.slot)}` : "";
  const waText = b ? pickKn(
    `ನಮಸ್ತೆ ${b.worker.name.split(" ")[0]} ಅವರೇ, ನಮ್ಮ ಊರಿನಲ್ಲಿ ${skillName(b.skill)} ಕೆಲಸಕ್ಕೆ ${when} ನಿಮ್ಮನ್ನು ಬುಕ್ ಮಾಡಿದ್ದೇನೆ. ಬುಕಿಂಗ್ ${b.reference}. ಸಮಸ್ಯೆ: ${b.problem}. ನಿಮ್ಮ ನಮ್ಮ ಊರು ಕೆಲಸಗಾರ ಪುಟದಲ್ಲಿ ಒಪ್ಪಿಕೊಳ್ಳಿ.`, `Namaste ${b.worker.name.split(" ")[0]}, I booked you on Mana Ooru for ${SKILLS[b.skill]?.en ?? b.skill} on ${when}. Booking ${b.reference}. Problem: ${b.problem}. Please accept it on your Mana Ooru worker page.`,
    `నమస్తే ${b.worker.name.split(" ")[0]} గారు, మన ఊరులో ${skillName(b.skill)} పనికి ${when} మిమ్మల్ని బుక్ చేశాను. బుకింగ్ ${b.reference}. సమస్య: ${b.problem}. మీ మన ఊరు వర్కర్ పేజీలో ఒప్పుకోండి.`) : "";
  const link = b ? siteUrl(`/home-services/b/${b.reference}`) + `#k=${encodeURIComponent(key)}` : "";

  return (
    <div className="wrap" style={{ paddingTop: 16, paddingBottom: 40, maxWidth: 720 }}>
      <p className="small"><Link to={"/home-services"}>← {pick("Home services", "ఇంటి సేవలు")}</Link></p>
      {q.isLoading && <p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {b && <>
        {params.get("new") && b.status === "requested" && (
          <div className="success" role="status" style={{ marginBottom: 16 }}>
            <p style={{ marginTop: 0 }}><strong>{pick("Booked! Now tell the worker.", "బుక్ అయింది! ఇప్పుడు వర్కర్‌కి చెప్పండి.")}</strong></p>
            <p className="small">{pick("Send them a WhatsApp message so they see it at once. This page is saved on this phone; you can open it from Home services any time.",
              "వెంటనే చూసేలా వాట్సాప్ మెసేజ్ పంపండి. ఈ పేజీ ఈ ఫోన్‌లో సేవ్ అయింది; ఎప్పుడైనా ఇంటి సేవల నుండి తెరవవచ్చు.")}</p>
            {phone && <a className="btn btn-small" href={waLink(phone, waText)} target="_blank" rel="noreferrer">{pick("Send on WhatsApp", "వాట్సాప్‌లో పంపండి")}</a>}
          </div>)}
        <section className="panel">
          <div className="hs-card-top" style={{ marginBottom: 12 }}>
            <Avatar w={b.worker} />
            <div>
              <h1 className="hs-name" style={{ fontSize: "1.3rem" }}>{b.worker.name}{b.worker.verified && <span className="hs-verified">✓</span>}</h1>
              <div className="small">{SKILLS[b.skill]?.icon} {skillName(b.skill)} · {b.reference}</div>
            </div>
          </div>
          <Tracker status={b.status} stars={b.stars} when={when} first={b.worker.name.split(" ")[0]} />
          <dl className="hs-dl">
            <dt>{pick("When", "ఎప్పుడు")}</dt><dd>{when}</dd>
            <dt>{pick("Problem", "సమస్య")}</dt><dd>{b.problem}</dd>
            {(b.area || b.address) && <><dt>{pick("Where", "ఎక్కడ")}</dt><dd>{[b.address, b.area].filter(Boolean).join(", ")}</dd></>}
            {b.worker_note && <><dt>{pick("Worker's note", "వర్కర్ నోట్")}</dt><dd>{b.worker_note}</dd></>}
          </dl>
          <div className="btn-row">
            {b.worker.phone && <a className="btn btn-small" href={`tel:${b.worker.phone}`}>📞 {pick("Call", "కాల్")}</a>}
            {phone && ["requested", "accepted"].includes(b.status) && <a className="btn btn-quiet btn-small" href={waLink(phone, waText)} target="_blank" rel="noreferrer">WhatsApp</a>}
            {["requested", "accepted"].includes(b.status) && (
              <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending}
                onClick={() => confirm(pick("Cancel this booking?", "ఈ బుకింగ్ రద్దు చేయాలా?")) && act.mutate({ path: "/cancel" })}>{pick("Cancel booking", "బుకింగ్ రద్దు")}</button>)}
            {["declined", "cancelled"].includes(b.status) && <Link className="btn btn-small" to={`/home-services?skill=${b.skill}`}>{pick("Find another worker", "వేరే పనివారిని చూడండి")}</Link>}
            {["done", "declined", "cancelled"].includes(b.status) && <Link className="btn btn-quiet btn-small" to={`/home-services/w/${b.worker.id}?skill=${b.skill}`}>↻ {pickKn(`${b.worker.name.split(" ")[0]} ಅವರನ್ನು ಮತ್ತೆ ಬುಕ್ ಮಾಡಿ`, `Book ${b.worker.name.split(" ")[0]} again`, `${b.worker.name.split(" ")[0]} ని మళ్లీ బుక్ చేయండి`)}</Link>}
          </div>
          {act.isError && <p className="error-box" role="alert">{act.error.message}</p>}
        </section>

        {b.status === "done" && b.stars == null && (
          <form className="panel" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); if (stars) act.mutate({ path: "/review", extra: { stars, review: review || null } }); }}>
            <h2 className="h3" style={{ marginTop: 0 }}>{pick("How was the work?", "పని ఎలా ఉంది?")}</h2>
            <div className="hs-rate" role="radiogroup" aria-label={pick("Stars", "స్టార్లు")}>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n}`} className={n <= stars ? "on" : ""} onClick={() => setStars(n)}>★</button>)}
            </div>
            <div className="field"><label htmlFor="hs-review">{pick("A few words for neighbours (optional)", "పొరుగువారికి రెండు మాటలు (ఐచ్ఛికం)")}</label>
              <textarea id="hs-review" className="input" rows={2} maxLength={400} value={review} onChange={(e) => setReview(e.target.value)} /></div>
            <button className="btn" disabled={!stars || act.isPending}>{pick("Send rating", "రేటింగ్ పంపండి")}</button>
          </form>)}
        {b.stars != null && <p className="panel panel-mist" style={{ marginTop: 16 }}>{pick("Thanks for rating", "రేటింగ్ ఇచ్చినందుకు ధన్యవాదాలు")}: <span className="hs-stars">{"★".repeat(b.stars)}</span></p>}

        <details className="small" style={{ marginTop: 16 }}>
          <summary>{pick("Open this booking on another phone", "వేరే ఫోన్‌లో ఈ బుకింగ్ తెరవండి")}</summary>
          <p>{pick("This private link opens the booking. Share it only with family.", "ఈ ప్రైవేట్ లింక్ బుకింగ్ తెరుస్తుంది. కుటుంబంతో మాత్రమే పంచుకోండి.")}</p>
          <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
        </details>
      </>}
    </div>
  );
}

/* ---------- worker joins ---------- */

export function JoinServices() {
  const areas = useAreas();
  const { pick, lang } = useLang();
  const skillName = useSkill();
  useTitle(pick("Join as a worker: get home-service bookings", "పనివారిగా చేరండి: ఇంటి పని బుకింగ్‌లు పొందండి"));
  const [f, setF] = useState({ name: "", phone: "", area: "", about: "", charges: "", years: "", website: "" });
  const [skills, setSkills] = useState<string[]>([]);
  const [agree, setAgree] = useState(false);
  const { file, choose, busy } = useShrunkPhoto();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const toggle = (k: string) => setSkills((xs) => xs.includes(k) ? xs.filter((x) => x !== k) : xs.length >= 4 ? xs : [...xs, k]);
  const m = useMutation({
    mutationFn: () => {
      const form = new FormData();
      for (const [k, v] of Object.entries(f)) if (v) form.append(k, v);
      form.append("skills", skills.join(","));
      form.append("lang", lang === "en" ? "en" : "te");
      form.append("agree", String(agree));
      if (file) form.append("photo", file);
      return request<{ reference: string; manage_key: string }>("/home-services/workers", { form });
    },
    onSuccess: (r) => store.set(WORKER_KEY, r.manage_key),
  });
  if (m.isSuccess) {
    const link = siteUrl("/home-services/my") + `#k=${encodeURIComponent(m.data.manage_key)}`;
    return (
      <div className="wrap" style={{ paddingTop: 20, paddingBottom: 40, maxWidth: 680 }}>
        <div className="success" role="status">
          <h1 className="h3" style={{ marginTop: 0 }}>{pick("Thank you! We will call you soon.", "ధన్యవాదాలు! త్వరలో మీకు కాల్ చేస్తాం.")}</h1>
          <p>{pick("Our team will call to check your details. After that your profile shows to residents and bookings start.",
            "మీ వివరాలు చూడడానికి మా టీమ్ కాల్ చేస్తుంది. తర్వాత మీ ప్రొఫైల్ అందరికీ కనిపిస్తుంది, బుకింగ్‌లు మొదలవుతాయి.")}</p>
          <p><strong>{pick("Your private link. Save it: this is where you accept bookings.", "మీ ప్రైవేట్ లింక్. సేవ్ చేసుకోండి: ఇక్కడే బుకింగ్‌లు ఒప్పుకోవాలి.")}</strong></p>
          <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
          <div className="btn-row" style={{ marginTop: 10 }}>
            <a className="btn btn-small" href={`https://wa.me/?text=${encodeURIComponent(pick("My Mana Ooru worker page: ", "నా మన ఊరు వర్కర్ పేజీ: ") + link)}`} target="_blank" rel="noreferrer">
              {pick("Save to my WhatsApp", "నా వాట్సాప్‌లో సేవ్ చేయండి")}</a>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => navigator.clipboard?.writeText(link)}>{pick("Copy link", "లింక్ కాపీ")}</button>
            <Link className="btn btn-quiet btn-small" to={"/home-services/my"}>{pick("Open my page", "నా పేజీ తెరవండి")}</Link>
          </div>
          <p className="small muted">{pick("Reference", "రిఫరెన్స్")}: {m.data.reference}</p>
        </div>
      </div>);
  }
  return (
    <div className="wrap" style={{ paddingTop: 20, paddingBottom: 40, maxWidth: 720 }}>
      <p className="small"><Link to={"/home-services"}>← {pick("Home services", "ఇంటి సేవలు")}</Link></p>
      <section className="hs-hero">
        <p className="hs-eyebrow">{pick("For workers", "పనివారి కోసం")}</p>
        <h1>{pick("Get bookings from homes in your town", "మీ ఊరి ఇళ్ల నుండి బుకింగ్‌లు పొందండి")}</h1>
        <p className="hs-lead">{pick("Free to join, no commission. People book a time slot; you accept on your phone, go, and they pay you directly. Good ratings bring more work.",
          "చేరడం ఉచితం, కమీషన్ లేదు. ప్రజలు సమయం బుక్ చేస్తారు; మీరు ఫోన్‌లో ఒప్పుకుని వెళ్లండి, వారు నేరుగా మీకే డబ్బు ఇస్తారు. మంచి రేటింగ్‌తో ఎక్కువ పని వస్తుంది.")}</p>
      </section>
      <form className="form panel" style={{ marginTop: 16 }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <div className="field"><span className="label">{pick("Your work (up to 4)", "మీ పని (4 వరకు)")}</span>
          <div className="hs-skills hs-skills-small">
            {Object.keys(SKILLS).map((k) => (
              <button key={k} type="button" className="hs-skill" aria-pressed={skills.includes(k)} onClick={() => toggle(k)}>
                <span className="hs-skill-icon" aria-hidden="true">{SKILLS[k].icon}</span><span>{skillName(k)}</span></button>))}
          </div></div>
        <div className="hs-two">
          <div className="field"><label htmlFor="j-name">{pick("Your name", "మీ పేరు")}</label>
            <input id="j-name" className="input" value={f.name} onChange={set("name")} required minLength={2} maxLength={80} autoComplete="name" /></div>
          <div className="field"><label htmlFor="j-phone">{pick("Mobile (residents will call this)", "మొబైల్ (ప్రజలు దీనికే కాల్ చేస్తారు)")}</label>
            <input id="j-phone" className="input" type="tel" inputMode="numeric" value={f.phone} onChange={set("phone")} required autoComplete="tel" /></div>
        </div>
        <div className="hs-two">
          <div className="field"><label htmlFor="j-area">{pick("Your area", "మీ ఏరియా")}</label>
            <input id="j-area" list={areas.length ? "join-areas" : undefined} className="input" value={f.area} onChange={set("area")} maxLength={120} />
            {areas.length > 0 && <>
              <datalist id="join-areas">{areas.map(a => <option key={a.slug} value={areaName(a,lang)} />)}</datalist>
              <small>{lang === "kn" ? "ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಪ್ರದೇಶಗಳಿಗೆ ಅಲ್ಪವಿರಾಮ ಬಳಸಿ." : "Separate multiple areas with commas."}</small>
            </>}</div>
          <div className="field"><label htmlFor="j-years">{pick("Years of experience", "అనుభవం (ఏళ్లు)")}</label>
            <input id="j-years" className="input" type="number" min={0} max={60} value={f.years} onChange={set("years")} /></div>
        </div>
        <div className="field"><label htmlFor="j-charges">{pick("Usual charges", "సాధారణ ఛార్జీలు")}</label>
          <input id="j-charges" className="input" value={f.charges} onChange={set("charges")} maxLength={160} placeholder={pick("e.g. Visit ₹150, then as per work", "ఉదా: రావడానికి ₹150, తర్వాత పనిని బట్టి")} /></div>
        <div className="field"><label htmlFor="j-about">{pick("About your work", "మీ పని గురించి")}</label>
          <textarea id="j-about" className="input" rows={3} value={f.about} onChange={set("about")} maxLength={600}
            placeholder={pick("What you do best, tools you bring, areas you go to", "మీరు బాగా చేసే పని, తెచ్చే పనిముట్లు, వెళ్లే ఏరియాలు")} /></div>
        <div className="field"><label htmlFor="j-photo">{pick("Your photo (face clearly visible)", "మీ ఫోటో (ముఖం స్పష్టంగా)")}</label>
          <input id="j-photo" className="input" type="file" accept="image/*" onChange={(e) => choose(e.target.files?.[0] ?? null)} /></div>
        <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 22, height: 22 }} required />
          <span>{pick("Show my name, photo, number and work to residents. I will behave well in people's homes.",
            "నా పేరు, ఫోటో, నంబర్, పని ప్రజలకు చూపించండి. ఇళ్లలో మర్యాదగా ఉంటాను.")}</span>
        </label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <button className="btn" disabled={m.isPending || busy || skills.length === 0}>{pick("Join", "చేరండి")}</button>
        {skills.length === 0 && <p className="small muted">{pick("Pick at least one kind of work.", "కనీసం ఒక పని ఎంచుకోండి.")}</p>}
      </form>
    </div>
  );
}

/* ---------- worker's own page ---------- */

export function MyServices() {
  const { pick, pickKn, lang } = useLang();  const skillName = useSkill();
  const dayLabel = useDayLabel();
  const slotLabel = useSlot();
  const qc = useQueryClient();
  const key = useHashKey(() => store.get<string | null>(WORKER_KEY, null));
  useEffect(() => { if (key) store.set(WORKER_KEY, key); }, [key]);
  useTitle(pick("My worker page", "నా వర్కర్ పేజీ"));
  const q = useQuery({ queryKey: ["home-services-me"], enabled: !!key, refetchInterval: 60_000,
    queryFn: () => request<Me>("/home-services/me", { method: "POST", body: { key } }) });
  const act = useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: string; note?: string }) =>
      request(`/home-services/me/bookings/${id}/${action}`, { method: "POST", body: { key, note } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["home-services-me"] }),
  });
  const offM = useMutation({
    mutationFn: (off_days: string[]) => request("/home-services/me/off-days", { method: "POST", body: { key, off_days } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["home-services-me"] }),
  });

  if (!key) return (
    <div className="wrap" style={{ paddingTop: 24, maxWidth: 680 }}>
      <p className="panel panel-mist">{pick("Open your worker page from the private link you got when you joined. Lost it? Ask us on the Contact page and we will send a new one.",
        "చేరినప్పుడు వచ్చిన ప్రైవేట్ లింక్‌తో మీ పేజీ తెరవండి. పోయిందా? కాంటాక్ట్ పేజీలో అడగండి, కొత్తది పంపుతాం.")}</p>
      <div className="btn-row"><Link className="btn btn-small" to={"/home-services/join"}>{pick("Join as a worker", "పనివారిగా చేరండి")}</Link>
        <Link className="btn btn-quiet btn-small" to={"/contact"}>{pick("Contact", "కాంటాక్ట్")}</Link></div>
    </div>);
  const me = q.data;
  const today = me?.days[0]?.day ?? "";
  const groups = me ? {
    requested: me.bookings.filter((b) => b.status === "requested" && b.day >= today),
    accepted: me.bookings.filter((b) => b.status === "accepted"),
    past: me.bookings.filter((b) => !(b.status === "accepted" || (b.status === "requested" && b.day >= today))).reverse(),
  } : null;
  const off = new Set(me?.off_days ?? []);
  const toggleOff = (d: string) => { const n = new Set(off); if (n.has(d)) n.delete(d); else n.add(d); offM.mutate([...n]); };

  const BookingRow = ({ b }: { b: WorkerBooking }) => (
    <li className={`hs-job${b.day === today && b.status === "accepted" ? " today" : ""}`}>
      <div className="hs-job-head">
        <strong>{b.day === today ? pick("Today", "ఈరోజు") : dayLabel(b.day)} · {slotLabel(b.slot)}</strong>
        <StatusPill s={b.status} worker />
      </div>
      <div>{SKILLS[b.skill]?.icon} {skillName(b.skill)}: {b.problem}</div>
      <div className="small muted">{[b.name, b.area, b.address, b.reference].filter(Boolean).join(" · ")}</div>
      {b.stars != null && <div className="small"><span className="hs-stars">{"★".repeat(b.stars)}</span> {b.review}</div>}
      <div className="btn-row" style={{ marginTop: 8 }}>
        {b.status === "requested" && <>
          <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => act.mutate({ id: b.id, action: "accept" })}>✓ {pick("Accept", "ఒప్పుకోండి")}</button>
          <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending}
            onClick={() => { const note = prompt(pick("Reason (optional), the resident will see it", "కారణం (ఐచ్ఛికం), వారికి కనిపిస్తుంది")); if (note !== null) act.mutate({ id: b.id, action: "decline", note: note || undefined }); }}>
            {pick("Can't come", "రాలేను")}</button></>}
        {b.status === "accepted" && <>
          <a className="btn btn-small" href={`tel:${b.phone}`}>📞 {pick("Call", "కాల్")}</a>
          <a className="btn btn-quiet btn-small" href={waLink(b.phone, pickKn(`ನಮಸ್ತೆ, ನಮ್ಮ ಊರು ಬುಕಿಂಗ್ ${b.reference} ಬಗ್ಗೆ ${me?.name} ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ.`, `Namaste, this is ${me?.name} from Mana Ooru about booking ${b.reference}.`, `నమస్తే, మన ఊరు బుకింగ్ ${b.reference} గురించి ${me?.name}.`))} target="_blank" rel="noreferrer">WhatsApp</a>
          {b.day <= today && <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => act.mutate({ id: b.id, action: "done" })}>{pick("Work done", "పని అయింది")}</button>}
          <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending}
            onClick={() => { const note = prompt(pick("Tell the resident why you can't come", "ఎందుకు రాలేరో చెప్పండి")); if (note !== null) act.mutate({ id: b.id, action: "decline", note: note || undefined }); }}>
            {pick("Can't come", "రాలేను")}</button></>}
        {b.status === "requested" && <a className="btn btn-quiet btn-small" href={`tel:${b.phone}`}>📞</a>}
      </div>
    </li>);

  return (
    <div className="wrap" style={{ paddingTop: 16, paddingBottom: 40, maxWidth: 760 }}>
      <p className="small"><Link to={"/home-services"}>← {pick("Home services", "ఇంటి సేవలు")}</Link></p>
      {q.isLoading && <p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {me && groups && <>
        <section className="panel hs-profile">
          <Avatar w={me} size={72} />
          <div>
            <h1 className="hs-name" style={{ fontSize: "1.4rem" }}>{me.name}{me.verified && <span className="hs-verified">✓</span>}</h1>
            <div className="small">{me.skills.map((s) => `${SKILLS[s]?.icon ?? ""} ${skillName(s)}`).join(" · ")}</div>
            <div style={{ marginTop: 4 }}><Stars rating={me.rating} count={me.rating_count} /> <span className="small muted">· {pickKn(`${me.jobs_done} ಕೆಲಸ ಮುಗಿದಿದೆ`, `${me.jobs_done} jobs done`, `${me.jobs_done} పనులు`)}</span></div>
          </div>
        </section>
        {me.status === "draft" && <p className="panel panel-mist" style={{ marginTop: 12 }}>⏳ {pick("Waiting for our team to call you and check your details. Your profile shows to residents after that.", "మా టీమ్ కాల్ చేసి వివరాలు చూసే వరకు వేచి ఉండండి. తర్వాత మీ ప్రొఫైల్ అందరికీ కనిపిస్తుంది.")}</p>}
        {me.status === "published" && (
          <div className="btn-row" style={{ marginTop: 12 }}>
            <Link className="btn btn-quiet btn-small" to={`/home-services/w/${me.id}`}>{pick("See my public profile", "నా పబ్లిక్ ప్రొఫైల్")}</Link>
            <a className="btn btn-quiet btn-small" href={`https://wa.me/?text=${encodeURIComponent(pickKn(`ನಮ್ಮ ಊರಿನಲ್ಲಿ ನನ್ನನ್ನು ಬುಕ್ ಮಾಡಿ: `, `Book me for ${me.skills.map((s) => SKILLS[s]?.en ?? s).join(", ")} on Mana Ooru: `, `మన ఊరులో నన్ను బుక్ చేయండి: `) + shareLink(`/home-services/w/${me.id}`, lang))}`} target="_blank" rel="noreferrer">
              {pick("Share my profile", "నా ప్రొఫైల్ షేర్")}</a>
          </div>)}
        <div className="hs-tiles">
          <div className={`hs-tile${groups.requested.length ? " hot" : ""}`}><strong>{groups.requested.length}</strong><span className="small">{pick("New requests", "కొత్త అభ్యర్థనలు")}</span></div>
          <div className="hs-tile"><strong>{groups.accepted.filter((b) => b.day === today).length}</strong><span className="small">{pick("Jobs today", "ఈరోజు పనులు")}</span></div>
          <div className="hs-tile"><strong>{groups.accepted.filter((b) => b.day > today).length}</strong><span className="small">{pick("Coming up", "రాబోయేవి")}</span></div>
          <div className="hs-tile"><strong>{me.rating ? `★ ${me.rating.toFixed(1)}` : "—"}</strong><span className="small">{pickKn(`${me.jobs_done} ಕೆಲಸ ಮುಗಿದಿದೆ`, `${me.jobs_done} jobs done`, `${me.jobs_done} పనులు`)}</span></div>
        </div>
        {act.isError && <p className="error-box" role="alert">{act.error.message}</p>}

        <h2 className="h3">{pick("New requests", "కొత్త అభ్యర్థనలు")} {groups.requested.length > 0 && <span className="hs-count">{groups.requested.length}</span>}</h2>
        {groups.requested.length === 0 ? <p className="small muted">{pick("No new requests.", "కొత్త అభ్యర్థనలు లేవు.")}</p>
          : <ul className="hs-jobs">{groups.requested.map((b) => <BookingRow key={b.id} b={b} />)}</ul>}

        <h2 className="h3">{pick("Accepted: go to these", "ఒప్పుకున్నవి: వీటికి వెళ్లండి")}</h2>
        {groups.accepted.length === 0 ? <p className="small muted">{pick("Nothing accepted yet.", "ఇంకా ఏమీ లేవు.")}</p>
          : <ul className="hs-jobs">{groups.accepted.map((b) => <BookingRow key={b.id} b={b} />)}</ul>}

        <h2 className="h3">{pick("Days off", "సెలవు రోజులు")}</h2>
        <p className="small muted">{pick("Tap a day you can't work. Nobody can book you on it.", "పని చేయలేని రోజు నొక్కండి. ఆ రోజు ఎవరూ బుక్ చేయలేరు.")}</p>
        <div className="hs-days">
          {me.days.map((d) => (
            <button key={d.day} type="button" className="hs-day" aria-pressed={off.has(d.day)} disabled={offM.isPending} onClick={() => toggleOff(d.day)}>
              <strong>{dayLabel(d.day).split(",")[0]}</strong><span className="small">{off.has(d.day) ? pick("Off", "సెలవు") : pick("Working", "పని")}</span>
            </button>))}
        </div>

        {groups.past.length > 0 && <>
          <h2 className="h3">{pick("Earlier", "ఇంతకు ముందు")}</h2>
          <ul className="hs-jobs">{groups.past.slice(0, 20).map((b) => <BookingRow key={b.id} b={b} />)}</ul>
        </>}
        <p className="small muted" style={{ marginTop: 24 }}>{pick("Keep your private link safe. Anyone with it can manage your bookings.", "మీ ప్రైవేట్ లింక్ జాగ్రత్తగా ఉంచండి. అది ఉన్నవారు మీ బుకింగ్‌లు మార్చగలరు.")} {pick("Reference", "రిఫరెన్స్")}: {me.reference}</p>
      </>}
    </div>
  );
}
