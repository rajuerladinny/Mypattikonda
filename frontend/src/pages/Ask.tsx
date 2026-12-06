import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { ReportButton, ShareButton } from "../components/Share";
import { TownSelect, type TownRef } from "../components/TownSelect";
import { useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { formatDate, telHref, timeAgo, useTitle } from "../util";
import { NotFound } from "./NotFound";

/* Milestone 8: Ask the town (questions and answers), missing person or animal alerts, and town polls. */

const TOPICS: [string, string, string, string][] = [
  ["health", "🩺", "Health", "ఆరోగ్యం"], ["education", "🎓", "Education", "విద్య"], ["government", "🏛️", "Government offices", "ప్రభుత్వ కార్యాలయాలు"],
  ["farming", "🌾", "Farming", "వ్యవసాయం"], ["shopping", "🛍️", "Shops", "దుకాణాలు"], ["transport", "🚌", "Buses and travel", "బస్సులు, ప్రయాణం"], ["other", "💬", "Other", "ఇతరాలు"],
];
const topic = (k: string) => TOPICS.find(([t]) => t === k) ?? TOPICS[6];

interface Answer { id: number; body: string; name: string | null; by_editor: boolean; helpful: number; created_at: string }
interface Question {
  id: number; topic: string; title: string; details: string | null; asker_name: string | null; lang: string; published_at: string | null;
  answers_count: number; town: TownRef | null; answers?: Answer[];
}

export function Ask() {
  const { pick, locale } = useLang();
  const title = pick("Ask the town", "ఊరిని అడగండి");
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const t = sp.get("t");
  const open = sp.get("open") === "1";
  const q = useQuery({ queryKey: ["questions", t, open], queryFn: () => request<Question[]>("/questions", { params: { topic: t ?? undefined, unanswered: open ? "true" : undefined } }) });
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>🙋 {title}</h1><Link className="btn" to="/ask/new">✍️ {pick("Ask a question", "ప్రశ్న అడగండి")}</Link></div>
      <p className="muted">{pick("Which doctor sees children on Sunday? Which office issues a caste certificate? Ask, and residents or our editors answer.",
        "ఆదివారం పిల్లల డాక్టర్ ఎవరు? కుల పత్రం ఏ కార్యాలయంలో? అడగండి — ప్రజలు లేదా మా ఎడిటర్లు జవాబిస్తారు.")}</p>
      <ul className="chips" style={{ marginBottom: 16 }}>
        <li><button type="button" className={`chip${!t && !open ? " chip-on" : ""}`} onClick={() => setSp({})}>{pick("All", "అన్నీ")}</button></li>
        <li><button type="button" className={`chip${open ? " chip-on" : ""}`} onClick={() => setSp({ open: "1" })}>❓ {pick("Not answered yet", "ఇంకా జవాబు లేనివి")}</button></li>
        {TOPICS.map(([k, icon, en, te]) => <li key={k}><button type="button" className={`chip${t === k ? " chip-on" : ""}`} onClick={() => setSp({ t: k })}>{icon} {pick(en, te)}</button></li>)}
      </ul>
      {q.isLoading && <div className="skeleton" style={{ height: 220 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("No questions here yet. Be the first to ask.", "ఇక్కడ ఇంకా ప్రశ్నలు లేవు. మొదట మీరే అడగండి.")}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">
        {q.data?.map((x) => {
          const [, icon, en, te] = topic(x.topic);
          return (
            <li key={x.id}>
              <Link to={`/ask/${x.id}`} className="panel flex items-start gap-3 text-ink no-underline transition hover:border-leaf-200">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sand text-xl">{icon}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <strong className="leading-snug" lang={x.lang}>{x.title}</strong>
                  <span className="text-sm text-ink-2">{pick(en, te)}{x.town && ` · 📍 ${pick(x.town.name_en, x.town.name_te)}`}{x.published_at && ` · ${timeAgo(x.published_at, locale)}`}</span>
                </span>
                <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${x.answers_count ? "bg-leaf-50 text-leaf-700" : "bg-turmeric-50 text-turmeric-800"}`}>
                  {x.answers_count ? pick(`${x.answers_count} answer${x.answers_count > 1 ? "s" : ""}`, `${x.answers_count} జవాబు`) : pick("Answer it", "జవాబివ్వండి")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="small muted" style={{ marginTop: 24 }}>{pick("Emergency? Don't wait for an answer: call 108 (ambulance) or 112.", "అత్యవసరమా? జవాబు కోసం ఆగకండి: 108 (అంబులెన్స్) లేదా 112కి ఫోన్ చేయండి.")} <Link to="/emergency">{pick("Emergency numbers", "అత్యవసర నంబర్లు")}</Link></p>
    </div>
  );
}

export function AskNew() {
  const { pick, lang } = useLang();
  const title = pick("Ask a question", "ప్రశ్న అడగండి");
  useTitle(title);
  const [f, setF] = useState({ topic: "other", title: "", details: "", asker_name: "", town_slug: "", website: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: () => request<{ reference: string; manage_key: string }>("/questions", { body: {
    ...f, details: f.details || null, asker_name: f.asker_name || null, town_slug: f.town_slug || null, website: f.website || null, lang } }) });
  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 40 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.6rem" }}>{pick("Thank you! Your question will appear once an editor checks it.", "ధన్యవాదాలు! ఎడిటర్ పరిశీలించాక మీ ప్రశ్న కనిపిస్తుంది.")}</h1>
        <p>{pick("To remove it later, keep this reference and code:", "తర్వాత తీసేయడానికి ఈ రిఫరెన్స్, కోడ్ దాచుకోండి:")} <strong>{m.data.reference}</strong> · <code style={{ wordBreak: "break-all" }}>{m.data.manage_key}</code></p>
        <Link className="btn" to="/ask">{pick("See questions", "ప్రశ్నలు చూడండి")}</Link>
      </div>
    </div>
  );
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/ask">{pick("Ask the town", "ఊరిని అడగండి")}</Link> / {title}</nav>
      <h1>✍️ {title}</h1>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="field" style={{ border: 0, padding: 0 }}><legend>{pick("About", "విషయం")}</legend>
          <div className="chips" style={{ marginTop: 0 }}>{TOPICS.map(([k, icon, en, te]) => (
            <button key={k} type="button" className={`chip${f.topic === k ? " chip-on" : ""}`} aria-pressed={f.topic === k} onClick={() => setF({ ...f, topic: k })}>{icon} {pick(en, te)}</button>))}</div>
        </fieldset>
        <div className="field"><label htmlFor="aq-t">{pick("Your question", "మీ ప్రశ్న")}</label>
          <input id="aq-t" className="input" required minLength={10} maxLength={200} value={f.title} onChange={set("title")} placeholder={pick("e.g. Which doctor sees children on Sunday?", "ఉదా: ఆదివారం పిల్లల డాక్టర్ ఎవరు?")} /></div>
        <div className="field"><label htmlFor="aq-d">{pick("More details (optional)", "మరిన్ని వివరాలు (ఐచ్ఛికం)")}</label><textarea id="aq-d" rows={4} maxLength={1500} value={f.details} onChange={set("details")} /></div>
        <TownSelect id="aq-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} />
        <div className="field"><label htmlFor="aq-n">{pick("Your name (optional, shown)", "మీ పేరు (ఐచ్ఛికం, చూపిస్తాం)")}</label><input id="aq-n" className="input" maxLength={80} value={f.asker_name} onChange={set("asker_name")} /></div>
        <p className="small muted" style={{ margin: 0 }}>{pick("Please don't include phone numbers or anyone's private details. No politics or complaints about named people.", "ఫోన్ నంబర్లు, ఎవరి వ్యక్తిగత వివరాలు రాయకండి. రాజకీయాలు, పేరున్న వ్యక్తులపై ఫిర్యాదులు వద్దు.")}</p>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button></div>
      </form>
    </div>
  );
}

export function QuestionPage() {
  const { id = "" } = useParams();
  const { pick, locale } = useLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["question", id], queryFn: () => request<Question>(`/questions/${encodeURIComponent(id)}`), retry: false });
  const [f, setF] = useState({ body: "", name: "", website: "" });
  const send = useMutation({ mutationFn: () => request(`/questions/${id}/answers`, { body: { body: f.body, name: f.name || null, website: f.website || null } }) });
  const help = useMutation({ mutationFn: (aid: number) => request(`/answers/${aid}/helpful`, { method: "POST" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["question", id] }) });
  const x = q.data;
  useTitle(x?.title ?? pick("Ask the town", "ఊరిని అడగండి"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (!x) return <div className="wrap skeleton" style={{ height: 300, marginTop: 32 }} />;
  const [, icon, en, te] = topic(x.topic);
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/ask">{pick("Ask the town", "ఊరిని అడగండి")}</Link> / {pick(en, te)}</nav>
      <h1 lang={x.lang}>{icon} {x.title}</h1>
      {x.details && <p className="text-lg" lang={x.lang} style={{ whiteSpace: "pre-wrap" }}>{x.details}</p>}
      <p className="small muted">{x.asker_name ? pick(`Asked by ${x.asker_name}`, `అడిగినవారు ${x.asker_name}`) : pick("Asked by a resident", "ఒక పౌరుడు అడిగారు")}{x.published_at && ` · ${timeAgo(x.published_at, locale)}`}</p>
      <div className="btn-row"><ShareButton text={`🙋 ${x.title}`} /><ReportButton kind="question" id={x.id} /></div>
      <h2 className="mt-8">{x.answers?.length ? pick(`${x.answers.length} answer${x.answers.length > 1 ? "s" : ""}`, `${x.answers.length} జవాబులు`) : pick("No answers yet", "ఇంకా జవాబులు లేవు")}</h2>
      <ul className="m-0 grid list-none gap-3 p-0">
        {x.answers?.map((a) => (
          <li key={a.id} className={`panel ${a.by_editor ? "!border-leaf-200 !bg-leaf-50" : ""}`}>
            <p className="m-0" style={{ whiteSpace: "pre-wrap" }}>{a.body}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-2">
              {a.by_editor && <span className="tag tag-ok">✔ {pick("Editor", "ఎడిటర్")}</span>}
              <span>{a.name ?? pick("A resident", "ఒక పౌరుడు")} · {formatDate(a.created_at.slice(0, 10), locale)}</span>
              <button type="button" className="btn btn-quiet btn-small" disabled={help.isPending} onClick={() => help.mutate(a.id)}>👍 {pick("This helped", "ఉపయోగపడింది")}{a.helpful ? ` (${a.helpful})` : ""}</button>
              <ReportButton kind="answer" id={a.id} />
            </div>
          </li>))}
      </ul>
      <section className="panel mt-6" aria-labelledby="ans-h">
        <h2 id="ans-h" className="mt-0 text-xl">{pick("Know the answer?", "జవాబు తెలుసా?")}</h2>
        {send.isSuccess ? <p className="success m-0">{pick("Thank you! Your answer will appear once an editor checks it.", "ధన్యవాదాలు! ఎడిటర్ పరిశీలించాక మీ జవాబు కనిపిస్తుంది.")}</p> : (
          <form className="form" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
            <div className="field"><label htmlFor="an-b">{pick("Your answer", "మీ జవాబు")}</label><textarea id="an-b" rows={4} required minLength={5} maxLength={1500} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
            <div className="field"><label htmlFor="an-n">{pick("Your name (optional)", "మీ పేరు (ఐచ్ఛికం)")}</label><input id="an-n" className="input" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
            {send.isError && <p className="error-box" role="alert">{send.error.message}</p>}
            <div><button className="btn" disabled={send.isPending}>{pick("Send answer", "జవాబు పంపండి")}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}

/* ---------- missing person or animal ---------- */

interface Photo { src: string; width: number | null; height: number | null; variants: { width: number; url: string }[] }
interface Missing {
  id: number; kind: "person" | "animal"; name: string; age: number | null; description: string; last_seen_place: string; last_seen_at: string | null;
  contact_name: string; contact_phone: string; police_station: string | null; published_at: string | null; found_at: string | null; photo: Photo | null;
}

export function MissingPage() {
  const { pick, locale } = useLang();
  const title = pick("Missing person or animal", "తప్పిపోయిన వ్యక్తి లేదా పశువు");
  useTitle(title);
  const q = useQuery({ queryKey: ["missing"], queryFn: () => request<Missing[]>("/missing"), refetchInterval: 120_000 });
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Missing", "తప్పిపోయినవారు")}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>🔎 {title}</h1><Link className="btn" to="/missing/report">{pick("Report someone missing", "తప్పిపోయినట్లు తెలపండి")}</Link></div>
      <p className="muted">{pick("If you have seen them, call the number on the alert straight away. For a missing person, also tell the police (dial 112).",
        "వారిని చూసి ఉంటే వెంటనే హెచ్చరికలోని నంబర్‌కు ఫోన్ చేయండి. తప్పిపోయిన వ్యక్తి విషయంలో పోలీసులకు కూడా తెలపండి (112).")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("No one is reported missing right now. 🙏", "ప్రస్తుతం ఎవరూ తప్పిపోయినట్లు సమాచారం లేదు. 🙏")}</p>}
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
        {q.data?.map((m) => {
          const found = !!m.found_at;
          const img = m.photo ? (m.photo.variants.find((v) => v.width >= 480) ?? m.photo.variants[m.photo.variants.length - 1])?.url ?? m.photo.src : null;
          return (
            <li key={m.id} id={`m${m.id}`} className={`overflow-hidden rounded-3xl border-2 bg-white shadow-card ${found ? "border-leaf-200 opacity-80" : "border-tomato-600"}`}>
              <div className={`px-4 py-2 font-bold text-white ${found ? "bg-leaf-700" : "bg-tomato-600"}`}>
                {found ? pick("✅ FOUND, thank you", "✅ దొరికారు, ధన్యవాదాలు") : m.kind === "person" ? pick("🔎 MISSING PERSON", "🔎 తప్పిపోయిన వ్యక్తి") : pick("🔎 MISSING ANIMAL", "🔎 తప్పిపోయిన పశువు")}
              </div>
              {img && <img src={img} alt={m.name} className="aspect-[4/3] w-full object-cover" loading="lazy" />}
              <div className="flex flex-col gap-2 p-4">
                <h2 className="m-0 text-xl">{m.name}{m.age != null && <span className="font-normal text-ink-2">, {m.age}</span>}</h2>
                <p className="m-0" style={{ whiteSpace: "pre-wrap" }}>{m.description}</p>
                <p className="m-0 text-sm"><strong>{pick("Last seen", "చివరగా కనిపించింది")}:</strong> {m.last_seen_place}{m.last_seen_at && `, ${formatDate(m.last_seen_at.slice(0, 10), locale)}`}</p>
                {m.police_station && <p className="m-0 text-sm text-ink-2">👮 {m.police_station}</p>}
                {!found && <div className="btn-row mt-1">
                  <a className="btn" href={telHref(m.contact_phone)}>📞 {m.contact_name}: {m.contact_phone}</a>
                  <ShareButton text={pick(`🔎 Missing: ${m.name}. Last seen ${m.last_seen_place}. Call ${m.contact_phone}`, `🔎 తప్పిపోయారు: ${m.name}. చివరగా ${m.last_seen_place}. ఫోన్ ${m.contact_phone}`)} path={`/missing#m${m.id}`} />
                </div>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ReportMissing() {
  const { pick } = useLang();
  const title = pick("Report someone missing", "తప్పిపోయినట్లు తెలపండి");
  useTitle(title);
  const [f, setF] = useState({ kind: "person", name: "", age: "", description: "", last_seen_place: "", last_seen_at: "", contact_name: "", contact_phone: "", police_station: "", website: "" });
  const [consent, setConsent] = useState(false);
  const { file: photo, choose: setPhoto, busy: photoBusy } = useShrunkPhoto();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: () => {
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => { if (v) form.set(k, k === "last_seen_at" ? `${v}:00+05:30` : v); });
    form.set("consent", consent ? "true" : "false");
    if (photo) form.set("photo", photo);
    return request<{ reference: string; manage_key: string }>("/missing", { form });
  } });
  const found = useMutation({ mutationFn: (b: { reference: string; key: string }) => request("/missing/found", { body: b }) });
  const [fr, setFr] = useState({ reference: "", key: "" });
  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 40 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.6rem" }}>{pick("Sent. An editor will call you shortly, then publish the alert and send it to phones.", "పంపాం. ఎడిటర్ త్వరలో మీకు ఫోన్ చేసి, హెచ్చరికను ప్రచురించి ఫోన్లకు పంపుతారు.")}</h1>
        <p>{pick("When they are found, mark it here with this reference and code:", "దొరికినప్పుడు ఈ రిఫరెన్స్, కోడ్‌తో ఇక్కడ తెలపండి:")} <strong>{m.data.reference}</strong> · <code style={{ wordBreak: "break-all" }}>{m.data.manage_key}</code></p>
        <p className="m-0">{pick("For a missing person, also go to the police station now; don't wait.", "తప్పిపోయిన వ్యక్తి విషయంలో ఇప్పుడే పోలీస్ స్టేషన్‌కు కూడా వెళ్లండి; ఆలస్యం చేయకండి.")}</p>
      </div>
    </div>
  );
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/missing">{pick("Missing", "తప్పిపోయినవారు")}</Link> / {title}</nav>
      <h1>🔎 {title}</h1>
      <p className="notice">{pick("A missing person, especially a child or an elderly person: call 112 and go to the police station first. Then post here so the town can help look.",
        "తప్పిపోయిన వ్యక్తి, ముఖ్యంగా పిల్లలు లేదా వృద్ధులు: ముందు 112కి ఫోన్ చేసి పోలీస్ స్టేషన్‌కు వెళ్లండి. తర్వాత ఊరంతా వెతకడానికి ఇక్కడ పెట్టండి.")}</p>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <div className="seg" role="group">
          <button type="button" aria-pressed={f.kind === "person"} onClick={() => setF({ ...f, kind: "person" })}>🧑 {pick("Person", "వ్యక్తి")}</button>
          <button type="button" aria-pressed={f.kind === "animal"} onClick={() => setF({ ...f, kind: "animal" })}>🐄 {pick("Animal", "పశువు")}</button>
        </div>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="mi-n">{f.kind === "person" ? pick("Name", "పేరు") : pick("What animal (e.g. brown buffalo)", "ఏ పశువు (ఉదా: గోధుమ రంగు గేదె)")}</label><input id="mi-n" className="input" required minLength={2} maxLength={120} value={f.name} onChange={set("name")} /></div>
          <div className="field"><label htmlFor="mi-a">{pick("Age (optional)", "వయసు (ఐచ్ఛికం)")}</label><input id="mi-a" className="input" type="number" min={0} max={120} value={f.age} onChange={set("age")} /></div>
        </div>
        <div className="field"><label htmlFor="mi-d">{pick("What they look like: clothes, height, marks, anything that helps", "గుర్తులు: దుస్తులు, ఎత్తు, మచ్చలు, సహాయపడే ఏదైనా")}</label><textarea id="mi-d" rows={4} required minLength={10} maxLength={1500} value={f.description} onChange={set("description")} /></div>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="mi-p">{pick("Last seen where", "చివరగా ఎక్కడ కనిపించారు")}</label><input id="mi-p" className="input" required minLength={3} maxLength={200} value={f.last_seen_place} onChange={set("last_seen_place")} /></div>
          <div className="field"><label htmlFor="mi-w">{pick("Last seen when", "చివరగా ఎప్పుడు")}</label><input id="mi-w" className="input" type="datetime-local" value={f.last_seen_at} onChange={set("last_seen_at")} /></div>
          <div className="field"><label htmlFor="mi-c">{pick("Name to call", "ఎవరికి ఫోన్ చేయాలి")}</label><input id="mi-c" className="input" required minLength={2} maxLength={80} value={f.contact_name} onChange={set("contact_name")} /></div>
          <div className="field"><label htmlFor="mi-ph">{pick("Mobile number (shown on the alert)", "మొబైల్ నంబర్ (హెచ్చరికలో చూపిస్తాం)")}</label><input id="mi-ph" className="input" type="tel" required value={f.contact_phone} onChange={set("contact_phone")} /></div>
        </div>
        {f.kind === "person" && <div className="field"><label htmlFor="mi-ps">{pick("Police station told (if any)", "తెలిపిన పోలీస్ స్టేషన్ (ఉంటే)")}</label><input id="mi-ps" className="input" maxLength={160} value={f.police_station} onChange={set("police_station")} /></div>}
        <div className="field"><label htmlFor="mi-ph2">{pick("Recent photo", "ఇటీవలి ఫోటో")}</label><input id="mi-ph2" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
        <label className="check" style={{ alignItems: "flex-start" }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          <span>{pick("I am family (or the owner) and agree to show this photo, description and phone number publicly until they are found.", "నేను కుటుంబ సభ్యుడిని (లేదా యజమానిని); దొరికే వరకు ఈ ఫోటో, వివరాలు, ఫోన్ నంబర్ బహిరంగంగా చూపించడానికి అంగీకరిస్తున్నాను.")}</span></label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending || photoBusy}>{pick("Send", "పంపండి")}</button></div>
      </form>
      <details className="panel mt-8" style={{ maxWidth: 560 }}>
        <summary className="cursor-pointer font-semibold">✅ {pick("They have been found", "దొరికారు")}</summary>
        <form className="form mt-3" onSubmit={(e) => { e.preventDefault(); found.mutate(fr); }}>
          <div className="field"><label htmlFor="fd-r">{pick("Reference (MIS-…)", "రిఫరెన్స్ (MIS-…)")}</label><input id="fd-r" className="input" required value={fr.reference} onChange={(e) => setFr({ ...fr, reference: e.target.value })} /></div>
          <div className="field"><label htmlFor="fd-k">{pick("Private code", "ప్రైవేట్ కోడ్")}</label><input id="fd-k" className="input" required autoComplete="off" value={fr.key} onChange={(e) => setFr({ ...fr, key: e.target.value })} /></div>
          {found.isError && <p className="error-box" role="alert">{found.error.message}</p>}
          {found.isSuccess && <p className="success" role="status">{pick("Marked found. We're so glad. 🙏", "దొరికినట్లు గుర్తించాం. చాలా సంతోషం. 🙏")}</p>}
          <div><button className="btn">{pick("Mark found", "దొరికినట్లు గుర్తించండి")}</button></div>
        </form>
      </details>
    </div>
  );
}

/* ---------- polls ---------- */

interface Poll { id: number; question_en: string; question_te: string | null; options: { en: string; te?: string | null }[]; closes_on: string; closed: boolean; voted: number | null; counts: number[] | null; total: number | null }

export function Polls() {
  const { pick, locale } = useLang();
  const title = pick("Town polls", "ఊరి అభిప్రాయ సేకరణ");
  useTitle(title);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["polls"], queryFn: () => request<Poll[]>("/polls") });
  const vote = useMutation({ mutationFn: (v: { id: number; option: number }) => request<Poll>(`/polls/${v.id}/vote`, { body: { option: v.option } }),
    onSuccess: (p) => qc.setQueryData<Poll[]>(["polls"], (old) => old?.map((x) => (x.id === p.id ? p : x))) });
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <h1>🗳️ {title}</h1>
      <p className="muted">{pick("Have your say. One vote each; results show after you vote.", "మీ అభిప్రాయం చెప్పండి. ఒక్కరికి ఒక ఓటు; ఓటు వేశాక ఫలితాలు కనిపిస్తాయి.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("No polls right now.", "ప్రస్తుతం అభిప్రాయ సేకరణలు లేవు.")}</p>}
      <ul className="m-0 grid list-none gap-4 p-0">
        {q.data?.map((p) => (
          <li key={p.id} className="panel">
            <h2 className="mt-0 text-xl">{pick(p.question_en, p.question_te)}</h2>
            {p.counts ? (
              <ul className="m-0 grid list-none gap-2 p-0">
                {p.options.map((o, i) => {
                  const pct = p.total ? Math.round((p.counts![i] / p.total) * 100) : 0;
                  return (
                    <li key={i} className="relative overflow-hidden rounded-2xl border border-clay bg-cream px-4 py-3">
                      <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${p.voted === i ? "bg-leaf-100" : "bg-sand"}`} style={{ width: `${pct}%` }} />
                      <span className="relative flex justify-between gap-2"><span>{p.voted === i && "✔ "}{pick(o.en, o.te)}</span><strong>{pct}%</strong></span>
                    </li>);
                })}
              </ul>
            ) : (
              <div className="grid gap-2">
                {p.options.map((o, i) => <button key={i} type="button" className="btn btn-secondary !justify-start" disabled={vote.isPending} onClick={() => vote.mutate({ id: p.id, option: i })}>{pick(o.en, o.te)}</button>)}
              </div>
            )}
            <p className="small muted mb-0 mt-3">{p.closed ? pick("Closed", "ముగిసింది") : pick(`Open until ${formatDate(p.closes_on, locale)}`, `${formatDate(p.closes_on, locale)} వరకు`)}
              {p.total != null && ` · ${pick(`${p.total} votes`, `${p.total} ఓట్లు`)}`}</p>
            {vote.isError && <p className="error-box" role="alert">{vote.error.message}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
