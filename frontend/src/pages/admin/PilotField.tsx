/* Pilot fieldwork for editors: research leads from the review sheet (KRP-001…) and the street survey.
 * A map reference is a lead only. A reviewer visits, records the entrance pin, address and PIN, then the
 * lead can be added as a draft listing. Nothing here is public. */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { editorToken, request } from "../../api";
import { ooruSlug } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Lead {
  id: number; ref: string; category_hint: string; category: string | null; name: string; area_hint: string | null;
  pin_lead: string | null; source_url: string | null; extra_source: string | null; status: string;
  latitude: number | null; longitude: number | null; address: string | null; pin: string | null;
  reviewer: string | null; checked_on: string | null; notes: string | null; distance_km: number | null; zone: string;
  place: { slug: string; status: string } | null; possible_duplicates: { slug: string; name_en: string; status: string }[];
  missing: string[];
}
interface Leads { items: Lead[]; counts: Record<string, number> }
interface Street { id: number; name: string; zone: string; status: string; reviewer: string | null; categories: string | null; surveyed_on: string | null; notes: string | null }

const STATUS: [string, string][] = [["needs_review", "Needs review"], ["confirmed", "Confirmed"], ["rejected", "Rejected"], ["added", "Added"]];
const MISSING: Record<string, string> = { pin: "entrance pin", address: "address", pin_code: "PIN code", reviewer: "reviewer", checked_on: "check date", category: "category" };

export function FieldLeads() {
  const [filter, setFilter] = useState<string>("needs_review");
  const [open, setOpen] = useState<number | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-leads", filter], queryFn: () => request<Leads>("/admin/pilot/leads", { ...auth, params: { status: filter } }) });
  const act = useAct([["admin-leads"], ["admin-pilot"]]);
  const upload = (file: File) => act.mutate(async () => {
    const r = await request<{ added: number; updated: number; skipped: string[] }>("/admin/pilot/leads/import", { ...auth, body: { csv: await file.text() } });
    setResult(`${ta("Added")} ${r.added} · ${ta("updated")} ${r.updated}${r.skipped.length ? ` · ${ta("skipped")}: ${r.skipped.join(" ")}` : ""}`);
  });
  const download = async () => {
    const res = await fetch("/api/admin/pilot/leads.csv", { headers: { Authorization: `Bearer ${editorToken.get() ?? ""}`, "X-Location": ooruSlug() } });
    if (!res.ok) return alert(res.statusText);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await res.blob());
    a.download = "kodigehalli-review.csv";
    a.click();
  };
  return <>
    <p className="muted">{ta("Upload the review sheet (CSV with the columns ID, Category, Candidate…). A map link is a lead only: visit, record the entrance pin from your own phone (not copied from Google Maps), the address and PIN, then add it. It starts as a draft. Re-upload a filled sheet any time: new details are taken, added leads are kept.")}</p>
    <div className="btn-row" style={{ marginBottom: 12 }}>
      <label className="btn btn-small">{ta("Upload sheet (CSV)")}<input type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} /></label>
      <button type="button" className="btn btn-quiet btn-small" onClick={download}>{ta("Download sheet")}</button>
    </div>
    {result && <p className="small" role="status">{result}</p>}
    <ErrorLine error={act.error} />
    <div className="seg" style={{ marginBottom: 12 }}>
      {STATUS.map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)} ({q.data?.counts[k] ?? 0})</button>)}
    </div>
    {q.data?.items.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Lead")}</th><th>{ta("Where")}</th><th>{ta("Check")}</th><th /></tr></thead>
      <tbody>{q.data?.items.map((l) => <LeadRow key={l.id} lead={l} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} act={act}
        onAdded={(slug) => setResult(`✓ ${l.ref} ${ta("added as a draft listing")}: ${slug}. ${ta("Check it and publish it in Listings.")}`)} />)}</tbody>
    </table></div>
  </>;
}

function LeadRow({ lead: l, open, onToggle, act, onAdded }: { lead: Lead; open: boolean; onToggle: () => void; act: ReturnType<typeof useAct>; onAdded: (slug: string) => void }) {
  const [f, setF] = useState({ latitude: l.latitude?.toString() ?? "", longitude: l.longitude?.toString() ?? "", address: l.address ?? "", pin: l.pin ?? "",
    reviewer: l.reviewer ?? "", checked_on: l.checked_on ?? "", notes: l.notes ?? "", category: l.category ?? "" });
  const cats = useQuery({ queryKey: ["admin-cats"], enabled: open, queryFn: () => request<{ slug: string; name_en: string }[]>("/admin/categories", auth) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const patch = (body: Record<string, unknown>) => act.mutate(() => request(`/admin/pilot/leads/${l.id}`, { ...auth, method: "PATCH", body }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    patch({ ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" ? null : v])),
      latitude: f.latitude ? Number(f.latitude) : null, longitude: f.longitude ? Number(f.longitude) : null });
  };
  const add = () => act.mutate(async () => {
    const r = await request<{ slug: string }>(`/admin/pilot/leads/${l.id}/add`, { ...auth, method: "POST" });
    onAdded(r.slug);
  });
  const locked = l.status === "added";
  return <>
    <tr>
      <td><strong>{l.ref}</strong> {l.name}<div className="small muted">{l.category_hint}{l.category ? ` → ${l.category}` : ` · ${ta("choose a category")}`}</div>
        {l.source_url && <a className="small" href={l.source_url} target="_blank" rel="noopener noreferrer">{ta("Lead link")}</a>}
        {l.extra_source && <> · <a className="small" href={l.extra_source} target="_blank" rel="noopener noreferrer">{ta("Other source")}</a></>}</td>
      <td className="small">{l.area_hint}{l.pin_lead && <div className="muted">{ta("PIN lead")}: {l.pin_lead}</div>}
        {l.distance_km != null && <div>{l.distance_km} km · {ta(l.zone)}</div>}</td>
      <td className="small">
        {l.place ? <span>{ta("Listing")}: {l.place.slug} ({ta(l.place.status)})</span>
          : l.missing.length ? <span className="muted">{ta("Still needed")}: {l.missing.map((m) => ta(MISSING[m] ?? m)).join(", ")}</span> : <span>✓ {ta("Ready")}</span>}
        {l.possible_duplicates.length > 0 && <div className="error-box" style={{ padding: "4px 8px", marginTop: 4 }}>{ta("Maybe already listed")}: {l.possible_duplicates.map((d) => d.name_en).join(", ")}</div>}
        {l.notes && <div className="muted" style={{ maxWidth: 320 }}>{l.notes}</div>}
      </td>
      <td><div className="btn-row">
        {!locked && <button className="btn btn-quiet btn-small" onClick={onToggle} aria-expanded={open}>{open ? ta("Close") : ta("Review")}</button>}
        {l.status === "confirmed" && !l.missing.length && <button className="btn btn-small" onClick={() => confirm(ta("Add as a draft listing?")) && add()}>{ta("Add as draft")}</button>}
      </div></td>
    </tr>
    {open && !locked && <tr><td colSpan={4}>
      <form className="lead-form" onSubmit={save}>
        <div className="field"><label htmlFor={`ld-cat-${l.id}`}>{ta("Category")}</label>
          <select id={`ld-cat-${l.id}`} value={f.category} onChange={set("category")}><option value="">{ta("Choose…")}</option>
            {cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name_en}</option>)}</select></div>
        {([["latitude", "Entrance latitude"], ["longitude", "Entrance longitude"], ["address", "Confirmed address"], ["pin", "Confirmed PIN"],
          ["reviewer", "Reviewer"], ["checked_on", "Checked on"], ["notes", "Review notes"]] as [keyof typeof f, string][]).map(([k, label]) => (
          <div className="field" key={k}><label htmlFor={`ld-${k}-${l.id}`}>{ta(label)}</label>
            <input id={`ld-${k}-${l.id}`} className="input" value={f[k]} onChange={set(k)} type={k === "checked_on" ? "date" : "text"}
              inputMode={k === "latitude" || k === "longitude" || k === "pin" ? "decimal" : undefined} /></div>))}
        <div className="btn-row" style={{ gridColumn: "1 / -1" }}>
          <button className="btn btn-small">{ta("Save")}</button>
          {l.status !== "confirmed" && <button type="button" className="btn btn-quiet btn-small" onClick={() => patch({ status: "confirmed" })}>{ta("Mark confirmed")}</button>}
          {l.status !== "rejected" && <button type="button" className="btn btn-quiet btn-small" onClick={() => patch({ status: "rejected" })}>{ta("Reject (closed, duplicate, outside)")}</button>}
          {l.status !== "needs_review" && <button type="button" className="btn btn-quiet btn-small" onClick={() => patch({ status: "needs_review" })}>{ta("Back to review")}</button>}
        </div>
      </form>
    </td></tr>}
  </>;
}

const STREET_STATUS: [string, string][] = [["todo", "To do"], ["in_progress", "In progress"], ["done", "Done"]];
const ZONES: [string, string][] = [["unknown", "Not measured"], ["core", "Core (≤3 km)"], ["extended", "Extended (3–5 km)"], ["outside", "Outside"]];

export function SurveyStreets() {
  const q = useQuery({ queryKey: ["admin-streets"], queryFn: () => request<Street[]>("/admin/pilot/streets", auth) });
  const act = useAct([["admin-streets"], ["admin-pilot"]]);
  const [name, setName] = useState("");
  const patch = (s: Street, body: Partial<Street>) => act.mutate(() => request(`/admin/pilot/streets/${s.id}`, { ...auth, method: "PATCH", body }));
  return <>
    <p className="muted">{ta("Which streets have been walked, by whom, and what is left. Mark a street done only after every shop and apartment on it has a lead.")}</p>
    <form className="btn-row" style={{ marginBottom: 12, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/pilot/streets", { ...auth, body: { name } }), { onSuccess: () => setName("") }); }}>
      <div className="field"><label htmlFor="st-new">{ta("Street or block")}</label><input id="st-new" className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} /></div>
      <button className="btn btn-small">{ta("Add street")}</button>
      {q.data?.length === 0 && <button type="button" className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request("/admin/pilot/streets/plan", { ...auth, method: "POST" }))}>{ta("Add the 5 streets from the plan")}</button>}
    </form>
    <ErrorLine error={act.error} />
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Street")}</th><th>{ta("Zone")}</th><th>{ta("Status")}</th><th>{ta("Reviewer")}</th><th /></tr></thead>
      <tbody>{q.data?.map((s) => <tr key={s.id}>
        <td>{s.name}{s.surveyed_on && <div className="small muted">{ta("Surveyed")} {s.surveyed_on}</div>}</td>
        <td><select aria-label={ta("Zone")} value={s.zone} onChange={(e) => patch(s, { zone: e.target.value })}>{ZONES.map(([k, l]) => <option key={k} value={k}>{ta(l)}</option>)}</select></td>
        <td><select aria-label={ta("Status")} value={s.status} onChange={(e) => patch(s, { status: e.target.value })}>{STREET_STATUS.map(([k, l]) => <option key={k} value={k}>{ta(l)}</option>)}</select></td>
        <td><input className="input" aria-label={ta("Reviewer")} defaultValue={s.reviewer ?? ""} maxLength={80} onBlur={(e) => e.target.value !== (s.reviewer ?? "") && patch(s, { reviewer: e.target.value })} /></td>
        <td><button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Remove this street?")) && act.mutate(() => request(`/admin/pilot/streets/${s.id}`, { ...auth, method: "DELETE" }))}>{ta("Remove")}</button></td>
      </tr>)}</tbody>
    </table></div>
  </>;
}
