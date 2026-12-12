/* Instagram posts about the town: paste a link to show it at once, or approve what residents send. */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row { id: number; url: string; kind: "p" | "reel"; handle: string | null; note: string | null; status: "draft" | "published" | "archived";
  source: "editor" | "resident"; contact: string | null; created_at: string }

export function InstagramAdmin() {
  const q = useQuery({ queryKey: ["admin-instagram"], queryFn: () => request<Row[]>("/admin/instagram", auth) });
  const act = useAct([["admin-instagram"], ["instagram"], ["sections"], ["live"]]);
  const [url, setUrl] = useState("");
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState("");
  const add = (e: FormEvent) => {
    e.preventDefault();
    act.mutate(async () => {
      await request("/admin/instagram", { ...auth, body: { url: url.trim(), handle: handle.trim() || null, note: note.trim() || null } });
      setUrl(""); setHandle(""); setNote("");
    });
  };
  const status = (id: number, v: "published" | "archived") => act.mutate(() => request(`/admin/instagram/${id}/status/${v}`, { ...auth, method: "POST" }));
  const remove = (id: number) => confirm(ta("Delete this post from the site?")) && act.mutate(() => request(`/admin/instagram/${id}`, { ...auth, method: "DELETE" }));
  const rows = q.data ?? [];
  const waiting = rows.filter((r) => r.status === "draft");
  const shown = rows.filter((r) => r.status === "published");
  const row = (r: Row) => (
    <li key={r.id} className="panel" style={{ padding: 12 }}>
      <p style={{ margin: 0 }}><strong>{r.handle ? `@${r.handle}` : ta("No name given")}</strong>
        {r.source === "resident" && <span className="small muted"> · {ta("From a resident")}</span>}
        {" · "}<a href={r.url} target="_blank" rel="noopener noreferrer">{ta("Open on Instagram")} ↗</a></p>
      {r.note && <p style={{ margin: "6px 0" }}>{r.note}</p>}
      {r.contact && <p className="small" style={{ margin: "6px 0" }}>{ta("Contact (private)")}: {r.contact}</p>}
      <div className="btn-row">
        {r.status !== "published"
          ? <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => status(r.id, "published")}>✅ {ta("Show on the site")}</button>
          : <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => status(r.id, "archived")}>{ta("Hide it")}</button>}
        <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => remove(r.id)}>{ta("Delete")}</button>
      </div>
    </li>);
  return (
    <>
      <p className="muted">{ta("Show Instagram posts about the town. Only the link is kept; the post stays on Instagram with its creator. Open each link first and check it's about the town, kind and not an advert. Residents can send posts from the Instagram page; they wait here for you.")}</p>
      <form className="panel" onSubmit={add} style={{ display: "grid", gap: 8, marginBottom: 16 }}>
        <label>{ta("Post or reel link")} <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/p/…" required maxLength={300} /></label>
        <label>{ta("Who posted it (@name)")} <input className="input" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@name" maxLength={31} /></label>
        <label>{ta("One line about it")} <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></label>
        <div><button type="submit" className="btn btn-small" disabled={act.isPending || !url.trim()}>{ta("Add and show")}</button></div>
        <ErrorLine error={act.error} />
      </form>
      <h3>{ta("Waiting for a check")} <span className="small muted">({waiting.length})</span></h3>
      {waiting.length === 0 ? <p className="muted small">{ta("Nothing waiting.")}</p> : <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 10 }}>{waiting.map(row)}</ul>}
      <h3>{ta("Shown on the site")} <span className="small muted">({shown.length})</span></h3>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 10 }}>{shown.map(row)}</ul>
    </>
  );
}
