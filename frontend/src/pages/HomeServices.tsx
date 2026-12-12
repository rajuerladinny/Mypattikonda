/* Home services: plumbers, electricians and other local workers. Residents pick a worker, a day and a time slot;
 * the worker accepts on their own private page. Workers join with a form; an editor calls them before they show. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { request, type Photo } from "../api";
import { useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { siteUrl, townPath } from "../ooru";
import { useTitle } from "../util";

export const SKILLS: Record<string, { en: string; te: string; icon: string }> = {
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
interface Review { stars: number; review: string | null; name: string; skill: string; at: string }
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

/* ---------- list ---------- */

export function HomeServices() {
  const { pick } = useLang();
  const skillName = useSkill();
  useTitle(pick("Home services: plumber, electrician and more", "ఇంటి సేవలు: ప్లంబర్, ఎలక్ట్రీషియన్ ఇంకా"));
  const [params, setParams] = useSearchParams();
  const skill = params.get("skill") ?? "";
  const q = useQuery({
    queryKey: ["home-services", skill],
    queryFn: () => request<{ skills: string[]; counts: Record<string, number>; workers: Worker[] }>("/home-services", { params: { skill: skill || undefined } }),
  });
  const mine = useMemo(savedBookings, []);
  const workerKey = store.get<string | null>(WORKER_KEY, null);
  const skills = q.data?.skills ?? Object.keys(SKILLS);

  return (
    <div className="wrap" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <section className="hs-hero">
        <p className="hs-eyebrow">{pick("Home services", "ఇంటి సేవలు")}</p>
        <h1>{pick("Book a trusted worker near you", "దగ్గర్లోని నమ్మకమైన పనివారిని బుక్ చేయండి")}</h1>
        <p className="hs-lead">{pick("Pick the work, choose a worker, then a day and time. They accept on their phone and come to your home. You pay the worker directly, after the work.",
          "పని ఎంచుకోండి, పనివారిని ఎంచుకోండి, తర్వాత రోజు, సమయం. వారు ఫోన్‌లో ఒప్పుకుని మీ ఇంటికి వస్తారు. పని అయ్యాక నేరుగా వారికే డబ్బు ఇవ్వండి.")}</p>
        <div className="btn-row">
          <Link className="btn btn-quiet btn-small" to={townPath("/home-services/join")}>🧰 {pick("I am a worker: join free", "నేను పనివాడిని: ఉచితంగా చేరండి")}</Link>
          {workerKey && <Link className="btn btn-quiet btn-small" to={townPath("/home-services/my")}>{pick("My worker page", "నా వర్కర్ పేజీ")}</Link>}
        </div>
      </section>

      {mine.length > 0 && (
        <section className="panel panel-mist" style={{ margin: "16px 0" }}>
          <h2 className="h3" style={{ marginTop: 0 }}>{pick("My bookings", "నా బుకింగ్‌లు")}</h2>
          <ul className="hs-mini-list">
            {mine.slice(0, 5).map((b) => (
              <li key={b.ref}><Link to={townPath(`/home-services/b/${b.ref}`)}>{SKILLS[b.skill]?.icon} {skillName(b.skill)} · {b.worker}</Link>
                <span className="small muted"> · {b.ref}</span></li>))}
          </ul>
        </section>
      )}

      <h2 className="h3">{pick("What do you need?", "మీకు ఏం కావాలి?")}</h2>
      <div className="hs-skills" role="list">
        <button type="button" role="listitem" className="hs-skill" aria-pressed={!skill} onClick={() => setParams({}, { replace: true })}>
          <span className="hs-skill-icon" aria-hidden="true">✨</span><span>{pick("All", "అన్నీ")}</span></button>
        {skills.map((k) => (
          <button key={k} type="button" role="listitem" className="hs-skill" aria-pressed={skill === k} onClick={() => setParams(skill === k ? {} : { skill: k }, { replace: true })}>
            <span className="hs-skill-icon" aria-hidden="true">{SKILLS[k]?.icon ?? "🔧"}</span>
            <span>{skillName(k)}</span>
            {q.data?.counts[k] ? <span className="hs-count">{q.data.counts[k]}</span> : null}
          </button>))}
      </div>

      {q.isLoading && <p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {q.data && q.data.workers.length === 0 && (
        <div className="panel panel-mist" style={{ marginTop: 16 }}>
          <p style={{ marginTop: 0 }}><strong>{skill ? pick(`No ${skillName(skill).toLowerCase()} has joined yet.`, `ఇంకా ${skillName(skill)} ఎవరూ చేరలేదు.`) : pick("No workers have joined yet.", "ఇంకా పనివారు ఎవరూ చేరలేదు.")}</strong></p>
          <p className="small">{pick("Know a good worker? Send them this page so they can join for free.", "మంచి పనివారు తెలుసా? ఉచితంగా చేరడానికి ఈ పేజీ వారికి పంపండి.")}</p>
          <a className="btn btn-small" href={`https://wa.me/?text=${encodeURIComponent(pick("Get home-service bookings from people in our town on Mana Ooru, free: ", "మన ఊరులో మా ఊరి వారి నుండి ఇంటి పని బుకింగ్‌లు ఉచితంగా పొందండి: ") + siteUrl("/home-services/join"))}`} target="_blank" rel="noreferrer">
            {pick("Send on WhatsApp", "వాట్సాప్‌లో పంపండి")}</a>
        </div>
      )}
      <div className="hs-grid">
        {q.data?.workers.map((w) => <WorkerCard key={w.id} w={w} skill={skill} />)}
      </div>

      <section className="panel" style={{ marginTop: 24 }}>
        <h2 className="h3" style={{ marginTop: 0 }}>{pick("How it works", "ఎలా పనిచేస్తుంది")}</h2>
        <ol className="small" style={{ paddingLeft: 20, lineHeight: 1.7 }}>
          <li>{pick("Every worker is called by our team before they show here. ✓ means we have also seen an ID.", "ఇక్కడ కనిపించే ముందు ప్రతి పనివారికి మా టీమ్ కాల్ చేస్తుంది. ✓ అంటే ID కూడా చూశాం.")}</li>
          <li>{pick("Book a slot. Your address goes to the worker only after they accept.", "స్లాట్ బుక్ చేయండి. వర్కర్ ఒప్పుకున్నాక మాత్రమే మీ అడ్రస్ వారికి కనిపిస్తుంది.")}</li>
          <li>{pick("Agree the price with the worker before work starts, and pay them directly. Mana Ooru takes no commission.", "పని మొదలయ్యే ముందు ధర మాట్లాడుకోండి, నేరుగా వారికే చెల్లించండి. మన ఊరు కమీషన్ తీసుకోదు.")}</li>
          <li>{pick("After the work, rate the worker so neighbours can choose well.", "పని తర్వాత రేటింగ్ ఇవ్వండి, పొరుగువారికి సహాయం అవుతుంది.")}</li>
        </ol>
      </section>
    </div>
  );
}

function WorkerCard({ w, skill }: { w: Worker; skill: string }) {
  const { pick } = useLang();
  const skillName = useSkill();
  const to = townPath(`/home-services/w/${w.id}${skill ? `?skill=${skill}` : ""}`);
  return (
    <article className="hs-card">
      <Link to={to} className="hs-card-top">
        <Avatar w={w} />
        <div style={{ minWidth: 0 }}>
          <h3 className="hs-name">{w.name}{w.verified && <span className="hs-verified" title={pick("ID checked", "ID చూశాం")}>✓</span>}</h3>
          <div className="small">{w.skills.map((s) => `${SKILLS[s]?.icon ?? ""} ${skillName(s)}`).join(" · ")}</div>
          <div className="small muted">{[w.area, w.years ? pick(`${w.years} yrs`, `${w.years} ఏళ్లు`) : null, w.jobs_done ? pick(`${w.jobs_done} jobs here`, `ఇక్కడ ${w.jobs_done} పనులు`) : null].filter(Boolean).join(" · ")}</div>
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
  const { pick } = useLang();
  const skillName = useSkill();
  const q = useQuery({ queryKey: ["home-service-worker", id], queryFn: () => request<Worker & { days: Day[]; reviews: Review[] }>(`/home-services/workers/${id}`) });
  useTitle(q.data ? `${q.data.name}: ${q.data.skills.map((s) => SKILLS[s]?.en ?? s).join(", ")}` : pick("Home services", "ఇంటి సేవలు"));
  if (q.isLoading) return <div className="wrap" style={{ paddingTop: 24 }}><p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p></div>;
  if (q.isError || !q.data) return (
    <div className="wrap" style={{ paddingTop: 24 }}>
      <p className="error-box" role="alert">{q.error?.message ?? pick("Worker not found.", "వర్కర్ కనిపించలేదు.")}</p>
      <Link to={townPath("/home-services")}>← {pick("All workers", "అందరు పనివారు")}</Link>
    </div>);
  const w = q.data;
  return (
    <div className="wrap" style={{ paddingTop: 16, paddingBottom: 40, maxWidth: 820 }}>
      <p className="small"><Link to={townPath("/home-services")}>← {pick("All workers", "అందరు పనివారు")}</Link></p>
      <section className="panel hs-profile">
        <Avatar w={w} size={96} />
        <div style={{ minWidth: 0 }}>
          <h1 className="hs-name" style={{ fontSize: "1.5rem" }}>{w.name}{w.verified && <span className="hs-verified" title={pick("ID checked", "ID చూశాం")}>✓</span>}</h1>
          <div>{w.skills.map((s) => `${SKILLS[s]?.icon ?? ""} ${skillName(s)}`).join(" · ")}</div>
          <div className="small muted">{[w.area, w.years ? pick(`${w.years} years' experience`, `${w.years} ఏళ్ల అనుభవం`) : null, w.jobs_done ? pick(`${w.jobs_done} jobs done here`, `ఇక్కడ ${w.jobs_done} పనులు చేశారు`) : null].filter(Boolean).join(" · ")}</div>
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
                <span className="small muted">{r.name} · {skillName(r.skill)}</span></li>))}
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
  const { pick } = useLang();
  const skillName = useSkill();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const asked = params.get("skill");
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
      navigate(townPath(`/home-services/b/${r.reference}?new=1`));
    },
    onError: () => qc.invalidateQueries({ queryKey: ["home-service-worker", String(w.id)] }),
  });
  return (
    <form className="form panel" style={{ marginTop: 16 }} onSubmit={(e: FormEvent) => { e.preventDefault(); if (slot) m.mutate(); }}>
      <h2 className="h3" style={{ marginTop: 0 }}>{pick(`Book ${w.name.split(" ")[0]}`, `${w.name.split(" ")[0]} ని బుక్ చేయండి`)}</h2>
      {w.skills.length > 1 && (
        <div className="field"><span className="label">{pick("Work", "పని")}</span>
          <div className="seg" style={{ flexWrap: "wrap" }}>
            {w.skills.map((s) => <button key={s} type="button" aria-pressed={skill === s} onClick={() => setSkill(s)}>{SKILLS[s]?.icon} {skillName(s)}</button>)}
          </div></div>)}
      <div className="field"><span className="label">{pick("When should they come?", "ఎప్పుడు రావాలి?")}</span>
        <SlotPicker days={w.days} day={day} slot={slot} onPick={(d, s) => { setDay(d); setSlot(s); }} /></div>
      <div className="field"><label htmlFor="hs-problem">{pick("What is the problem?", "సమస్య ఏమిటి?")}</label>
        <textarea id="hs-problem" className="input" rows={3} value={f.problem} onChange={set("problem")} required minLength={5} maxLength={600}
          placeholder={pick("e.g. Kitchen tap leaking, need a new one", "ఉదా: వంటగది కుళాయి కారుతోంది, కొత్తది వేయాలి")} /></div>
      <div className="hs-two">
        <div className="field"><label htmlFor="hs-name">{pick("Your name", "మీ పేరు")}</label>
          <input id="hs-name" className="input" value={f.name} onChange={set("name")} required minLength={2} maxLength={80} autoComplete="name" /></div>
        <div className="field"><label htmlFor="hs-phone">{pick("Your mobile", "మీ మొబైల్")}</label>
          <input id="hs-phone" className="input" type="tel" inputMode="numeric" value={f.phone} onChange={set("phone")} required autoComplete="tel" /></div>
      </div>
      <div className="field"><label htmlFor="hs-area">{pick("Area or colony", "ఏరియా లేదా కాలనీ")}</label>
        <input id="hs-area" className="input" value={f.area} onChange={set("area")} maxLength={120} /></div>
      <div className="field"><label htmlFor="hs-address">{pick("House address (shown to the worker only after they accept)", "ఇంటి అడ్రస్ (వర్కర్ ఒప్పుకున్నాకే చూపిస్తాం)")}</label>
        <input id="hs-address" className="input" value={f.address} onChange={set("address")} maxLength={240} autoComplete="street-address" /></div>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      {!slot && <p className="small muted">{pick("Choose a time above.", "పైన సమయం ఎంచుకోండి.")}</p>}
      <button className="btn" disabled={!slot || m.isPending}>{m.isPending ? pick("Booking…", "బుక్ చేస్తోంది…") : pick("Book this slot", "ఈ స్లాట్ బుక్ చేయండి")}</button>
      <p className="small muted" style={{ marginBottom: 0 }}>{pick("Free to book. Agree the price with the worker and pay them directly.", "బుకింగ్ ఉచితం. ధర వర్కర్‌తో మాట్లాడుకుని నేరుగా వారికే ఇవ్వండి.")}</p>
    </form>
  );
}

/* ---------- resident's booking page ---------- */

export function ServiceBooking() {
  const { ref = "" } = useParams();
  const { pick } = useLang();
  const skillName = useSkill();
  const dayLabel = useDayLabel();
  const slotLabel = useSlot();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const saved = savedBookings().find((b) => b.ref === ref.toUpperCase());
  const key = useHashKey(() => saved?.key ?? null);
  useTitle(pick(`Booking ${ref}`, `బుకింగ్ ${ref}`));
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
      <Link to={townPath("/home-services")}>← {pick("Home services", "ఇంటి సేవలు")}</Link>
    </div>);
  const b = q.data;
  const phone = b?.worker.phone || saved?.phone || "";
  const when = b ? `${dayLabel(b.day, true)}, ${slotLabel(b.slot)}` : "";
  const waText = b ? pick(
    `Namaste ${b.worker.name.split(" ")[0]}, I booked you on Mana Ooru for ${SKILLS[b.skill]?.en ?? b.skill} on ${when}. Booking ${b.reference}. Problem: ${b.problem}. Please accept it on your Mana Ooru worker page.`,
    `నమస్తే ${b.worker.name.split(" ")[0]} గారు, మన ఊరులో ${skillName(b.skill)} పనికి ${when} మిమ్మల్ని బుక్ చేశాను. బుకింగ్ ${b.reference}. సమస్య: ${b.problem}. మీ మన ఊరు వర్కర్ పేజీలో ఒప్పుకోండి.`) : "";
  const link = b ? siteUrl(`/home-services/b/${b.reference}`) + `#k=${encodeURIComponent(key)}` : "";

  return (
    <div className="wrap" style={{ paddingTop: 16, paddingBottom: 40, maxWidth: 720 }}>
      <p className="small"><Link to={townPath("/home-services")}>← {pick("Home services", "ఇంటి సేవలు")}</Link></p>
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
          <StatusPill s={b.status} />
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
            {["declined", "cancelled"].includes(b.status) && <Link className="btn btn-small" to={townPath(`/home-services?skill=${b.skill}`)}>{pick("Find another worker", "వేరే పనివారిని చూడండి")}</Link>}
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
            <Link className="btn btn-quiet btn-small" to={townPath("/home-services/my")}>{pick("Open my page", "నా పేజీ తెరవండి")}</Link>
          </div>
          <p className="small muted">{pick("Reference", "రిఫరెన్స్")}: {m.data.reference}</p>
        </div>
      </div>);
  }
  return (
    <div className="wrap" style={{ paddingTop: 20, paddingBottom: 40, maxWidth: 720 }}>
      <p className="small"><Link to={townPath("/home-services")}>← {pick("Home services", "ఇంటి సేవలు")}</Link></p>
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
            <input id="j-area" className="input" value={f.area} onChange={set("area")} maxLength={120} /></div>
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
  const { pick } = useLang();
  const skillName = useSkill();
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
      <div className="btn-row"><Link className="btn btn-small" to={townPath("/home-services/join")}>{pick("Join as a worker", "పనివారిగా చేరండి")}</Link>
        <Link className="btn btn-quiet btn-small" to={townPath("/contact")}>{pick("Contact", "కాంటాక్ట్")}</Link></div>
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
    <li className="hs-job">
      <div className="hs-job-head">
        <strong>{dayLabel(b.day)} · {slotLabel(b.slot)}</strong>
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
          <a className="btn btn-quiet btn-small" href={waLink(b.phone, pick(`Namaste, this is ${me?.name} from Mana Ooru about booking ${b.reference}.`, `నమస్తే, మన ఊరు బుకింగ్ ${b.reference} గురించి ${me?.name}.`))} target="_blank" rel="noreferrer">WhatsApp</a>
          {b.day <= today && <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => act.mutate({ id: b.id, action: "done" })}>{pick("Work done", "పని అయింది")}</button>}
          <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending}
            onClick={() => { const note = prompt(pick("Tell the resident why you can't come", "ఎందుకు రాలేరో చెప్పండి")); if (note !== null) act.mutate({ id: b.id, action: "decline", note: note || undefined }); }}>
            {pick("Can't come", "రాలేను")}</button></>}
        {b.status === "requested" && <a className="btn btn-quiet btn-small" href={`tel:${b.phone}`}>📞</a>}
      </div>
    </li>);

  return (
    <div className="wrap" style={{ paddingTop: 16, paddingBottom: 40, maxWidth: 760 }}>
      <p className="small"><Link to={townPath("/home-services")}>← {pick("Home services", "ఇంటి సేవలు")}</Link></p>
      {q.isLoading && <p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {me && groups && <>
        <section className="panel hs-profile">
          <Avatar w={me} size={72} />
          <div>
            <h1 className="hs-name" style={{ fontSize: "1.4rem" }}>{me.name}{me.verified && <span className="hs-verified">✓</span>}</h1>
            <div className="small">{me.skills.map((s) => `${SKILLS[s]?.icon ?? ""} ${skillName(s)}`).join(" · ")}</div>
            <div style={{ marginTop: 4 }}><Stars rating={me.rating} count={me.rating_count} /> <span className="small muted">· {pick(`${me.jobs_done} jobs done`, `${me.jobs_done} పనులు`)}</span></div>
          </div>
        </section>
        {me.status === "draft" && <p className="panel panel-mist" style={{ marginTop: 12 }}>⏳ {pick("Waiting for our team to call you and check your details. Your profile shows to residents after that.", "మా టీమ్ కాల్ చేసి వివరాలు చూసే వరకు వేచి ఉండండి. తర్వాత మీ ప్రొఫైల్ అందరికీ కనిపిస్తుంది.")}</p>}
        {me.status === "published" && (
          <div className="btn-row" style={{ marginTop: 12 }}>
            <Link className="btn btn-quiet btn-small" to={townPath(`/home-services/w/${me.id}`)}>{pick("See my public profile", "నా పబ్లిక్ ప్రొఫైల్")}</Link>
            <a className="btn btn-quiet btn-small" href={`https://wa.me/?text=${encodeURIComponent(pick(`Book me for ${me.skills.map((s) => SKILLS[s]?.en ?? s).join(", ")} on Mana Ooru: `, `మన ఊరులో నన్ను బుక్ చేయండి: `) + siteUrl(`/home-services/w/${me.id}`))}`} target="_blank" rel="noreferrer">
              {pick("Share my profile", "నా ప్రొఫైల్ షేర్")}</a>
          </div>)}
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
