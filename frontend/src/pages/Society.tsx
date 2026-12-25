import { forApp } from "../inApp";
import { AssociationSteps } from "../components/LocalOnboarding";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import type { Area } from "../components/AreaBar";
import { useLang } from "../i18n";
import { ooruSlug, useOoru } from "../ooru";
import { formatShow, useTitle } from "../util";
import { MembersAdmin } from "./SocietySpace";

/* Apartment and residents' associations. Without a link: ask to join (editors call the contact, then
   send a private link). With the link (key after "#", kept on this phone): post notices for the area. */

type T3 = [string, string, string];
interface Mine {
  name: string; area: { slug: string; name_en: string; name_te: string | null } | null; max_live: number; max_days: number; members_enabled?: boolean;
  notices: { id: number; kind: string; title_en: string; starts_at: string; ends_at: string | null; status: string; live: boolean }[];
}
const STORE = "mana-ooru-society-key";
const read = () => { try { return localStorage.getItem(STORE) || ""; } catch { return ""; } };
const save = (k: string) => { try { localStorage.setItem(STORE, k); } catch { /* private mode */ } };
const KINDS = forApp<[string, string, T3]>([
  ["water", "💧", ["Water", "నీరు", "ನೀರು"]], ["power", "⚡", ["Power", "కరెంటు", "ವಿದ್ಯುತ್"]], ["road", "🚧", ["Road / parking", "రోడ్డు / పార్కింగ్", "ರಸ್ತೆ / ಪಾರ್ಕಿಂಗ್"]],
  ["health", "🩺", ["Health camp", "ఆరోగ్య శిబిరం", "ಆರೋಗ್ಯ ಶಿಬಿರ"]], ["general", "📢", ["Meeting / other", "సమావేశం / ఇతర", "ಸಭೆ / ಇತರೆ"]],
]);

async function call<R>(key: string, path: string, init?: RequestInit): Promise<R> {
  const r = await fetch(`/api${path}`, { ...init, headers: { "X-Society-Key": key, "X-Location": ooruSlug(), "Content-Type": "application/json" } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail ?? `Error ${r.status}`);
  return r.status === 204 ? (undefined as R) : r.json();
}

export function Society() {
  const { lang } = useLang();
  const T = (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
  useTitle(T(["Apartment and society notices", "అపార్ట్‌మెంట్, సొసైటీ ప్రకటనలు", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್, ಸೊಸೈಟಿ ಪ್ರಕಟಣೆಗಳು"]));
  const [key, setKey] = useState("");
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) { save(h); history.replaceState(null, "", window.location.pathname); }
    setKey(h || read());
  }, []);
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <h1>🏢 {T(["Apartment and society notices", "అపార్ట్‌మెంట్, సొసైటీ ప్రకటనలు", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್, ಸೊಸೈಟಿ ಪ್ರಕಟಣೆಗಳು"])}</h1>
      {key ? <Panel k={key} T={T} onForget={() => { save(""); setKey(""); }} /> : <Join T={T} />}
    </div>
  );
}

function Join({ T }: { T: (x: T3) => string }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const areas = useQuery({ queryKey: ["towns"], queryFn: () => request<Area[]>("/towns"), staleTime: 10 * 60_000 });
  const [f, setF] = useState({ name: "", area_slug: "", address: "", homes: "", contact_name: "", phone: "", message: "", website: "" });
  const m = useMutation({ mutationFn: () => request<{ reference: string }>("/societies/join", { method: "POST", body: {
    ...f, area_slug: f.area_slug || null, homes: f.homes ? Number(f.homes) : null, address: f.address || null, message: f.message || null, website: f.website || null } }) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (m.isSuccess) return (
    <p className="panel" role="status">✅ {T(["Thank you. An editor will call the contact number, and then send your association a private link to post notices. Your reference:", "ధన్యవాదాలు. ఎడిటర్ ఫోన్ చేసి, ప్రకటనలు పెట్టడానికి ప్రైవేట్ లింక్ పంపుతారు. మీ రిఫరెన్స్:", "ಧನ್ಯವಾದಗಳು. ಸಂಪಾದಕರು ಕರೆ ಮಾಡಿ, ಪ್ರಕಟಣೆ ಹಾಕಲು ಖಾಸಗಿ ಲಿಂಕ್ ಕಳುಹಿಸುತ್ತಾರೆ. ನಿಮ್ಮ ರೆಫರೆನ್ಸ್:"])} <strong>{m.data.reference}</strong>{" "}
      <Link to={`/contact?ref=${m.data.reference}`}>{T(["Check its status", "స్థితి చూడండి", "ಸ್ಥಿತಿ ನೋಡಿ"])}</Link></p>);
  const label = (a: Area) => (lang !== "en" && a.name_te ? a.name_te : a.name_en);
  const list = (areas.data ?? []).filter((a) => (town.kind === "city" ? a.kind === "area" : true));
  return (
    <>
      {town.slug==="bengaluru" && <AssociationSteps/>}
      <p>{T(["Is your apartment or residents' association on the site? Once an editor has checked it, it can post notices for its own building or area: water cuts, power shutdowns, lift work, meetings. They show on the notices page with your association's name.",
        "మీ అపార్ట్‌మెంట్ లేదా నివాసితుల సంఘం సైట్‌లో ఉందా? ఎడిటర్ సరిచూసిన తర్వాత, మీ భవనం లేదా ప్రాంతానికి ప్రకటనలు పెట్టవచ్చు: నీటి కోత, కరెంటు నిలిపివేత, లిఫ్ట్ పని, సమావేశాలు. అవి మీ సంఘం పేరుతో ప్రకటనల పేజీలో కనిపిస్తాయి.",
        "ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಅಥವಾ ನಿವಾಸಿಗಳ ಸಂಘ ಸೈಟ್‌ನಲ್ಲಿದೆಯೇ? ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದ ನಂತರ, ನಿಮ್ಮ ಕಟ್ಟಡ ಅಥವಾ ಪ್ರದೇಶಕ್ಕೆ ಪ್ರಕಟಣೆಗಳನ್ನು ಹಾಕಬಹುದು: ನೀರು ಕಡಿತ, ವಿದ್ಯುತ್ ಸ್ಥಗಿತ, ಲಿಫ್ಟ್ ಕೆಲಸ, ಸಭೆಗಳು. ಅವು ನಿಮ್ಮ ಸಂಘದ ಹೆಸರಿನೊಂದಿಗೆ ಪ್ರಕಟಣೆ ಪುಟದಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ."])}</p>
      <form className="panel form" style={{ maxWidth: "none" }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <div className="field"><label htmlFor="so-name">{T(["Association name", "సంఘం పేరు", "ಸಂಘದ ಹೆಸರು"])}</label>
          <input id="so-name" className="input" required minLength={3} maxLength={120} value={f.name} onChange={set("name")} placeholder="Green Meadows Apartment Owners' Association" /></div>
        {list.length > 0 && <div className="field"><label htmlFor="so-area">{T(["Area", "ప్రాంతం", "ಪ್ರದೇಶ"])}</label>
          <select id="so-area" value={f.area_slug} onChange={set("area_slug")}><option value="">{town.name_en}</option>{list.map((a) => <option key={a.slug} value={a.slug}>{label(a)}</option>)}</select></div>}
        <div className="field"><label htmlFor="so-addr">{T(["Building or street (shown on your notices)", "భవనం లేదా వీధి (ప్రకటనలపై కనిపిస్తుంది)", "ಕಟ್ಟಡ ಅಥವಾ ರಸ್ತೆ (ಪ್ರಕಟಣೆಗಳಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ)"])}</label>
          <input id="so-addr" className="input" maxLength={200} value={f.address} onChange={set("address")} /></div>
        <div className="field"><label htmlFor="so-homes">{T(["Number of homes", "ఇళ్ల సంఖ్య", "ಮನೆಗಳ ಸಂಖ್ಯೆ"])}</label>
          <input id="so-homes" className="input" inputMode="numeric" value={f.homes} onChange={(e) => setF({ ...f, homes: e.target.value.replace(/\D/g, "") })} style={{ maxWidth: 160 }} /></div>
        <div className="field"><label htmlFor="so-cn">{T(["Contact person (secretary or president)", "సంప్రదింపు వ్యక్తి (కార్యదర్శి లేదా అధ్యక్షుడు)", "ಸಂಪರ್ಕ ವ್ಯಕ್ತಿ (ಕಾರ್ಯದರ್ಶಿ ಅಥವಾ ಅಧ್ಯಕ್ಷರು)"])}</label>
          <input id="so-cn" className="input" required minLength={2} maxLength={80} value={f.contact_name} onChange={set("contact_name")} /></div>
        <div className="field"><label htmlFor="so-ph">{T(["Their phone number", "వారి ఫోన్ నంబర్", "ಅವರ ಫೋನ್ ಸಂಖ್ಯೆ"])}</label>
          <input id="so-ph" className="input" required type="tel" inputMode="tel" pattern="[0-9+\- ]{10,16}" value={f.phone} onChange={set("phone")} style={{ maxWidth: 240 }} />
          <p className="small muted">{T(["Only editors see it, to call and check. It's never published.", "ఎడిటర్లు మాత్రమే చూస్తారు, ఫోన్ చేసి సరిచూడటానికి. ఎప్పుడూ ప్రచురించం.", "ಸಂಪಾದಕರು ಮಾತ್ರ ನೋಡುತ್ತಾರೆ, ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಲು. ಎಂದಿಗೂ ಪ್ರಕಟಿಸುವುದಿಲ್ಲ."])}</p></div>
        <div className="field"><label htmlFor="so-msg">{T(["Anything else (optional)", "ఇంకా ఏమైనా (ఐచ్ఛికం)", "ಇನ್ನೇನಾದರೂ (ಐಚ್ಛಿಕ)"])}</label>
          <textarea id="so-msg" className="input" rows={3} maxLength={1000} value={f.message} onChange={set("message")} /></div>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" value={f.website} onChange={set("website")} />
        <button className="btn" disabled={m.isPending}>{T(["Ask to join", "చేరడానికి అడగండి", "ಸೇರಲು ಕೇಳಿ"])}</button>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      </form>
    </>
  );
}

function Panel({ k, T, onForget }: { k: string; T: (x: T3) => string; onForget: () => void }) {
  const { locale } = useLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["society", k], retry: false, queryFn: () => call<Mine>(k, "/society") });
  // India time for the form, whatever the phone's time zone; the server reads it as India time too.
  const local = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(" ", "T");
  const soon = new Date(Date.now() + 60 * 60_000);
  const [f, setF] = useState({ kind: "water", title: "", details: "", starts_at: local(soon), ends_at: local(new Date(soon.getTime() + 6 * 3600_000)) });
  const post = useMutation({
    mutationFn: () => call(k, "/society/notices", { method: "POST", body: JSON.stringify({ ...f, details: f.details || null, starts_at: f.starts_at, ends_at: f.ends_at }) }),
    onSuccess: () => { setF({ ...f, title: "", details: "" }); qc.invalidateQueries({ queryKey: ["society", k] }); qc.invalidateQueries({ queryKey: ["notices"] }); },
  });
  const remove = useMutation({ mutationFn: (id: number) => call(k, `/society/notices/${id}`, { method: "DELETE" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["society", k] }) });
  if (q.isError) return (
    <><p className="error-box" role="alert">{q.error.message}</p>
      <button type="button" className="btn btn-quiet" onClick={onForget}>{T(["Ask to join instead", "బదులుగా చేరడానికి అడగండి", "ಬದಲಿಗೆ ಸೇರಲು ಕೇಳಿ"])}</button></>);
  const d = q.data;
  if (!d) return <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />;
  const live = d.notices.filter((n) => n.live).length;
  return (
    <>
      <p><strong>{d.name}</strong>{d.area ? ` · ${d.area.name_en}` : ""}</p>
      <form className="panel form" style={{ maxWidth: "none" }} onSubmit={(e: FormEvent) => { e.preventDefault(); post.mutate(); }}>
        <h2 style={{ marginTop: 0 }}>{T(["Post a notice", "ప్రకటన పెట్టండి", "ಪ್ರಕಟಣೆ ಹಾಕಿ"])}</h2>
        <ul className="chips" aria-label={T(["Kind", "రకం", "ವಿಧ"])}>{KINDS.map(([kind, icon, label]) => (
          <li key={kind}><button type="button" className={`chip${f.kind === kind ? " chip-on" : ""}`} aria-pressed={f.kind === kind} onClick={() => setF({ ...f, kind })}>{icon} {T(label)}</button></li>))}</ul>
        <div className="field"><label htmlFor="sn-title">{T(["What is happening", "ఏం జరుగుతోంది", "ಏನಾಗುತ್ತಿದೆ"])}</label>
          <input id="sn-title" className="input" required minLength={5} maxLength={160} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="No water 10am–4pm, tank cleaning" /></div>
        <div className="field"><label htmlFor="sn-det">{T(["Details (optional)", "వివరాలు (ఐచ్ఛికం)", "ವಿವರಗಳು (ಐಚ್ಛಿಕ)"])}</label>
          <textarea id="sn-det" className="input" rows={3} maxLength={1000} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></div>
        <div className="btn-row">
          <div className="field" style={{ margin: 0 }}><label htmlFor="sn-from">{T(["From", "నుండి", "ಇಂದ"])}</label><input id="sn-from" className="input" type="datetime-local" required value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="sn-to">{T(["Until", "వరకు", "ವರೆಗೆ"])}</label><input id="sn-to" className="input" type="datetime-local" required value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></div>
        </div>
        <p className="small muted">{T([`It goes live at once with your association's name. At most ${d.max_live} live at a time, each for up to ${d.max_days} days.`, `మీ సంఘం పేరుతో వెంటనే కనిపిస్తుంది. ఒకేసారి గరిష్ఠంగా ${d.max_live}, ఒక్కొక్కటి ${d.max_days} రోజుల వరకు.`, `ನಿಮ್ಮ ಸಂಘದ ಹೆಸರಿನೊಂದಿಗೆ ತಕ್ಷಣ ಕಾಣಿಸುತ್ತದೆ. ಒಮ್ಮೆಗೆ ಗರಿಷ್ಠ ${d.max_live}, ಪ್ರತಿಯೊಂದು ${d.max_days} ದಿನಗಳವರೆಗೆ.`])} ({live}/{d.max_live})</p>
        <button className="btn" disabled={post.isPending}>{T(["Post notice", "ప్రకటన పెట్టండి", "ಪ್ರಕಟಣೆ ಹಾಕಿ"])}</button>
        {post.isError && <p className="error-box" role="alert">{post.error.message}</p>}
        {post.isSuccess && <p className="success" role="status">✅ {T(["Posted. It's on the notices page.", "పెట్టాం. ప్రకటనల పేజీలో ఉంది.", "ಹಾಕಲಾಗಿದೆ. ಪ್ರಕಟಣೆ ಪುಟದಲ್ಲಿದೆ."])} <Link to="/notices">{T(["See it", "చూడండి", "ನೋಡಿ"])}</Link></p>}
      </form>
      <h2>{T(["Your notices", "మీ ప్రకటనలు", "ನಿಮ್ಮ ಪ್ರಕಟಣೆಗಳು"])}</h2>
      {d.notices.length === 0 && <p className="muted">{T(["None yet.", "ఇంకా లేవు.", "ಇನ್ನೂ ಇಲ್ಲ."])}</p>}
      <ul className="m-0 list-none p-0">{d.notices.map((n) => (
        <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-clay py-2">
          <span><strong>{n.title_en}</strong><span className="small muted"> · {formatShow(n.starts_at, locale)}{n.ends_at ? ` – ${formatShow(n.ends_at, locale)}` : ""}</span>
            {" "}<span className="tag">{n.live ? T(["live", "కనిపిస్తోంది", "ಕಾಣಿಸುತ್ತಿದೆ"]) : n.status === "archived" ? T(["removed", "తీసేశాం", "ತೆಗೆದಿದೆ"]) : T(["ended", "ముగిసింది", "ಮುಗಿದಿದೆ"])}</span></span>
          {n.live && <button type="button" className="btn btn-quiet btn-small" disabled={remove.isPending} onClick={() => confirm(T(["Remove this notice?", "ఈ ప్రకటన తీసేయాలా?", "ಈ ಪ್ರಕಟಣೆ ತೆಗೆಯಬೇಕೇ?"])) && remove.mutate(n.id)}>{T(["Remove", "తీసేయండి", "ತೆಗೆಯಿರಿ"])}</button>}
        </li>))}</ul>
      <MembersAdmin k={k} T={T} enabled={!!d.members_enabled} />
      <p className="small muted" style={{ marginTop: 24 }}>{T(["This phone remembers your association's private link. Keep it within the committee; ask the editors for a new one if it was shared by mistake.", "ఈ ఫోన్ మీ సంఘం ప్రైవేట్ లింక్‌ను గుర్తుంచుకుంటుంది. కమిటీలోనే ఉంచండి; పొరపాటున షేర్ అయితే ఎడిటర్లను కొత్తది అడగండి.", "ಈ ಫೋನ್ ನಿಮ್ಮ ಸಂಘದ ಖಾಸಗಿ ಲಿಂಕ್ ನೆನಪಿಟ್ಟುಕೊಳ್ಳುತ್ತದೆ. ಸಮಿತಿಯೊಳಗೆ ಇಡಿ; ತಪ್ಪಾಗಿ ಹಂಚಿದರೆ ಸಂಪಾದಕರನ್ನು ಹೊಸದನ್ನು ಕೇಳಿ."])}</p>
    </>
  );
}
