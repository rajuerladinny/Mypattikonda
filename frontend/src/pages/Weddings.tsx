import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request, type PlaceCard as Card } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { formatDate, todayIST, useTitle } from "../util";

/* Weddings (పెళ్లిళ్లు): function halls with free dates, wedding services, and "send enquiry". */

export const WEDDING_CATEGORIES = ["function-halls", "caterers", "tent-houses", "photographers", "purohits", "band-dj", "beauty-mehendi"];
const ICON: Record<string, string> = { "function-halls": "🏛️", caterers: "🍛", "tent-houses": "⛺", photographers: "📸", purohits: "🪔", "band-dj": "🥁", "beauty-mehendi": "💄" };

interface Group { slug: string; name_en: string; name_te: string | null; places: Card[] }

export function Weddings() {
  const { pick } = useLang();
  const title = pick("Weddings in Pattikonda", "పత్తికొండలో పెళ్లిళ్లు");
  useTitle(title);
  const q = useQuery({ queryKey: ["weddings"], queryFn: () => request<{ groups: Group[] }>("/weddings") });
  const groups = q.data?.groups ?? [];
  return (
    <>
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-tomato-700 via-tomato-600 to-turmeric-500 text-white">
        <span aria-hidden="true" className="absolute -right-10 -top-10 -z-10 text-[10rem] opacity-15">🪷</span>
        <div className="wrap py-10">
          <nav className="mb-3 text-sm text-white/80" aria-label="Breadcrumb"><Link to="/" className="text-white/90">{pick("Home", "హోమ్")}</Link> / {pick("Weddings", "పెళ్లిళ్లు")}</nav>
          <h1 className="mb-2 text-white">💐 {title}</h1>
          <p className="m-0 max-w-2xl text-lg text-white/90">{pick("Function halls with their free dates, caterers, tent houses, photographers, purohits, band and bridal makeup. Send an enquiry in one tap.",
            "ఖాళీ తేదీలతో ఫంక్షన్ హాళ్లు, క్యాటరర్లు, టెంట్ హౌస్‌లు, ఫోటోగ్రాఫర్లు, పురోహితులు, బ్యాండ్, పెళ్లి మేకప్. ఒక్క టచ్‌తో ఎంక్వైరీ పంపండి.")}</p>
          <ul className="m-0 mt-5 flex list-none flex-wrap gap-2 p-0">
            {groups.filter((g) => g.places.length > 0).map((g) => <li key={g.slug}><a href={`#w-${g.slug}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/15 px-4 font-semibold text-white no-underline ring-1 ring-white/30 hover:bg-white/25">{ICON[g.slug]} {pick(g.name_en, g.name_te)} <span className="text-white/75">({g.places.length})</span></a></li>)}
          </ul>
        </div>
      </section>
      <div className="wrap">
        {q.isLoading && <div className="skeleton" style={{ height: 300, marginTop: 24 }} aria-hidden="true" />}
        {groups.filter((g) => g.places.length > 0).map((g) => (
          <section key={g.slug} id={`w-${g.slug}`} className="pt-10" aria-labelledby={`wh-${g.slug}`}>
            <h2 id={`wh-${g.slug}`}>{ICON[g.slug]} {pick(g.name_en, g.name_te)}</h2>
            <ul className="cards-grid grid-3">{g.places.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
          </section>
        ))}
        {groups.some((g) => g.places.length === 0) && q.data && (
          <p className="mt-8 text-ink-2">{pick("Not listed yet:", "ఇంకా లేనివి:")} {groups.filter((g) => g.places.length === 0).map((g) => `${ICON[g.slug]} ${pick(g.name_en, g.name_te)}`).join(" · ")}</p>
        )}
        <p className="panel panel-mist" style={{ marginTop: 16 }}>{pick("Run a hall or a wedding service? Get listed, keep your free dates up to date from your phone, and receive enquiries.",
          "హాల్ లేదా పెళ్లి సేవ నడుపుతున్నారా? లిస్ట్ అవ్వండి, ఫోన్ నుంచే ఖాళీ తేదీలు మార్చండి, ఎంక్వైరీలు పొందండి.")} <Link to="/list-your-shop">{pick("List your business", "మీ వ్యాపారం చేర్చండి")} →</Link></p>
      </div>
    </>
  );
}

/* ---------- availability calendar ---------- */

type DayStatus = "booked" | "tentative";
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function MonthGrid({ month, days, onPick }: { month: Date; days: Map<string, DayStatus>; onPick?: (iso: string) => void }) {
  const { lang } = useLang();
  const locale = lang === "te" ? "te-IN" : "en-IN";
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
  const { pick } = useLang();
  return (
    <p className="mt-3 flex flex-wrap gap-4 text-sm">
      <span><span className="mr-1 inline-block size-3 rounded bg-leaf-50 ring-1 ring-leaf-200" />{pick("Free", "ఖాళీ")}</span>
      <span><span className="mr-1 inline-block size-3 rounded bg-turmeric-400" />{pick("Held", "తాత్కాలికంగా బుక్")}</span>
      <span><span className="mr-1 inline-block size-3 rounded bg-tomato-600" />{pick("Booked", "బుక్ అయింది")}</span>
    </p>
  );
}

function useMonths(n: number) {
  return useMemo(() => { const now = new Date(todayIST() + "T12:00:00"); return Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i, 1)); }, [n]);
}

/** On a function hall's page: which days are free in the next months. */
export function HallAvailability({ slug }: { slug: string }) {
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["hall-cal", slug], queryFn: () => request<{ days: { day: string; status: DayStatus }[] }>(`/halls/${encodeURIComponent(slug)}/calendar`) });
  const [page, setPage] = useState(0);
  const months = useMonths(12);
  const days = new Map((q.data?.days ?? []).map((d) => [d.day, d.status] as const));
  const shown = months.slice(page * 2, page * 2 + 2);
  return (
    <section className="panel" style={{ marginTop: 16 }} aria-labelledby="cal-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="cal-h" className="m-0 text-xl">📅 {pick("Free dates", "ఖాళీ తేదీలు")}</h2>
        <div className="btn-row">
          <button type="button" className="btn btn-quiet btn-small" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={pick("Earlier months", "ముందు నెలలు")}>‹</button>
          <button type="button" className="btn btn-quiet btn-small" disabled={page >= 5} onClick={() => setPage(page + 1)} aria-label={pick("Later months", "తర్వాతి నెలలు")}>›</button>
        </div>
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">{shown.map((m) => <MonthGrid key={m.toISOString()} month={m} days={days} />)}</div>
      <Legend />
      <p className="small muted" style={{ marginBottom: 0 }}>{pick("Kept up to date by the hall. Always confirm with them before you fix a date.", "హాల్ వారు నవీకరిస్తారు. తేదీ ఖరారు చేసే ముందు వారితో నిర్ధారించుకోండి.")}</p>
    </section>
  );
}

/** "Send enquiry" for any wedding service. */
export function EnquiryForm({ slug, name }: { slug: string; name: string }) {
  const { pick } = useLang();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", phone: "", event_date: "", guests: "", message: "", website: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: () => request<{ ok: boolean; direct: boolean }>(`/places/${encodeURIComponent(slug)}/enquiry`, { body: {
    name: f.name, phone: f.phone, event_date: f.event_date || null, guests: f.guests ? Number(f.guests) : null, message: f.message || null, website: f.website || null } }) });
  if (m.isSuccess) return <p className="success" role="status" style={{ marginTop: 16 }}>✅ {m.data.direct ? pick(`Sent to ${name}. They will call you back.`, `${name} వారికి పంపాం. వారు మీకు ఫోన్ చేస్తారు.`)
    : pick(`Sent. Our editors will pass it to ${name}, who will call you back.`, `పంపాం. మా ఎడిటర్లు ${name} వారికి అందజేస్తారు; వారు మీకు ఫోన్ చేస్తారు.`)}</p>;
  if (!open) return <button type="button" className="btn" style={{ marginTop: 16 }} onClick={() => setOpen(true)}>✉️ {pick("Send enquiry", "ఎంక్వైరీ పంపండి")}</button>;
  return (
    <form className="form panel" style={{ marginTop: 16 }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
      <h2 className="m-0 text-xl">✉️ {pick(`Enquiry to ${name}`, `${name} వారికి ఎంక్వైరీ`)}</h2>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="eq-n">{pick("Your name", "మీ పేరు")}</label><input id="eq-n" className="input" required minLength={2} maxLength={80} value={f.name} onChange={set("name")} /></div>
        <div className="field"><label htmlFor="eq-p">{pick("Mobile number", "మొబైల్ నంబర్")}</label><input id="eq-p" className="input" type="tel" required value={f.phone} onChange={set("phone")} /></div>
        <div className="field"><label htmlFor="eq-d">{pick("Function date", "కార్యక్రమం తేదీ")}</label><input id="eq-d" className="input" type="date" min={todayIST()} value={f.event_date} onChange={set("event_date")} /></div>
        <div className="field"><label htmlFor="eq-g">{pick("Number of guests", "అతిథుల సంఖ్య")}</label><input id="eq-g" className="input" type="number" min={1} value={f.guests} onChange={set("guests")} /></div>
      </div>
      <div className="field"><label htmlFor="eq-m">{pick("Message (optional)", "సందేశం (ఐచ్ఛికం)")}</label><textarea id="eq-m" rows={3} maxLength={800} value={f.message} onChange={set("message")} /></div>
      <p className="small muted" style={{ margin: 0 }}>🔒 {pick("Your number is shared only with this business and our editors.", "మీ నంబర్ ఈ వ్యాపారానికి, మా ఎడిటర్లకు మాత్రమే.")}</p>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div className="btn-row"><button className="btn" disabled={m.isPending}>{pick("Send", "పంపండి")}</button><button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>{pick("Cancel", "రద్దు")}</button></div>
    </form>
  );
}

/* ---------- on the owner's private page ---------- */

export function OwnerHallCalendar({ ownerKey }: { ownerKey: string }) {
  const { pick } = useLang();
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
      <h2 id="oc-h">📅 {pick("Your bookings calendar", "మీ బుకింగ్ క్యాలెండర్")}</h2>
      <p className="text-ink-2">{pick("Tap a day: once for booked, twice for held (tentative), three times to make it free again. Changes show on your hall's page straight away.",
        "రోజుపై ఒకసారి నొక్కితే బుక్, రెండుసార్లు తాత్కాలికం, మూడుసార్లు మళ్లీ ఖాళీ. మార్పులు వెంటనే మీ హాల్ పేజీలో కనిపిస్తాయి.")}</p>
      <div className="btn-row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-quiet btn-small" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={pick("Earlier months", "ముందు నెలలు")}>‹</button>
        <button type="button" className="btn btn-quiet btn-small" disabled={page >= 5} onClick={() => setPage(page + 1)} aria-label={pick("Later months", "తర్వాతి నెలలు")}>›</button>
      </div>
      <div className="mt-3 grid gap-6 sm:grid-cols-2">{months.slice(page * 2, page * 2 + 2).map((m) => <MonthGrid key={m.toISOString()} month={m} days={days} onPick={cycle} />)}</div>
      <Legend />
      {save.isError && <p className="error-box" role="alert">{save.error.message}</p>}
    </section>
  );
}

interface OwnerEnquiry { id: number; name: string; phone: string; event_date: string | null; guests: number | null; message: string | null; status: string; created_at: string }

export function OwnerEnquiries({ ownerKey }: { ownerKey: string }) {
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["owner-enq", ownerKey], retry: false, queryFn: () => request<{ enquiries: OwnerEnquiry[] }>("/owner/enquiries", { headers: { "X-Owner-Key": ownerKey } }) });
  if (!q.data?.enquiries.length) return null;
  return (
    <section className="panel mt-8" aria-labelledby="oe-h">
      <h2 id="oe-h">✉️ {pick("Enquiries", "ఎంక్వైరీలు")}</h2>
      <ul className="m-0 grid list-none gap-2 p-0">
        {q.data.enquiries.map((e) => (
          <li key={e.id} className={`rounded-2xl border p-3 ${e.status === "new" ? "border-turmeric-200 bg-turmeric-50" : "border-clay bg-cream"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{e.name}{e.status === "new" && <span className="tag tag-demo" style={{ marginLeft: 8 }}>{pick("New", "కొత్తది")}</span>}</strong>
              <span className="text-sm text-ink-2">{formatDate(e.created_at.slice(0, 10), locale)}</span>
            </div>
            <div className="text-sm">{[e.event_date && `📅 ${formatDate(e.event_date, locale)}`, e.guests && `👥 ${e.guests}`].filter(Boolean).join(" · ")}</div>
            {e.message && <p className="mb-2 mt-1">{e.message}</p>}
            <div className="btn-row"><a className="btn btn-small" href={`tel:${e.phone}`}>📞 {e.phone}</a>
              <a className="btn btn-small btn-whatsapp" href={`https://wa.me/91${e.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></div>
          </li>))}
      </ul>
    </section>
  );
}
