/* "Delete my data" requests: call the number, see how much is kept under it, delete it in one step. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Req { id: number; reference: string; town: string | null; status: "open" | "done" | "refused"; note: string | null; phone: string | null; needs_admin: boolean; removed: Record<string, number>; created_at: string; closed_on: string | null }
interface Held { found: Record<string, number>; by_hand: { what: string; name: string }[]; elsewhere: boolean }

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });
const Counts = ({ of }: { of: Record<string, number> }) => <ul className="mt-0">{Object.entries(of).map(([k, n]) => <li key={k}>{ta(k)}: <strong>{n}</strong></li>)}</ul>;

export function DeleteRequestsAdmin() {
  const q = useQuery({ queryKey: ["admin-data-requests"], queryFn: () => request<Req[]>("/admin/data-requests", auth) });
  const open = q.data?.filter((r) => r.status === "open") ?? [];
  const closed = q.data?.filter((r) => r.status !== "open") ?? [];
  return (
    <div style={{ maxWidth: 760 }}>
      <p className="muted">{ta("People ask here to have everything under their phone number deleted. Call the number first: anyone can type someone else's number. Deleting can't be undone.")}</p>
      {q.isError && <ErrorLine error={q.error} />}
      {q.data && open.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      {open.map((r) => <OpenRequest key={r.id} r={r} />)}
      {closed.length > 0 && <><h2>{ta("Closed")}</h2>
        <div className="table-scroll"><table className="admin-table"><tbody>{closed.map((r) => (
          <tr key={r.id}><td>{r.reference}<div className="small muted">{r.town}</div></td><td>{r.closed_on && day(r.closed_on)}</td>
            <td>{r.status === "refused" ? ta("Closed without deleting") : Object.keys(r.removed).length ? <Counts of={r.removed} /> : ta("Nothing was kept under this number")}</td></tr>))}</tbody></table></div></>}
    </div>
  );
}

function OpenRequest({ r }: { r: Req }) {
  const act = useAct([["admin-data-requests"], ["admin-data-request", String(r.id)], ["admin-today"]]);
  const [called, setCalled] = useState(false);
  const held = useQuery({ queryKey: ["admin-data-request", String(r.id)], queryFn: () => request<Held>(`/admin/data-requests/${r.id}`, auth), retry: false });
  const h = held.data;
  const some = !!h && Object.keys(h.found).length > 0;
  const post = (what: "erase" | "close", body: unknown) => act.mutate(() => request(`/admin/data-requests/${r.id}/${what}`, { ...auth, body }));
  return (
    <section className="panel" style={{ marginBottom: 16 }} data-testid="data-request">
      <h2 className="mt-0">{r.phone && <a href={`tel:+91${r.phone}`}>📞 {r.phone}</a>}</h2>
      <p className="small muted">{r.reference} · {r.town} · {day(r.created_at)}</p>
      {r.note && <p style={{ whiteSpace: "pre-wrap" }}>“{r.note}”</p>}
      {held.isError && <ErrorLine error={held.error} />}
      {h && <>
        {some ? <><h3>{ta("Will be deleted")}</h3><Counts of={h.found} /></> : <p>{ta("Nothing is left to delete under this number here.")}</p>}
        {h.by_hand.length > 0 && <><h3>{ta("Ask about these on the call, and change them yourself")}</h3>
          <ul className="mt-0">{h.by_hand.map((b, i) => <li key={i}>{ta(b.what)}: <strong>{b.name}</strong></li>)}</ul></>}
        {h.elsewhere && <p className="notice">{ta("There is more under this number in another town. An admin has to finish this request.")}</p>}
        {r.note && <p className="small">{ta("Read their note too: things without a phone number are not in this list.")}</p>}
        <label className="check" style={{ display: "flex", gap: 10 }}><input type="checkbox" checked={called} onChange={(e) => setCalled(e.target.checked)} style={{ width: 22, height: 22 }} />
          <span>{ta("I called this number. It is theirs and they want it deleted.")}</span></label>
        <ErrorLine error={act.error} />
        <div className="btn-row" style={{ marginTop: 12 }}>
          {some ? <button className="btn" disabled={!called || act.isPending} onClick={() => confirm(ta("Delete all of this for good? It can't be undone.")) && post("erase", { called })}>{ta("Delete everything listed")}</button>
            : !h.elsewhere && <button className="btn" disabled={!called || act.isPending} onClick={() => post("close", { done: true })}>{ta("Finish the request")}</button>}
          <button className="btn btn-quiet" disabled={act.isPending} onClick={() => confirm(ta("Close this request without deleting anything?")) && post("close", { done: false })}>{ta("Not theirs, or no answer")}</button>
        </div></>}
    </section>
  );
}
