/* Home services: workers wait here until an editor has called them. "Verified" means an editor has also seen an ID. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { siteUrl } from "../../ooru";
import { SKILLS, type Worker } from "../HomeServices";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row extends Worker { status: string; reference: string; created_at: string }

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export function HomeServicesAdmin() {
  const [filter, setFilter] = useState("draft");
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const q = useQuery({ queryKey: ["admin-home-services", filter],
    queryFn: () => request<{ bookings: Record<string, number>; workers: Row[] }>("/admin/home-services", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-home-services"], ["home-services"]]);
  const stats = Object.entries(q.data?.bookings ?? {});
  const newLink = (w: Row) => act.mutate(async () => {
    const r = await request<{ manage_key: string }>(`/admin/home-services/${w.id}/new-link`, { ...auth, method: "POST" });
    setLink({ name: w.name, url: `${siteUrl("/home-services/my")}#k=${encodeURIComponent(r.manage_key)}` });
  });
  return (
    <>
      <p className="muted">{ta("Workers who joined for home services. Call each one before publishing: check the name, the work they do and the area. Tick Verified only after you have seen an ID card. The resident pays the worker directly.")}</p>
      {stats.length > 0 && <p className="small">{ta("Bookings")}: {stats.map(([k, n]) => `${k} ${n}`).join(" · ")}</p>}
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {link && (
        <div className="panel panel-mist" style={{ marginBottom: 12 }}>
          <p className="small" style={{ marginTop: 0 }}>{ta("New private link for")} {link.name}. {ta("The old link no longer works. Send this one only to the worker.")}</p>
          <input className="input" readOnly value={link.url} onFocus={(e) => e.target.select()} />
        </div>)}
      {q.data?.workers.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Photo")}</th><th>{ta("Worker")}</th><th>{ta("Contact")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.workers.map((w) => (
          <tr key={w.id}>
            <td>{w.photo ? <a href={w.photo.src} target="_blank" rel="noreferrer"><img src={(w.photo.variants[0] ?? { url: w.photo.src }).url} alt="" width={64} height={64} style={{ objectFit: "cover", borderRadius: 8 }} /></a> : "—"}</td>
            <td><strong>{w.name}</strong>{w.verified && " ✓"}
              <div className="small">{w.skills.map((s) => SKILLS[s]?.en ?? s).join(", ")}</div>
              <div className="small muted">{[w.area, w.years != null ? `${w.years} yrs` : null, w.charges, w.reference, fmt(w.created_at)].filter(Boolean).join(" · ")}</div>
              {w.about && <div className="small" style={{ maxWidth: 420, whiteSpace: "pre-wrap" }}>{w.about}</div>}
              {w.rating_count > 0 && <div className="small">★ {w.rating} ({w.rating_count}) · {w.jobs_done} {ta("jobs done")}</div>}</td>
            <td><a href={`tel:${w.phone}`}>{w.phone}</a></td>
            <td>{w.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/home-services/${w.id}/status/${w.status === "published" ? "archived" : "published"}`, { ...auth, method: "POST" }))}>{w.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/home-services/${w.id}/verified/${!w.verified}`, { ...auth, method: "POST" }))}>{w.verified ? ta("Remove ✓") : ta("ID seen ✓")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Make a new private link? The old one will stop working.")) && newLink(w)}>{ta("New link")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this worker and their bookings for good?")) && act.mutate(() => request(`/admin/home-services/${w.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}
