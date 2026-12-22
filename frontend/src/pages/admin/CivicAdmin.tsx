/* Local issues sent by residents: check, publish or send back; then record what an office said, with its source. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { HELP_KINDS, kindIcon, kindName, type Issue, type Office } from "../../components/civic";
import { Picture } from "../../components/Picture";
import { useWords } from "../../components/stockText";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row extends Issue { reference: string; rev: number; sent_at: string; editor_note: string | null; contact: string | null; complaint_number: string | null }
const STATUS: Record<Row["status"], string> = { review: "Waiting for a check", published: "On the site", fixed: "Fixed", returned: "Sent back" };

export function CivicAdmin() {
  const q = useQuery({ queryKey: ["admin-issues"], queryFn: () => request<{ items: Row[]; offices: Office[] }>("/admin/issues", auth) });
  return <>
    <p className="muted">{ta("Read every word and look at the photo before publishing: no names, faces, number plates, accusations or politics. Residents can correct or withdraw their report at any time.")}</p>
    <ErrorLine error={q.error} />
    {q.data?.items.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
    {q.data && <WhichFirst rows={q.data.items.filter((i) => i.status === "published")} />}
    {q.data?.items.map((i) => <One key={`${i.id}-${i.rev}-${i.status}`} i={i} />)}
  </>;
}

function One({ i }: { i: Row }) {
  const { w, when } = useWords();
  const act = useAct([["admin-issues"], ["issues"], ["issue"]]);
  const [noPhoto, setNoPhoto] = useState(false), [noSpot, setNoSpot] = useState(false), [note, setNote] = useState("");
  const post = (path: string, body: unknown) => act.mutate(() => request(`/admin/issues/${i.id}/${path}`, { ...auth, body }));
  return <section className="panel" style={{ marginBottom: 16, overflowWrap: "anywhere" }} data-testid="admin-issue">
    <h3 style={{ marginTop: 0 }}>{kindIcon(i.kind)} {kindName(i.kind, w)} · {i.place}{i.area && ` · ${i.area.name_en}`}</h3>
    <p className="small muted"><span className="tag">{ta(STATUS[i.status])}</span> {i.reference} · {when(i.sent_at)}
      {i.neighbours.same + i.neighbours.fixed > 0 && ` · 👀 ${i.neighbours.same} · ✅ ${i.neighbours.fixed}`}</p>
    <p style={{ whiteSpace: "pre-wrap" }}>{i.details}</p>
    {i.photo && <div style={{ maxWidth: 420 }}><Picture photo={{ ...i.photo, focal_x: .5, focal_y: .5 }} sizes="420px" alt={ta("Photo")} /></div>}
    {i.spot && <p className="small"><a href={`https://www.openstreetmap.org/?mlat=${i.spot.latitude}&mlon=${i.spot.longitude}#map=17/${i.spot.latitude}/${i.spot.longitude}`} target="_blank" rel="noreferrer">🗺️ {ta("Spot on the map")} ↗</a></p>}
    {i.contact && <p className="small">📞 {ta("Private contact")}: <a href={`tel:${i.contact}`}>{i.contact}</a></p>}
    {i.complaint_number && <p className="small">🏛️ {ta("Official complaint number (private)")}: {i.complaint_number}</p>}
    {i.editor_note && <p className="small">↩️ {i.editor_note}</p>}
    <ErrorLine error={act.error} />
    {i.status === "review" && <>
      {i.photo && <label className="check"><input type="checkbox" checked={noPhoto} onChange={(e) => setNoPhoto(e.target.checked)} /> {ta("Delete the photo")}</label>}
      {i.spot && <label className="check"><input type="checkbox" checked={noSpot} onChange={(e) => setNoSpot(e.target.checked)} /> {ta("Delete the spot on the map")}</label>}
      <div className="btn-row"><button className="btn" disabled={act.isPending} onClick={() => post("publish", { rev: i.rev, remove_photo: noPhoto, remove_spot: noSpot })}>{ta("Publish")}</button></div>
      <form className="btn-row" onSubmit={(e) => { e.preventDefault(); post("return", { note }); }}>
        <input className="input" style={{ flex: "1 1 220px" }} minLength={5} maxLength={300} required value={note} onChange={(e) => setNote(e.target.value)} placeholder={ta("What should the sender change?")} aria-label={ta("What should the sender change?")} />
        <button className="btn btn-quiet" disabled={act.isPending}>{ta("Send back")}</button></form></>}
    {(i.status === "published" || i.status === "fixed") && <Say i={i} busy={act.isPending} onSend={(b) => post("say", b)} />}
    {i.help && <p className="small">🤝 {ta("Help day")}: {i.help.on_date} {i.help.start} · {i.help.meet} · 🙋 {i.help.coming} {i.help.off ? <span className="tag">{ta("Called off")}</span>
      : <button className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => confirm(ta("Call off this help day? People who said yes only see it on the page.")) && post("help/cancel", {})}>{ta("Call it off")}</button>}</p>}
    {i.status === "published" && HELP_KINDS.includes(i.kind) && <SetDay n={i.id} busy={act.isPending} onSend={(b) => post("help", b)} />}
    <div className="btn-row">{(i.status === "published" || i.status === "fixed") && <Link className="btn btn-quiet btn-small" to={`/issues/${i.id}`}>{ta("Open its page")}</Link>}
      <button className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(() => request(`/admin/issues/${i.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button></div>
  </section>;
}

function SetDay({ n, busy, onSend }: { n: number; busy: boolean; onSend: (b: unknown) => void }) {
  const [on, setOn] = useState(""), [start, setStart] = useState("07:00"), [meet, setMeet] = useState(""), [note, setNote] = useState("");
  return <details><summary><strong>{ta("Set a help day")}</strong></summary>
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSend({ on_date: on, start, meet, note: note || null }); }}>
      <p className="small muted">{ta("Only for light, safe work in a public place by daylight: no wires, traffic, drains or sharp waste. Someone you know must be there to lead it.")}</p>
      <div className="field"><label htmlFor={"hd" + n}>{ta("Day")}</label><input id={"hd" + n} type="date" className="input" required value={on} onChange={(e) => setOn(e.target.value)} /></div>
      <div className="field"><label htmlFor={"hs" + n}>{ta("Start time")}</label><input id={"hs" + n} type="time" className="input" required value={start} onChange={(e) => setStart(e.target.value)} /></div>
      <div className="field"><label htmlFor={"hm" + n}>{ta("Where to meet")}</label><input id={"hm" + n} className="input" required minLength={3} maxLength={160} value={meet} onChange={(e) => setMeet(e.target.value)} /></div>
      <div className="field"><label htmlFor={"hn" + n}>{ta("What to do and bring (optional)")}</label><textarea id={"hn" + n} rows={2} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div><button className="btn" disabled={busy}>{ta("Set the day")}</button></div>
    </form></details>;
}

/** A town poll on which open issue should be fixed first. */
function WhichFirst({ rows }: { rows: Row[] }) {
  const { w } = useWords();
  const act = useAct([["polls"], ["admin-polls"], ["live"]]);
  const [ids, setIds] = useState<number[]>([]), [until, setUntil] = useState("");
  if (rows.length < 2) return null;
  return <details className="panel" style={{ marginBottom: 16 }}><summary><strong>🗳️ {ta("Ask the town which to fix first")}</strong></summary>
    <form className="form" onSubmit={(e) => { e.preventDefault(); act.mutate(async () => { await request("/admin/issues/poll", { ...auth, body: { issues: ids, closes_on: until } }); setIds([]); }); }}>
      <p className="small muted">{ta("Choose 2 to 6 issues. The poll shows at once on the Local issues and Town polls pages; end it early in the Polls tab.")}</p>
      {rows.map((i) => <label key={i.id} className="check"><input type="checkbox" checked={ids.includes(i.id)} disabled={!ids.includes(i.id) && ids.length >= 6} onChange={(e) => setIds(e.target.checked ? [...ids, i.id] : ids.filter((x) => x !== i.id))} /> {kindIcon(i.kind)} {kindName(i.kind, w)}: {i.place}</label>)}
      <div className="field"><label htmlFor="wf-until">{ta("Closes on")}</label><input id="wf-until" type="date" className="input" required value={until} onChange={(e) => setUntil(e.target.value)} /></div>
      <ErrorLine error={act.error} />
      {act.isSuccess && <p role="status">✓ {ta("The poll is open.")}</p>}
      <div><button className="btn" disabled={act.isPending || ids.length < 2}>{ta("Start the poll")}</button></div>
    </form></details>;
}

function Say({ i, busy, onSend }: { i: Row; busy: boolean; onSend: (b: unknown) => void }) {
  const [by, setBy] = useState<"office" | "editor">("office"), [body, setBody] = useState(""), [source, setSource] = useState(""), [url, setUrl] = useState(""), [turn, setTurn] = useState(false);
  const n = i.id;
  return <details><summary><strong>{ta("Add an update")}</strong></summary>
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSend({ by, body, source: source || null, source_url: url || null, fixed: turn ? i.status !== "fixed" : null }); }}>
      <div className="field"><label htmlFor={"by" + n}>{ta("Who said it?")}</label><select id={"by" + n} value={by} onChange={(e) => setBy(e.target.value as "office")}><option value="office">{ta("A government office")}</option><option value="editor">{ta("Us, the editors")}</option></select></div>
      <div className="field"><label htmlFor={"bd" + n}>{ta("What was said")}</label><textarea id={"bd" + n} rows={3} minLength={5} maxLength={600} required value={body} onChange={(e) => setBody(e.target.value)} /></div>
      <div className="field"><label htmlFor={"so" + n}>{ta("Source: letter, website, or who told you and when")}</label><input id={"so" + n} className="input" maxLength={200} required={by === "office"} value={source} onChange={(e) => setSource(e.target.value)} /></div>
      <div className="field"><label htmlFor={"su" + n}>{ta("Link (optional)")}</label><input id={"su" + n} className="input" type="url" maxLength={400} value={url} onChange={(e) => setUrl(e.target.value)} /></div>
      <label className="check"><input type="checkbox" checked={turn} onChange={(e) => setTurn(e.target.checked)} /> {i.status === "fixed" ? ta("Also open it again") : ta("Also mark it fixed")}</label>
      <div><button className="btn" disabled={busy}>{ta("Add")}</button></div>
    </form></details>;
}
