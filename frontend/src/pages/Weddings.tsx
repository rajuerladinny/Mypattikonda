import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request, type PlaceCard as Card } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { EnquirySwitch, useOwnerTools } from "../components/OwnerTools";
import { useLang } from "../i18n";
import { formatDate, todayIST, useTitle } from "../util";

/* Weddings (పెళ్లిళ్లు): function halls with free dates, wedding services, and "send enquiry". */

export const WEDDING_CATEGORIES = ["function-halls", "caterers", "tent-houses", "photographers", "purohits", "band-dj", "beauty-mehendi"];
const ICON: Record<string, string> = { "function-halls": "🏛️", caterers: "🍛", "tent-houses": "⛺", photographers: "📸", purohits: "🪔", "band-dj": "🥁", "beauty-mehendi": "💄" };

/* Kannada towns (Bengaluru): the categories only carry Telugu names, so the Kannada ones live here. */
const KN_GROUP: Record<string, string> = { "function-halls": "ಕಲ್ಯಾಣ ಮಂಟಪಗಳು, ಫಂಕ್ಷನ್ ಹಾಲ್‌ಗಳು", caterers: "ಅಡುಗೆಯವರು, ಕೇಟರಿಂಗ್", "tent-houses": "ಶಾಮಿಯಾನ, ಅಲಂಕಾರ",
  photographers: "ಫೋಟೋಗ್ರಾಫರ್, ವಿಡಿಯೋಗ್ರಾಫರ್", purohits: "ಪುರೋಹಿತರು, ಪಂಡಿತರು", "band-dj": "ಬ್ಯಾಂಡ್, ನಾದಸ್ವರ, ಡಿಜೆ", "beauty-mehendi": "ಮದುವೆ ಮೇಕಪ್, ಮೆಹಂದಿ" };

/** English, Telugu or Kannada, by the reader's language ("{town}" is filled in for each). */
function useSay() {
  const { lang, pick } = useLang();
  return (en: string, te: string | null, kn: string) => (lang === "kn" ? pick(en, kn) : pick(en, te));
}

interface Group { slug: string; name_en: string; name_te: string | null; places: Card[] }

export function Weddings() {
  const say = useSay();
  const title = say("Weddings in {town}", "{townTe}లో పెళ్లిళ్లు", "ಮದುವೆಗಳು · {townTe}");
  useTitle(title);
  const q = useQuery({ queryKey: ["weddings"], queryFn: () => request<{ groups: Group[] }>("/weddings") });
  const groups = q.data?.groups ?? [];
  return (
    <>
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-tomato-700 via-tomato-600 to-turmeric-500 text-white">
        <span aria-hidden="true" className="absolute -right-10 -top-10 -z-10 text-[10rem] opacity-15">🪷</span>
        <div className="wrap py-10">
          <nav className="mb-3 text-sm text-white/80" aria-label="Breadcrumb"><Link to="/" className="text-white/90">{say("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / {say("Weddings", "పెళ్లిళ్లు", "ಮದುವೆಗಳು")}</nav>
          <h1 className="mb-2 text-white">💐 {title}</h1>
          <p className="m-0 max-w-2xl text-lg text-white/90">{say("Function halls with their free dates, caterers, tent houses, photographers, purohits, band and bridal makeup. Send an enquiry in one tap.",
            "ఖాళీ తేదీలతో ఫంక్షన్ హాళ్లు, క్యాటరర్లు, టెంట్ హౌస్‌లు, ఫోటోగ్రాఫర్లు, పురోహితులు, బ్యాండ్, పెళ్లి మేకప్. ఒక్క టచ్‌తో ఎంక్వైరీ పంపండి.", "ಖಾಲಿ ದಿನಾಂಕಗಳೊಂದಿಗೆ ಕಲ್ಯಾಣ ಮಂಟಪಗಳು, ಅಡುಗೆಯವರು, ಶಾಮಿಯಾನ, ಫೋಟೋಗ್ರಾಫರ್‌ಗಳು, ಪುರೋಹಿತರು, ಬ್ಯಾಂಡ್ ಮತ್ತು ಮದುವೆ ಮೇಕಪ್. ಒಂದೇ ಸ್ಪರ್ಶದಲ್ಲಿ ವಿಚಾರಣೆ ಕಳುಹಿಸಿ.")}</p>
          <ul className="m-0 mt-5 flex list-none flex-wrap gap-2 p-0">
            {groups.filter((g) => g.places.length > 0).map((g) => <li key={g.slug}><a href={`#w-${g.slug}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/15 px-4 font-semibold text-white no-underline ring-1 ring-white/30 hover:bg-white/25">{ICON[g.slug]} {say(g.name_en, g.name_te, KN_GROUP[g.slug] ?? g.name_en)} <span className="text-white/75">({g.places.length})</span></a></li>)}
          </ul>
        </div>
      </section>
      <div className="wrap">
        {q.isLoading && <div className="skeleton" style={{ height: 300, marginTop: 24 }} aria-hidden="true" />}
        {groups.filter((g) => g.places.length > 0).map((g) => (
          <section key={g.slug} id={`w-${g.slug}`} className="pt-10" aria-labelledby={`wh-${g.slug}`}>
            <h2 id={`wh-${g.slug}`}>{ICON[g.slug]} {say(g.name_en, g.name_te, KN_GROUP[g.slug] ?? g.name_en)}</h2>
            <ul className="cards-grid grid-3">{g.places.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
          </section>
        ))}
        {groups.some((g) => g.places.length === 0) && q.data && (
          <p className="mt-8 text-ink-2">{say("Not listed yet:", "ఇంకా లేనివి:", "ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ:")} {groups.filter((g) => g.places.length === 0).map((g) => `${ICON[g.slug]} ${say(g.name_en, g.name_te, KN_GROUP[g.slug] ?? g.name_en)}`).join(" · ")}</p>
        )}
        <p className="panel panel-mist" style={{ marginTop: 16 }}>{say("Run a hall or a wedding service? Get listed, keep your free dates up to date from your phone, and receive enquiries.",
          "హాల్ లేదా పెళ్లి సేవ నడుపుతున్నారా? లిస్ట్ అవ్వండి, ఫోన్ నుంచే ఖాళీ తేదీలు మార్చండి, ఎంక్వైరీలు పొందండి.", "ಮಂಟಪ ಅಥವಾ ಮದುವೆ ಸೇವೆ ನಡೆಸುತ್ತೀರಾ? ಪಟ್ಟಿಗೆ ಸೇರಿ, ಫೋನ್‌ನಿಂದಲೇ ಖಾಲಿ ದಿನಾಂಕಗಳನ್ನು ನವೀಕರಿಸಿ, ವಿಚಾರಣೆಗಳನ್ನು ಪಡೆಯಿರಿ.")} <Link to="/list-your-shop">{say("List your business", "మీ వ్యాపారం చేర్చండి", "ನಿಮ್ಮ ವ್ಯಾಪಾರ ಸೇರಿಸಿ")} →</Link></p>
      </div>
    </>
  );
}

/* ---------- availability calendar ---------- */

type DayStatus = "booked" | "tentative";
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function MonthGrid({ month, days, onPick }: { month: Date; days: Map<string, DayStatus>; onPick?: (iso: string) => void }) {
  const { lang } = useLang();
  const locale = lang === "te" ? "te-IN" : lang === "kn" ? "kn-IN" : "en-IN";
  const today = todayIST();
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => ymd(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  const names = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(2024, 0, 1 + i)));
  return (
    <div>
      <p className="mb-2 text-center font-semibold">{new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(first)}</p>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-2">{names.map((n, i) => <span key={i}>{n}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((iso, i) => {
          if (!iso) return <span key={i} />;
          const st = days.get(iso), past = iso < today;
          const cls = past ? "text-ink-2/40" : st === "booked" ? "bg-tomato-600 text-white" : st === "tentative" ? "bg-turmeric-400 text-ink" : "bg-leaf-50 text-leaf-800";
          const label = `${iso}: ${st ?? "free"}`;
          return onPick && !past
            ? <button key={iso} type="button" aria-label={label} onClick={() => onPick(iso)} className={`aspect-square cursor-pointer rounded-lg border-0 text-sm font-semibold ${cls}`}>{Number(iso.slice(8))}</button>
            : <span key={iso} title={label} className={`grid aspect-square place-items-center rounded-lg text-sm font-semibold ${cls}`}>{Number(iso.slice(8))}</span>;
        })}
      </div>
    </div>
  );
}

function Legend() {
  const say = useSay();
  return (
    <p className="mt-3 flex flex-wrap gap-4 text-sm">
      <span><span className="mr-1 inline-block size-3 rounded bg-leaf-50 ring-1 ring-leaf-200" />{say("Free", "ఖాళీ", "ಖಾಲಿ")}</span>
      <span><span className="mr-1 inline-block size-3 rounded bg-turmeric-400" />{say("Held", "తాత్కాలికంగా బుక్", "ತಾತ್ಕಾಲಿಕವಾಗಿ ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ")}</span>
      <span><span className="mr-1 inline-block size-3 rounded bg-tomato-600" />{say("Booked", "బుక్ అయింది", "ಬುಕ್ ಆಗಿದೆ")}</span>
    </p>
  );
}

function useMonths(n: number) {
  return useMemo(() => { const now = new Date(todayIST() + "T12:00:00"); return Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i, 1)); }, [n]);
}

/** On a function hall's page: which days are free in the next months. */
export function HallAvailability({ slug }: { slug: string }) {
  const say = useSay();
  const q = useQuery({ queryKey: ["hall-cal", slug], queryFn: () => request<{ days: { day: string; status: DayStatus }[] }>(`/halls/${encodeURIComponent(slug)}/calendar`) });
  const [page, setPage] = useState(0);
  const months = useMonths(12);
  const days = new Map((q.data?.days ?? []).map((d) => [d.day, d.status] as const));
  const shown = months.slice(page * 2, page * 2 + 2);
  return (
    <section className="panel" style={{ marginTop: 16 }} aria-labelledby="cal-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="cal-h" className="m-0 text-xl">📅 {say("Free dates", "ఖాళీ తేదీలు", "ಖಾಲಿ ದಿನಾಂಕಗಳು")}</h2>
        <div className="btn-row">
          <button type="button" className="btn btn-quiet btn-small" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={say("Earlier months", "ముందు నెలలు", "ಹಿಂದಿನ ತಿಂಗಳುಗಳು")}>‹</button>
          <button type="button" className="btn btn-quiet btn-small" disabled={page >= 5} onClick={() => setPage(page + 1)} aria-label={say("Later months", "తర్వాతి నెలలు", "ಮುಂದಿನ ತಿಂಗಳುಗಳು")}>›</button>
        </div>
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">{shown.map((m) => <MonthGrid key={m.toISOString()} month={m} days={days} />)}</div>
      <Legend />
      <p className="small muted" style={{ marginBottom: 0 }}>{say("Kept up to date by the hall. Always confirm with them before you fix a date.", "హాల్ వారు నవీకరిస్తారు. తేదీ ఖరారు చేసే ముందు వారితో నిర్ధారించుకోండి.", "ಮಂಟಪದವರು ನವೀಕರಿಸುತ್ತಾರೆ. ದಿನಾಂಕ ನಿಗದಿ ಮಾಡುವ ಮೊದಲು ಅವರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.")}</p>
    </section>
  );
}

/** "Send enquiry", for wedding services and for shops whose owner takes enquiries. */
export function EnquiryForm({ slug, name, wedding = true }: { slug: string; name: string; wedding?: boolean }) {
  const say = useSay();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", phone: "", event_date: "", guests: "", message: "", website: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: () => request<{ ok: boolean; direct: boolean }>(`/places/${encodeURIComponent(slug)}/enquiry`, { body: {
    name: f.name, phone: f.phone, event_date: f.event_date || null, guests: f.guests ? Number(f.guests) : null, message: f.message || null, website: f.website || null } }) });
  if (m.isSuccess) return <p className="success" role="status" style={{ marginTop: 16 }}>✅ {m.data.direct ? say(`Sent to ${name}. They will call you back.`, `${name} వారికి పంపాం. వారు మీకు ఫోన్ చేస్తారు.`, `${name} ಅವರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಅವರು ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತಾರೆ.`)
    : say(`Sent. Our editors will pass it to ${name}, who will call you back.`, `పంపాం. మా ఎడిటర్లు ${name} వారికి అందజేస్తారు; వారు మీకు ఫోన్ చేస్తారు.`, `ಕಳುಹಿಸಲಾಗಿದೆ. ನಮ್ಮ ಸಂಪಾದಕರು ${name} ಅವರಿಗೆ ತಲುಪಿಸುತ್ತಾರೆ; ಅವರು ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತಾರೆ.`)}</p>;
  if (!open) return <button type="button" className="btn" style={{ marginTop: 16 }} onClick={() => setOpen(true)}>✉️ {say("Send enquiry", "ఎంక్వైరీ పంపండి", "ವಿಚಾರಣೆ ಕಳುಹಿಸಿ")}</button>;
  return (
    <form className="form panel" style={{ marginTop: 16 }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
      <h2 className="m-0 text-xl">✉️ {say(`Enquiry to ${name}`, `${name} వారికి ఎంక్వైరీ`, `${name} ಅವರಿಗೆ ವಿಚಾರಣೆ`)}</h2>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="eq-n">{say("Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು")}</label><input id="eq-n" className="input" required minLength={2} maxLength={80} value={f.name} onChange={set("name")} /></div>
        <div className="field"><label htmlFor="eq-p">{say("Mobile number", "మొబైల్ నంబర్", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ")}</label><input id="eq-p" className="input" type="tel" required value={f.phone} onChange={set("phone")} /></div>
        {wedding && <>
        <div className="field"><label htmlFor="eq-d">{say("Function date", "కార్యక్రమం తేదీ", "ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ")}</label><input id="eq-d" className="input" type="date" min={todayIST()} value={f.event_date} onChange={set("event_date")} /></div>
        <div className="field"><label htmlFor="eq-g">{say("Number of guests", "అతిథుల సంఖ్య", "ಅತಿಥಿಗಳ ಸಂಖ್ಯೆ")}</label><input id="eq-g" className="input" type="number" min={1} value={f.guests} onChange={set("guests")} /></div>
        </>}
      </div>
      <div className="field"><label htmlFor="eq-m">{wedding ? say("Message (optional)", "సందేశం (ఐచ్ఛికం)", "ಸಂದೇಶ (ಐಚ್ಛಿಕ)") : say("What do you need?", "మీకు ఏం కావాలి?", "ನಿಮಗೆ ಏನು ಬೇಕು?")}</label><textarea id="eq-m" required={!wedding} rows={3} maxLength={800} value={f.message} onChange={set("message")} /></div>
      <p className="small muted" style={{ margin: 0 }}>🔒 {say("Your number is shared only with this business and our editors.", "మీ నంబర్ ఈ వ్యాపారానికి, మా ఎడిటర్లకు మాత్రమే.", "ನಿಮ್ಮ ಸಂಖ್ಯೆ ಈ ವ್ಯಾಪಾರ ಮತ್ತು ನಮ್ಮ ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ.")}</p>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div className="btn-row"><button className="btn" disabled={m.isPending}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button><button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>{say("Cancel", "రద్దు", "ರದ್ದು")}</button></div>
    </form>
  );
}

/* ---------- on the owner's private page ---------- */

export function OwnerHallCalendar({ ownerKey }: { ownerKey: string }) {
  const say = useSay();
  const headers = { "X-Owner-Key": ownerKey };
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["owner-cal", ownerKey], retry: false, queryFn: () => request<{ days: { day: string; status: DayStatus }[] }>("/owner/calendar", { headers }) });
  const months = useMonths(12);
  const [page, setPage] = useState(0);
  const save = useMutation({
    mutationFn: (b: { day: string; status: DayStatus | null }) => request<{ days: { day: string; status: DayStatus }[] }>("/owner/calendar", { headers, body: b }),
    onSuccess: (d) => qc.setQueryData(["owner-cal", ownerKey], d),
  });
  if (q.isError) return null; // not a function hall
  if (!q.data) return null;
  const days = new Map(q.data.days.map((d) => [d.day, d.status] as const));
  const cycle = (iso: string) => { const s = days.get(iso); save.mutate({ day: iso, status: s === undefined ? "booked" : s === "booked" ? "tentative" : null }); };
  return (
    <section className="panel mt-8" aria-labelledby="oc-h">
      <h2 id="oc-h">📅 {say("Your bookings calendar", "మీ బుకింగ్ క్యాలెండర్", "ನಿಮ್ಮ ಬುಕಿಂಗ್ ಕ್ಯಾಲೆಂಡರ್")}</h2>
      <p className="text-ink-2">{say("Tap a day: once for booked, twice for held (tentative), three times to make it free again. Changes show on your hall's page straight away.",
        "రోజుపై ఒకసారి నొక్కితే బుక్, రెండుసార్లు తాత్కాలికం, మూడుసార్లు మళ్లీ ఖాళీ. మార్పులు వెంటనే మీ హాల్ పేజీలో కనిపిస్తాయి.", "ದಿನದ ಮೇಲೆ ಒಮ್ಮೆ ಒತ್ತಿದರೆ ಬುಕ್, ಎರಡು ಬಾರಿ ತಾತ್ಕಾಲಿಕ, ಮೂರು ಬಾರಿ ಮತ್ತೆ ಖಾಲಿ. ಬದಲಾವಣೆಗಳು ತಕ್ಷಣ ನಿಮ್ಮ ಮಂಟಪದ ಪುಟದಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.")}</p>
      <div className="btn-row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-quiet btn-small" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={say("Earlier months", "ముందు నెలలు", "ಹಿಂದಿನ ತಿಂಗಳುಗಳು")}>‹</button>
        <button type="button" className="btn btn-quiet btn-small" disabled={page >= 5} onClick={() => setPage(page + 1)} aria-label={say("Later months", "తర్వాతి నెలలు", "ಮುಂದಿನ ತಿಂಗಳುಗಳು")}>›</button>
      </div>
      <div className="mt-3 grid gap-6 sm:grid-cols-2">{months.slice(page * 2, page * 2 + 2).map((m) => <MonthGrid key={m.toISOString()} month={m} days={days} onPick={cycle} />)}</div>
      <Legend />
      {save.isError && <p className="error-box" role="alert">{save.error.message}</p>}
    </section>
  );
}

interface OwnerEnquiry { id: number; name: string; phone: string; event_date: string | null; guests: number | null; message: string | null; status: string; created_at: string }

export function OwnerEnquiries({ ownerKey }: { ownerKey: string }) {
  const { locale } = useLang();
  const say = useSay();
  const qc = useQueryClient();
  const headers = { "X-Owner-Key": ownerKey };
  const queryKey = ["owner-enq", ownerKey];
  const tools = useOwnerTools(ownerKey).data;
  const q = useQuery({ queryKey, retry: false, queryFn: () => request<{ enquiries: OwnerEnquiry[] }>("/owner/enquiries", { headers }) });
  const act = useMutation({ mutationFn: (a: { id: number; to?: "answered" | "open" }) => request(`/owner/enquiries/${a.id}${a.to ? "/" + a.to : ""}`, { method: a.to ? "POST" : "DELETE", headers }),
    onSuccess: () => qc.invalidateQueries({ queryKey }) });
  const [sure, setSure] = useState<number>();
  const rows = q.data?.enquiries ?? [];
  if (!rows.length && !tools?.enquiries.can) return null;
  return (
    <section className="panel mt-8" aria-labelledby="oe-h" data-testid="owner-enquiries">
      <h2 id="oe-h">✉️ {say("Enquiries", "ఎంక్వైరీలు", "ವಿಚಾರಣೆಗಳು")}</h2>
      <EnquirySwitch ownerKey={ownerKey} alert />
      {act.isError && <p className="error-box" role="alert">{act.error.message}</p>}
      {!rows.length && tools?.enquiries.on && <p className="muted m-0">{say("No enquiries yet.", "ఇంకా ఎంక్వైరీలు లేవు.", "ಇನ್ನೂ ವಿಚಾರಣೆಗಳಿಲ್ಲ.")}</p>}
      <ul className="m-0 grid list-none gap-2 p-0">
        {rows.map((e) => (
          <li key={e.id} className={`owner-ask ${e.status === "new" ? "is-new " : ""}rounded-2xl border p-3 ${e.status === "new" ? "border-turmeric-200 bg-turmeric-50" : "border-clay bg-cream"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{e.name}{e.status === "new" && <span className="tag tag-demo" style={{ marginLeft: 8 }}>{say("New", "కొత్తది", "ಹೊಸದು")}</span>}
                {e.status === "closed" && <span className="tag tag-ok" style={{ marginLeft: 8 }}>{say("Answered", "జవాబిచ్చారు", "ಉತ್ತರಿಸಲಾಗಿದೆ")}</span>}</strong>
              <span className="text-sm text-ink-2">{formatDate(e.created_at.slice(0, 10), locale)}</span>
            </div>
            <div className="text-sm">{[e.event_date && `📅 ${formatDate(e.event_date, locale)}`, e.guests && `👥 ${e.guests}`].filter(Boolean).join(" · ")}</div>
            {e.message && <p className="mb-2 mt-1 break-words">{e.message}</p>}
            <div className="btn-row"><a className="btn btn-small" href={`tel:${e.phone}`}>📞 {e.phone}</a>
              <a className="btn btn-small btn-whatsapp" href={`https://wa.me/91${e.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <button type="button" className="btn btn-small btn-quiet" disabled={act.isPending} onClick={() => act.mutate({ id: e.id, to: e.status === "closed" ? "open" : "answered" })}>
                {e.status === "closed" ? say("Not answered yet", "ఇంకా జవాబివ్వలేదు", "ಇನ್ನೂ ಉತ್ತರಿಸಿಲ್ಲ") : say("Mark answered", "జవాబిచ్చాం", "ಉತ್ತರಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ")}</button>
              <button type="button" className="btn btn-small btn-quiet" disabled={act.isPending} onClick={() => (sure === e.id ? act.mutate({ id: e.id }) : setSure(e.id))}>
                {sure === e.id ? say("Delete for good?", "పూర్తిగా తొలగించాలా?", "ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಬೇಕೇ?") : say("Delete", "తొలగించండి", "ಅಳಿಸಿ")}</button></div>
          </li>))}
      </ul>
      {!!rows.length && <p className="small muted mb-0 mt-3">{say("Use these numbers only to answer the enquiry. We don't check them.", "ఈ నంబర్లను ఎంక్వైరీకి జవాబివ్వడానికే వాడండి. వాటిని మేము తనిఖీ చేయము.", "ಈ ಸಂಖ್ಯೆಗಳನ್ನು ವಿಚಾರಣೆಗೆ ಉತ್ತರಿಸಲು ಮಾತ್ರ ಬಳಸಿ. ಅವುಗಳನ್ನು ನಾವು ಪರಿಶೀಲಿಸುವುದಿಲ್ಲ.")}</p>}
    </section>
  );
}
