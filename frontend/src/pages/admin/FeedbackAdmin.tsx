/* Visitor feedback: rating summary, what people want most, and every message. */
import { useQuery } from "@tanstack/react-query";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Item { id: number; rating: number; wants: string[]; body: string | null; page: string | null; name: string | null; contact_phone: string | null; lang: string; done: boolean; created_at: string }
interface Data { total: number; average: number | null; ratings: Record<string, number>; wants: Record<string, number>; items: Item[] }

const FACE: Record<number, string> = { 4: "😍", 3: "🙂", 2: "😐", 1: "🙁" };
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export function FeedbackAdmin() {
  const q = useQuery({ queryKey: ["admin-feedback"], queryFn: () => request<Data>("/admin/feedback", auth) });
  const act = useAct([["admin-feedback"]]);
  const d = q.data;
  return (
    <>
      <p className="muted">{ta("What visitors think of the site. Only editors see this. Tick a message once you've acted on it; call back people who asked for a reply.")}</p>
      <ErrorLine error={act.error} />
      {d && (
        <div className="panel" style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "center", marginBottom: 16 }}>
          <div><strong style={{ fontSize: "2rem" }}>{d.average ?? "—"}</strong> / 4 <div className="small muted">{d.total} {ta("messages")}</div></div>
          <div>{[4, 3, 2, 1].map((r) => <span key={r} style={{ marginRight: 12, fontSize: "1.1rem" }}>{FACE[r]} {d.ratings[r] ?? 0}</span>)}</div>
          <div className="small">{ta("Most asked for")}: {Object.entries(d.wants).map(([k, n]) => `${k} ${n}`).join(" · ") || "—"}</div>
        </div>)}
      {d?.items.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th /><th>{ta("Message")}</th><th>{ta("Contact")}</th><th /></tr></thead>
        <tbody>{d?.items.map((f) => (
          <tr key={f.id} style={f.done ? { opacity: .55 } : undefined}>
            <td style={{ fontSize: "1.6rem" }}>{FACE[f.rating]}</td>
            <td>{f.wants.length > 0 && <div>{f.wants.map((w) => <span key={w} className="tag" style={{ marginRight: 4 }}>{w}</span>)}</div>}
              {f.body && <div className="small" style={{ maxWidth: 520, whiteSpace: "pre-wrap", marginTop: 4 }}>{f.body}</div>}
              <div className="small muted">{fmt(f.created_at)}{f.page && ` · ${f.page}`} · {f.lang}</div></td>
            <td>{f.contact_phone ? <>{f.name && <div>{f.name}</div>}<a href={`tel:${f.contact_phone}`}>{f.contact_phone}</a></> : "—"}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/feedback/${f.id}/done`, { ...auth, method: "POST" }))}>{f.done ? ta("Not done") : ta("Done")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(() => request(`/admin/feedback/${f.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}
