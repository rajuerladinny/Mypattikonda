import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { useOoru } from "../../ooru";
import { formatDate, telHref } from "../../util";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta, taPick } from "./adminLang";

/* Timings from the temples and clinics themselves: the answers waiting for a call, and the WhatsApp message with the
   form's link for each place that has none yet. */

interface Report {
  id: number; kind: "worship" | "clinic"; name: string; locality: string | null; gone: boolean; hours_spec: string; now_spec: string | null; note: string | null;
  role: string; phone: string; doctor: string | null; qualification: string | null; specialty: string | null; public_phone: string | null; sent_on: string;
}
interface Ask { id: string; kind: "worship" | "clinic"; name_en: string; name_te: string | null; locality: string | null; has: boolean; url: string }

const ROLE: Record<string, string> = { priest: "Priest, pastor or imam", committee: "Committee", doctor: "Doctor", staff: "Staff" };

export function askText(a: Ask, town: { name_en: string; name_te: string }): string {
  const te = a.name_te ?? a.name_en;
  return a.kind === "worship"
    ? `నమస్కారం! "మన ఊరు" ${town.name_te} సైట్‌లో ${te} సమయాలు చూపించాలనుకుంటున్నాం. కింది లింక్‌లో తెరిచే, మూసే సమయాలు పంపగలరా? ఇది ఉచితం.\n\n`
      + `Hello! We would like to show the timings of ${a.name_en} on Mana Ooru, the ${town.name_en} town guide. Could you send the opening and closing times here? It is free.\n\n${a.url}`
    : `నమస్కారం! "మన ఊరు" ${town.name_te} సైట్‌లో ${te} డాక్టర్ల ఓపీడీ సమయాలు చూపించాలనుకుంటున్నాం. కింది లింక్‌లో పంపగలరా? ఇది ఉచితం.\n\n`
      + `Hello! We would like to show the OPD timings of the doctors at ${a.name_en} on Mana Ooru, the ${town.name_en} town guide. Could you send them here? It is free.\n\n${a.url}`;
}

function Waiting({ r, onDone }: { r: Report; onDone: (text: string, path: string | null) => void }) {
  const act = useAct([["admin-timing-reports"], ["admin-today"], ["admin-doctors"], ["admin-places"], ["doctors"], ["places"], ["place"]]);
  const [spec, setSpec] = useState(r.hours_spec);
  const [note, setNote] = useState(r.note ?? "");
  const title = r.doctor ? `${r.doctor}, ${r.name}` : r.name;
  const decide = (approve: boolean) => act.mutate(async () => {
    const { path } = await request<{ path: string | null }>(`/admin/timing-reports/${r.id}`, { ...auth, body: approve ? { approve, hours_spec: spec, note: note || null } : { approve } });
    onDone(`${title}: ${approve ? ta("now on the site") : ta("removed")}`, path);
  });
  return <li className="panel" style={{ padding: 16 }} data-testid="timing-report">
    <strong>{title}</strong>
    <div className="small muted">{[r.qualification, r.specialty, r.locality].filter(Boolean).join(" · ")}</div>
    <p style={{ margin: "8px 0" }}><a className="btn btn-small" href={telHref(r.phone)}>📞 {r.phone}</a>{" "}
      <span className="small muted">{ta(ROLE[r.role] ?? r.role)} · {formatDate(r.sent_on.slice(0, 10), taPick("en-IN", "te-IN"))}</span></p>
    {r.gone && <p className="notice">{ta("This place is no longer on the site.")}</p>}
    {r.now_spec && <p className="small">{ta("On the site now")}: {r.now_spec}</p>}
    <div className="field"><label htmlFor={`tr-spec-${r.id}`}>{ta("Timings (correct them if the call says otherwise)")}</label>
      <input id={`tr-spec-${r.id}`} className="input" value={spec} onChange={(e) => setSpec(e.target.value)} /></div>
    <div className="field"><label htmlFor={`tr-note-${r.id}`}>{ta("Note shown with them")}</label>
      <input id={`tr-note-${r.id}`} className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></div>
    {r.public_phone && <p className="small">{ta("Clinic phone to show")}: {r.public_phone}</p>}
    <ErrorLine error={act.error} />
    <div className="btn-row">
      <button type="button" className="btn btn-small" disabled={act.isPending || r.gone} aria-label={`${ta("I called: show it on the site")}: ${title}`} onClick={() => decide(true)}>{ta("I called: show it on the site")}</button>
      <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} aria-label={`${ta("Not right, remove")}: ${title}`}
        onClick={() => confirm(`${title}: ${ta("remove these timings?")}`) && decide(false)}>{ta("Not right, remove")}</button>
    </div>
  </li>;
}

export function TimingsAdmin() {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["admin-timing-reports", town.slug], queryFn: () => request<{ waiting: Report[]; ask: Ask[] }>("/admin/timing-reports", auth) });
  const [done, setDone] = useState<{ text: string; path: string | null } | null>(null);
  const [kind, setKind] = useState<"worship" | "clinic">("worship");
  const [term, setTerm] = useState("");
  const d = q.data;
  const all = d?.ask.filter((a) => a.kind === kind) ?? [];
  const want = term.trim().toLowerCase();
  const ask = all.filter((a) => !a.has && (!want || `${a.name_en} ${a.name_te ?? ""} ${a.locality ?? ""}`.toLowerCase().includes(want)));
  return <div data-testid="timings-admin">
    <h2>{ta("Timings from temples and clinics")}</h2>
    <p className="muted" style={{ maxWidth: 760 }}>{ta("Send the form to a priest or a clinic you know. Call the number that comes with each answer before you approve it. The number is deleted when you decide.")}</p>
    <ErrorLine error={q.error} />
    {done && <p className="success" role="status">{done.text}{done.path && <> · <Link to={done.path}>{ta("See the page")}</Link></>}</p>}
    {d && <>
      <h3>{ta("Waiting for your call")} ({d.waiting.length})</h3>
      {d.waiting.length === 0 ? <p>{ta("Nothing is waiting.")}</p>
        : <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>{d.waiting.map((r) => <Waiting key={r.id} r={r} onDone={(text, path) => setDone({ text, path })} />)}</ul>}
      <h3>{ta("Ask for timings")}</h3>
      <div className="seg" role="group" aria-label={ta("Kind of place")} style={{ marginBottom: 12 }}>
        {(["worship", "clinic"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
          {ta(k === "worship" ? "Places of worship" : "Clinics and hospitals")}</button>)}
      </div>
      <p className="small muted">{ta("With timings")}: {all.filter((a) => a.has).length} / {all.length}. {ta("The site sends nothing by itself: WhatsApp opens with the message, and you choose who gets it.")}</p>
      <div className="field"><label htmlFor="ta-find">{ta("Find by name")}</label>
        <input id="ta-find" type="search" className="input" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
      {ask.length === 0 ? <p className="panel panel-mist">{ta("Nothing here.")}</p>
        : <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }} data-testid="timings-ask">{ask.slice(0, 100).map((a) => <li key={a.id} className="panel"
          style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: 12 }}>
          <span style={{ flex: "1 1 200px" }}><strong>{taPick(a.name_en, a.name_te)}</strong>{a.locality && <><br /><span className="small muted">{a.locality}</span></>}</span>
          <a className="btn btn-whatsapp btn-small" href={"https://wa.me/?text=" + encodeURIComponent(askText(a, town))} target="_blank" rel="noopener noreferrer"
            aria-label={`${ta("WhatsApp message")}: ${a.name_en}`}>{ta("WhatsApp message")}</a>
          <a className="small" href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`${ta("Open the form")}: ${a.name_en}`}>{ta("Open the form")}</a>
        </li>)}</ul>}
    </>}
  </div>;
}
