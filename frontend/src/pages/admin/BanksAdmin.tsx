/* Editor tab: bank branches with IFSC and MICR codes. Check codes against the branch's passbook or the
   bank's website before publishing: a wrong IFSC can send someone's money to the wrong branch. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import type { Branch } from "../Banks";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface AdminBranch extends Branch { id: number; status: string }
const BLANK = { ifsc: "", bank: "", bank_te: "", branch: "", area: "Pattikonda", address: "", phone: "", micr: "", swift: "", has_atm: "", note: "", source: "" };
type Form = typeof BLANK;

export function BanksAdmin() {
  const q = useQuery({ queryKey: ["admin-banks"], queryFn: () => request<AdminBranch[]>("/admin/banks", auth) });
  const act = useAct([["admin-banks"], ["banks"], ["sections"]]);
  const [edit, setEdit] = useState<{ id: number | null; f: Form } | null>(null);
  const save = () => edit && act.mutate(async () => {
    const f = edit.f;
    const body = { ...f, has_atm: f.has_atm === "" ? null : f.has_atm === "yes", micr: f.micr || null };
    await request(edit.id ? `/admin/banks/${edit.id}` : "/admin/banks", { ...auth, method: edit.id ? "PUT" : "POST", body });
    setEdit(null);
  });
  const set = (k: keyof Form) => (e: { target: { value: string } }) => edit && setEdit({ ...edit, f: { ...edit.f, [k]: e.target.value } });
  const inp = (k: keyof Form, label: string, ph = "") => (
    <div className="field"><label htmlFor={`bk-${k}`}>{ta(label)}</label><input id={`bk-${k}`} className="input" value={edit!.f[k]} onChange={set(k)} placeholder={ph} /></div>);
  return (
    <>
      <p className="muted">{ta("Bank branches and their IFSC codes, from RBI's list. Before publishing a new or changed code, check it in the branch's passbook or on the bank's website: a wrong IFSC can send money to the wrong branch. Hidden (draft) codes need checking at the branch.")}</p>
      {!edit && <button type="button" className="btn" onClick={() => setEdit({ id: null, f: BLANK })}>＋ {ta("Add branch")}</button>}
      {edit && (
        <form className="form panel" style={{ maxWidth: 760 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="cards-grid grid-2">
            {inp("ifsc", "IFSC", "SBIN0000981")}{inp("micr", "MICR (9 digits)")}
            {inp("bank", "Bank (English)", "State Bank of India")}{inp("bank_te", "Bank (Telugu)")}
            {inp("branch", "Branch", "Pattikonda")}{inp("area", "Town", "Pattikonda")}
            {inp("phone", "Phone")}{inp("swift", "SWIFT (optional)")}
            <div className="field"><label htmlFor="bk-atm">{ta("ATM at the branch?")}</label>
              <select id="bk-atm" value={edit.f.has_atm} onChange={set("has_atm")}><option value="">{ta("Not checked")}</option><option value="yes">{ta("Yes")}</option><option value="no">{ta("No")}</option></select></div>
          </div>
          {inp("address", "Address")}{inp("note", "Note (optional)")}{inp("source", "Where the code was checked", "Passbook / bank website")}
          <ErrorLine error={act.error} />
          <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={() => setEdit(null)}>{ta("Cancel")}</button></div>
        </form>
      )}
      <ErrorLine error={edit ? null : act.error} />
      <div className="table-scroll" style={{ marginTop: 16 }}><table className="admin-table"><thead><tr><th>{ta("Bank")}</th><th>IFSC / MICR</th><th>{ta("Town")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((b) => (
          <tr key={b.id}>
            <td><strong>{b.bank}</strong><div className="small muted">{b.branch}{b.phone && ` · ${b.phone}`}</div>{b.note && <div className="small">{b.note}</div>}</td>
            <td className="whitespace-nowrap"><code>{b.ifsc}</code>{b.micr && <div className="small"><code>{b.micr}</code></div>}</td>
            <td>{b.area}</td>
            <td>{b.status}{b.checked_on && <div className="small muted">{b.checked_on}</div>}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => setEdit({ id: b.id, f: { ifsc: b.ifsc, bank: b.bank, bank_te: b.bank_te ?? "", branch: b.branch, area: b.area,
                address: b.address ?? "", phone: b.phone ?? "", micr: b.micr ?? "", swift: b.swift ?? "", has_atm: b.has_atm == null ? "" : b.has_atm ? "yes" : "no",
                note: b.note ?? "", source: b.source ?? "" } })}>{ta("Edit")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/banks/${b.id}/status/${b.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>
                {b.status === "published" ? ta("Hide") : ta("Checked: publish")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}
