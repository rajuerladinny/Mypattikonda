/* TTD fees (editors, inside the Tirumala tab). Each fee is read from an official TTD page and links to
   it. The site re-reads those pages daily and shows the rupee amounts it finds; a change flags the fee
   until an editor opens the page again and presses "Checked today". */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { formatDate, formatShow } from "../../util";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Page { amounts: number[]; read: boolean; checked_at: string | null; changed_at: string | null; error: string | null }
interface Fee {
  id: number; category: string; name_en: string; name_te: string | null; amount: number; unit_en: string | null; unit_te: string | null;
  note: string | null; source_url: string; verified_at: string | null; check: string | null; status: string; sort_order: number; page: Page | null;
}
const CATS: [string, string][] = [["darshan", "Darshan"], ["seva", "Sevas"], ["prasadam", "Prasadam"], ["donation", "Donation"], ["rooms", "Rooms"], ["other", "Other"]];
const blank = { category: "darshan", name_en: "", name_te: "", amount: "", unit_en: "per person", unit_te: "ఒక్కొక్కరికి", note: "", source_url: "", sort_order: "0" };
const CHECK: Record<string, string> = { page_changed: "TTD's page changed since it was checked", not_on_page: "This amount is not on the page", old: "Not checked for 4 months", never: "Not checked yet" };

export function TtdFeesAdmin() {
  const q = useQuery({ queryKey: ["admin-ttd-fees"], queryFn: () => request<Fee[]>("/admin/ttd-fees", auth) });
  const act = useAct([["admin-ttd-fees"], ["tirumala"]]);
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const [ran, setRan] = useState<{ pages: number; changed: number } | null>(null);
  const nul = (v: string) => (v.trim() === "" ? null : v.trim());
  const body = () => ({ ...f, amount: Number(f.amount), sort_order: Number(f.sort_order) || 0, name_te: nul(f.name_te), unit_en: nul(f.unit_en), unit_te: nul(f.unit_te), note: nul(f.note) });
  const field = (k: keyof typeof blank, label: string, extra: Record<string, unknown> = {}) => (
    <div className="field" style={{ flex: 1, minWidth: 140, margin: 0 }}><label htmlFor={`fee-${k}`}>{ta(label)}</label>
      <input id={`fee-${k}`} className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></div>);
  return (
    <section style={{ marginTop: 32 }}>
      <h2>💰 {ta("TTD fees")}</h2>
      <p className="muted">{ta("Read each fee on an official TTD page (ttdevasthanams.ap.gov.in or tirumala.org) and paste that page's address. The site re-reads those pages every day and lists the rupee amounts it finds; when they change, the fee is marked on the public page until you open the page again and press Checked today. If a page shows no amounts, the daily check cannot watch it: link a page that lists the fee in its text.")}</p>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); act.mutate(() => (editId === null ? request("/admin/ttd-fees", { ...auth, body: body() }) : request(`/admin/ttd-fees/${editId}`, { ...auth, method: "PUT", body: body() })), { onSuccess: () => { setF(blank); setEditId(null); } }); }}>
        <h3 style={{ marginTop: 0 }}>{editId === null ? ta("Add a fee") : ta("Edit")}</h3>
        <div className="btn-row">
          <div className="field" style={{ minWidth: 140, margin: 0 }}><label htmlFor="fee-cat">{ta("Kind")}</label>
            <select id="fee-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map(([k, l]) => <option key={k} value={k}>{ta(l)}</option>)}</select></div>
          {field("name_en", "Name in English", { required: true, minLength: 3 })}{field("name_te", "Name in Telugu")}
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          {field("amount", "Amount (₹)", { required: true, inputMode: "numeric", pattern: "[0-9]+" })}{field("unit_en", "Per (English)")}{field("unit_te", "Per (Telugu)")}{field("sort_order", "Order", { inputMode: "numeric" })}
        </div>
        <div className="field" style={{ marginTop: 8 }}><label htmlFor="fee-src">{ta("Official TTD page it was read from")}</label>
          <input id="fee-src" className="input" type="url" required value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} placeholder="https://tirumala.org/…" /></div>
        <div className="field"><label htmlFor="fee-note">{ta("Note (optional)")}</label>
          <input id="fee-note" className="input" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <div className="btn-row"><button className="btn btn-small" disabled={act.isPending}>{ta("Save")}</button>
          {editId !== null && <button type="button" className="btn btn-quiet btn-small" onClick={() => { setEditId(null); setF(blank); }}>{ta("Cancel")}</button>}</div>
      </form>
      <ErrorLine error={act.error} />
      <div className="btn-row" style={{ margin: "16px 0" }}>
        <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => act.mutate(() => request<{ pages: number; changed: number }>("/admin/ttd-pages/check", { ...auth, method: "POST" }).then(setRan))}>🔄 {ta("Read the TTD pages now")}</button>
        {ran && <span className="small" role="status">{ran.pages} {ta("pages read")}, {ran.changed} {ta("changed")}</span>}
      </div>
      <div className="table-scroll"><table className="admin-table">
        <thead><tr><th>{ta("Fee")}</th><th>₹</th><th>{ta("Checked")}</th><th>{ta("Official page")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((r) => (
          <tr key={r.id}>
            <td><strong>{r.name_en}</strong>{r.name_te && <div className="small">{r.name_te}</div>}{r.note && <div className="small muted">{r.note}</div>}</td>
            <td style={{ whiteSpace: "nowrap" }}><strong>{r.amount.toLocaleString("en-IN")}</strong><div className="small muted">{r.unit_en}</div></td>
            <td className="small">{r.verified_at ? formatDate(r.verified_at) : ta("never")}{r.check && <div style={{ color: "#9a3412" }}>⚠️ {ta(CHECK[r.check] ?? r.check)}</div>}</td>
            <td className="small" style={{ maxWidth: 280 }}>
              <a href={r.source_url} target="_blank" rel="noopener noreferrer" style={{ wordBreak: "break-all" }}>{r.source_url}</a>
              {r.page && <div className="muted">
                {r.page.checked_at && <>{ta("Read")} {formatShow(r.page.checked_at)}. </>}
                {r.page.read && (r.page.amounts.length ? <>{ta("Amounts on the page")}: ₹{r.page.amounts.join(", ₹")}</> : ta("No amounts found on this page"))}
                {r.page.error && <div style={{ color: "#9a3412" }}>{ta("Could not read it")}: {r.page.error}</div>}</div>}
            </td>
            <td>{ta(r.status)}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => { setEditId(r.id); setF({ category: r.category, name_en: r.name_en, name_te: r.name_te ?? "", amount: String(r.amount), unit_en: r.unit_en ?? "", unit_te: r.unit_te ?? "", note: r.note ?? "", source_url: r.source_url, sort_order: String(r.sort_order) }); }}>{ta("Edit")}</button>
              {r.status === "published" && <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Opened the official page today and the amount is right?")) && act.mutate(() => request(`/admin/ttd-fees/${r.id}/checked`, { ...auth, method: "POST" }))}>{ta("Checked today")}</button>}
              {r.status === "published"
                ? <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/ttd-fees/${r.id}/status/draft`, { ...auth, method: "POST" }))}>{ta("Unpublish")}</button>
                : <button className="btn btn-small" onClick={() => confirm(ta("Opened the official page today and the amount is right?")) && act.mutate(() => request(`/admin/ttd-fees/${r.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish")}</button>}
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this?")) && act.mutate(() => request(`/admin/ttd-fees/${r.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody>
      </table></div>
    </section>
  );
}
