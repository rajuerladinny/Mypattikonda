/* 90s Memories: residents' memories and old photos wait here for an editor. Card counts are shown for interest. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import type { Memory } from "../Nineties";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row extends Memory { status: string; reference: string; contact_phone: string; created_at: string }

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export function NinetiesAdmin() {
  const [filter, setFilter] = useState("draft");
  const q = useQuery({ queryKey: ["admin-nineties", filter],
    queryFn: () => request<{ counts: Record<string, number>; memories: Row[] }>("/admin/nineties", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-nineties"], ["nineties"]]);
  const counts = Object.entries(q.data?.counts ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <p className="muted">{ta("Residents' memories of the old town. Before showing one, check the photo is an old photo of the town (not copied from the internet or a film), there are no children's faces without permission, and nothing hurtful about named people. Call the sender if unsure.")}</p>
      {counts.length > 0 && <p className="small">{ta("I remember taps")}: {counts.map(([k, n]) => `${k} ${n}`).join(" · ")}</p>}
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {q.data?.memories.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Photo")}</th><th>{ta("Memory")}</th><th>{ta("Contact")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.memories.map((m) => (
          <tr key={m.id}>
            <td>{m.photo ? <a href={m.photo.src} target="_blank" rel="noreferrer"><img src={(m.photo.variants[0] ?? { url: m.photo.src }).url} alt="" width={72} height={72} style={{ objectFit: "cover", borderRadius: 8 }} /></a> : "—"}</td>
            <td><div className="small" style={{ maxWidth: 480, whiteSpace: "pre-wrap" }}>{m.body}</div>
              <div className="small muted">{[m.place, m.year_text, m.name ?? ta("No name"), m.reference, fmt(m.created_at)].filter(Boolean).join(" · ")}</div></td>
            <td><a href={`tel:${m.contact_phone}`}>{m.contact_phone}</a></td>
            <td>{m.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/nineties/${m.id}/status/${m.status === "published" ? "archived" : "published"}`, { ...auth, method: "POST" }))}>{m.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(() => request(`/admin/nineties/${m.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}
