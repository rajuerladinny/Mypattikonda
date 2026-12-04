/* Apartment and residents' associations (editors): call the contact, approve, and send the private link
   the site shows once. Suspending an association takes its live notices down too. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row {
  id: number; name: string; area: { slug: string; name_en: string } | null; address: string | null; homes: number | null;
  contact_name: string; phone: string; message: string | null; status: string; approved_at: string | null; has_link: boolean;
  editor_note: string | null; created_at: string; live_notices: number; notices: number;
}

export function SocietiesAdmin() {
  const q = useQuery({ queryKey: ["admin-societies"], queryFn: () => request<Row[]>("/admin/societies", auth) });
  const act = useAct([["admin-societies"], ["notices"]]);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const approve = (r: Row) => {
    if (r.has_link && !confirm(ta("Make a new link? The association's current link stops working."))) return;
    act.mutate(() => request<{ link: string }>(`/admin/societies/${r.id}/approve`, { ...auth, method: "POST" }).then((x) => setLink({ name: r.name, url: x.link })));
  };
  return (
    <>
      <p className="muted">{ta("Associations that ask to post notices for their building or area. Call the contact to check they really run it, then approve and send the link on WhatsApp. Their notices go live at once with the association's name; remove any that break the rules, or suspend the association.")}</p>
      {link && (
        <div className="panel" role="status" style={{ marginBottom: 16 }}>
          <strong>{ta("Link for")} {link.name}</strong>
          <p className="small muted">{ta("Send this to the association on WhatsApp. It is shown only once; an older link stops working.")}</p>
          <input className="input" readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label={ta("Link for")} />
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-small" onClick={() => navigator.clipboard?.writeText(link.url)}>{ta("Copy")}</button>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setLink(null)}>{ta("Close")}</button>
          </div>
        </div>
      )}
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="muted">{ta("No associations yet.")}</p>}
      <div className="table-scroll"><table className="admin-table">
        <thead><tr><th>{ta("Association")}</th><th>{ta("Contact")}</th><th>{ta("Notices")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((r) => (
          <tr key={r.id}>
            <td><strong>{r.name}</strong>
              <div className="small muted">{[r.area?.name_en, r.address, r.homes ? `${r.homes} ${ta("homes")}` : null].filter(Boolean).join(" · ")}</div>
              {r.message && <div className="small">{r.message}</div>}</td>
            <td>{r.contact_name}<div className="small"><a href={`tel:${r.phone.replace(/\s/g, "")}`}>{r.phone}</a></div></td>
            <td className="small">{r.live_notices} {ta("live")} / {r.notices}</td>
            <td>{ta(r.status)}</td>
            <td><div className="btn-row">
              <button className="btn btn-small" onClick={() => approve(r)}>{r.status === "approved" ? ta("New link") : ta("Approve")}</button>
              {r.status !== "suspended" && <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Suspend this association? Its live notices come down too.")) && act.mutate(() => request(`/admin/societies/${r.id}/suspend`, { ...auth, method: "POST" }))}>{ta("Suspend")}</button>}
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this association and every notice it posted?")) && act.mutate(() => request(`/admin/societies/${r.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody>
      </table></div>
    </>
  );
}
