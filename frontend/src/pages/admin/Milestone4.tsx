/* Editor tabs for Milestone 4: wedding enquiries, and the Farmer corner's MSP table and procurement dates. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

interface AdminEnquiry {
  id: number; name: string; phone: string; event_date: string | null; guests: number | null; message: string | null; status: string; created_at: string;
  place: { slug: string; name_en: string; has_owner_link: boolean; phone: string | null; whatsapp: string | null };
}

export function EnquiriesAdmin() {
  const [filter, setFilter] = useState("new");
  const q = useQuery({ queryKey: ["admin-enquiries", filter], queryFn: () => request<AdminEnquiry[]>("/admin/enquiries", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-enquiries"], ["admin-today"]]);
  const forward = (e: AdminEnquiry) => {
    const to = (e.place.whatsapp ?? e.place.phone ?? "").replace(/\D/g, "");
    const text = `New enquiry from the Pattikonda website\n${e.name}, ${e.phone}${e.event_date ? `\nDate: ${e.event_date}` : ""}${e.guests ? `\nGuests: ${e.guests}` : ""}${e.message ? `\n${e.message}` : ""}`;
    return `https://wa.me/${to.length === 10 ? "91" + to : to}?text=${encodeURIComponent(text)}`;
  };
  return (
    <>
      <p className="muted">{ta("Enquiries to halls and wedding services, and to shops whose owner takes them. Businesses with a private shop link see their enquiries themselves. For the others, send the enquiry on WhatsApp, then mark it Passed on.")}</p>
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["new", "New"], ["seen", "Seen by business"], ["forwarded", "Passed on"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      {!!q.data?.length && <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("For")}</th><th>{ta("From")}</th><th>{ta("Details")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((e) => (
          <tr key={e.id}>
            <td><strong>{e.place.name_en}</strong><div className="small muted">{e.place.has_owner_link ? ta("Has private link") : ta("No private link: pass it on")}</div></td>
            <td>{e.name}<div><a href={`tel:${e.phone}`}>{e.phone}</a></div><div className="small muted">{fmt(e.created_at)}</div></td>
            <td className="small">{e.event_date && <div>📅 {e.event_date}</div>}{e.guests && <div>👥 {e.guests}</div>}{e.message}</td>
            <td>{e.status}</td>
            <td><div className="btn-row">
              {(e.place.whatsapp || e.place.phone) && <a className="btn btn-whatsapp btn-small" href={forward(e)} target="_blank" rel="noopener noreferrer">{ta("Send on WhatsApp")}</a>}
              {e.status !== "forwarded" && <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/enquiries/${e.id}/status/forwarded`, { ...auth, method: "POST" }))}>{ta("Mark passed on")}</button>}
              {e.status !== "closed" && <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/enquiries/${e.id}/status/closed`, { ...auth, method: "POST" }))}>{ta("Close")}</button>}
            </div></td>
          </tr>))}</tbody></table></div>}
    </>
  );
}

interface FarmInfo {
  season: string; source_url: string | null;
  msp: { crop_en: string; crop_te: string | null; price: number }[];
  procurement: { title_en: string; title_te: string | null; place: string | null; starts_on: string | null; ends_on: string | null }[];
}

export function FarmersAdmin() {
  const q = useQuery({ queryKey: ["admin-farmers"], queryFn: () => request<FarmInfo>("/admin/farmers", auth) });
  const act = useAct([["admin-farmers"], ["farmers"]]);
  const [f, setF] = useState<FarmInfo | null>(null);
  const v = f ?? q.data;
  if (!v) return <div className="skeleton" style={{ height: 200 }} />;
  const setMsp = (i: number, k: keyof FarmInfo["msp"][number], val: string) =>
    setF({ ...v, msp: v.msp.map((m, j) => (j === i ? { ...m, [k]: k === "price" ? Number(val) || 0 : val } : m)) });
  const setProc = (i: number, k: keyof FarmInfo["procurement"][number], val: string) =>
    setF({ ...v, procurement: v.procurement.map((p, j) => (j === i ? { ...p, [k]: val || null } : p)) });
  const save = () => act.mutate(() => request("/admin/farmers", { ...auth, method: "PUT", body: {
    ...v, source_url: v.source_url || null, msp: v.msp.filter((m) => m.crop_en.trim() && m.price > 0).map((m) => ({ ...m, crop_te: m.crop_te || null })),
    procurement: v.procurement.filter((p) => p.title_en.trim()) } }));
  return (
    <div style={{ maxWidth: 860 }}>
      <p className="muted">{ta("The Farmer corner works out today's spray, sowing and heat advice from the weather forecast by itself. Here you keep the support prices (MSP) and procurement centre dates up to date. Copy the prices from the official announcement only.")}</p>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="fa-s">{ta("Season")}</label><input id="fa-s" className="input" value={v.season} onChange={(e) => setF({ ...v, season: e.target.value })} placeholder="Rabi 2026-27" /></div>
        <div className="field"><label htmlFor="fa-u">{ta("Official source (link)")}</label><input id="fa-u" className="input" value={v.source_url ?? ""} onChange={(e) => setF({ ...v, source_url: e.target.value })} placeholder="https://pib.gov.in/…" /></div>
      </div>
      <h2 style={{ marginTop: 24 }}>{ta("Support prices (₹ per quintal)")}</h2>
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Crop (English)")}</th><th>{ta("Crop (Telugu)")}</th><th>₹</th><th /></tr></thead>
        <tbody>{v.msp.map((m, i) => (
          <tr key={i}>
            <td><input className="input" value={m.crop_en} onChange={(e) => setMsp(i, "crop_en", e.target.value)} /></td>
            <td><input className="input" value={m.crop_te ?? ""} onChange={(e) => setMsp(i, "crop_te", e.target.value)} /></td>
            <td><input className="input" type="number" min={1} style={{ maxWidth: 120 }} value={m.price} onChange={(e) => setMsp(i, "price", e.target.value)} /></td>
            <td><button type="button" className="btn btn-quiet btn-small" aria-label={ta("Remove")} onClick={() => setF({ ...v, msp: v.msp.filter((_, j) => j !== i) })}>✕</button></td>
          </tr>))}</tbody></table></div>
      <button type="button" className="btn btn-quiet btn-small" style={{ marginTop: 8 }} onClick={() => setF({ ...v, msp: [...v.msp, { crop_en: "", crop_te: "", price: 0 }] })}>＋ {ta("Add crop")}</button>

      <h2 style={{ marginTop: 32 }}>{ta("Procurement centres")}</h2>
      {v.procurement.map((p, i) => (
        <div key={i} className="panel" style={{ marginBottom: 12 }}>
          <div className="cards-grid grid-2">
            <div className="field"><label htmlFor={`pc-t${i}`}>{ta("What (English)")}</label><input id={`pc-t${i}`} className="input" value={p.title_en} onChange={(e) => setProc(i, "title_en", e.target.value)} placeholder="Groundnut procurement centre open" /></div>
            <div className="field"><label htmlFor={`pc-te${i}`}>{ta("What (Telugu)")}</label><input id={`pc-te${i}`} className="input" value={p.title_te ?? ""} onChange={(e) => setProc(i, "title_te", e.target.value)} /></div>
            <div className="field"><label htmlFor={`pc-p${i}`}>{ta("Where")}</label><input id={`pc-p${i}`} className="input" value={p.place ?? ""} onChange={(e) => setProc(i, "place", e.target.value)} /></div>
            <div className="field"><label htmlFor={`pc-s${i}`}>{ta("Starts")}</label><input id={`pc-s${i}`} className="input" type="date" value={p.starts_on ?? ""} onChange={(e) => setProc(i, "starts_on", e.target.value)} /></div>
            <div className="field"><label htmlFor={`pc-e${i}`}>{ta("Ends")}</label><input id={`pc-e${i}`} className="input" type="date" value={p.ends_on ?? ""} onChange={(e) => setProc(i, "ends_on", e.target.value)} /></div>
          </div>
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setF({ ...v, procurement: v.procurement.filter((_, j) => j !== i) })}>{ta("Remove")}</button>
        </div>
      ))}
      <button type="button" className="btn btn-quiet btn-small" onClick={() => setF({ ...v, procurement: [...v.procurement, { title_en: "", title_te: null, place: null, starts_on: null, ends_on: null }] })}>＋ {ta("Add procurement centre")}</button>
      <ErrorLine error={act.error} />
      {act.isSuccess && <p className="success" style={{ marginTop: 12 }}>{ta("Saved.")}</p>}
      <div style={{ marginTop: 16 }}><button type="button" className="btn" onClick={save}>{ta("Save")}</button></div>
    </div>
  );
}
