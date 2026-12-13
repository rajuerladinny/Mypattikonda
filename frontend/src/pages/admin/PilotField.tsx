/* Pilot fieldwork for editors: research leads from the review sheet (KRP-001…) and the street survey.
 * A map reference is a lead only. A reviewer visits, records the entrance pin, address and PIN, then the
 * lead can be added as a draft listing. Nothing here is public. */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { editorToken, request } from "../../api";
import { ooruSlug } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta, taPick } from "./adminLang";

interface Lead {
  id: number; ref: string; category_hint: string; category: string | null; name: string; area_hint: string | null;
  pin_lead: string | null; source_url: string | null; extra_source: string | null; status: string;
  latitude: number | null; longitude: number | null; address: string | null; pin: string | null;
  reviewer: string | null; checked_on: string | null; notes: string | null; distance_km: number | null; estimate_metres: number | null; zone: string;
  place: { slug: string; status: string } | null; possible_duplicates: { slug: string; name_en: string; status: string }[];
  missing: string[];
}
interface Leads { items: Lead[]; counts: Record<string, number> }
interface Street { id: number; name: string; zone: string; status: string; reviewer: string | null; categories: string | null; surveyed_on: string | null; notes: string | null }

const STATUS: [string, string][] = [["needs_review", "Needs review"], ["confirmed", "Confirmed"], ["rejected", "Rejected"], ["added", "Added"]];
const MISSING: Record<string, string> = { pin: "entrance pin", address: "address", pin_code: "PIN code", reviewer: "reviewer", checked_on: "check date", category: "category" };

function metres(l: Lead) {
  return l.distance_km == null ? l.estimate_metres : Math.round(l.distance_km * 1000);
}

const compact = (value: string) => value.toLowerCase().replace(/[\s.-]+/g, "");

export function FieldLeads() {
  const [filter, setFilter] = useState<string>("needs_review");
  const [open, setOpen] = useState<number | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-leads", filter], queryFn: () => request<Leads>("/admin/pilot/leads", { ...auth, params: { status: filter } }) });
  const act = useAct([["admin-leads"], ["admin-pilot"]]);
  const [preview, setPreview] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const leads = q.data?.items ?? [];
  const categoryKey = (lead: Lead) => lead.category ?? lead.category_hint;
  const categories = new Map(leads.map(l => [categoryKey(l), l.category_hint]));
  const [range, setRange] = useState("all");
  const term = compact(search);
  const candidates = leads.filter(l => (!category || categoryKey(l) === category) &&
    [l.ref, l.name, l.area_hint, l.reviewer].some(v => v && compact(v).includes(term)));
  const ranges: [string, string, (l: Lead) => boolean][] = [
    ["all", taPick("All", "అన్నీ", "ಎಲ್ಲಾ"), () => true],
    ["near", "≤ 1 km", l => (metres(l) ?? Infinity) <= 1000],
    ["core", "≤ 3 km", l => l.zone === "core" || (l.estimate_metres ?? Infinity) <= 3000],
    ["outer", "3–5 km", l => l.zone === "extended" || (l.estimate_metres ?? 0) > 3000 && (l.estimate_metres ?? Infinity) <= 5000],
    ["resident", taPick("Resident requests","నివాసుల అభ్యర్థనలు","ನಿವಾಸಿಗಳ ವಿನಂತಿಗಳು"), l => l.ref.startsWith("RES-")],
    ["unknown", taPick("Unknown", "తెలియదు", "ತಿಳಿದಿಲ್ಲ"), l => metres(l) == null],
  ];
  const matches = candidates.filter(ranges.find(([id]) => id === range)![2]);
  if (range !== "all") matches.sort((a,b) => (metres(a) ?? 0) - (metres(b) ?? 0));
  const size = 20;
  const last = Math.max(0, Math.ceil(matches.length / size) - 1);
  const start = Math.min(page,last) * size;
  const upload = (input: File | string) => act.mutate(async () => {
    const dry_run = typeof input !== "string";
    setPreview("");
    setResult(null);
    const csv = typeof input === "string" ? input : await input.text();
    const r = await request<{added:number; updated:number; unchanged:number; skipped:string[]; skipped_count:number}>(
      "/admin/pilot/leads/import", { ...auth, body: {csv,dry_run} });
    if (dry_run && r.added + r.updated > 0) setPreview(csv);
    setResult([
      dry_run ? taPick("Preview only", "ముందస్తు వీక్షణ", "ಮುನ್ನೋಟ ಮಾತ್ರ") : taPick("Saved", "సేవ్ అయింది", "ಉಳಿಸಲಾಗಿದೆ"),
      taPick("New", "కొత్తవి", "ಹೊಸದು") + " " + r.added,
      ta("updated") + " " + r.updated,
      taPick("Unchanged", "మారనివి", "ಬದಲಾವಣೆ ಇಲ್ಲ") + " " + r.unchanged,
      ta("skipped") + " " + r.skipped_count,
    ].join(" · ") + (r.skipped.length ? " — " + r.skipped.join(" ") : ""));
    if (!dry_run) { setFilter("needs_review"); setSearch(""); setCategory(""); setRange("all"); setPage(0); setOpen(null); }
  });
  const download = async (visit = false) => {
    const params = new URLSearchParams();
    if (visit) {
      if (!matches.length) return;
      matches.slice(start, start + size).forEach(l => params.append("ids", String(l.id)));
    }
    const res = await fetch("/api/admin/pilot/leads.csv" + (visit ? "?" + params : ""), { headers: { Authorization: `Bearer ${editorToken.get() ?? ""}`, "X-Location": ooruSlug() } });
    if (!res.ok) return alert(res.statusText);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await res.blob());
    a.download = visit ? "kodigehalli-visit.csv" : "kodigehalli-review.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return <section id="pilot-leads">
    <div className="pilot-intro">
      <div><h3>{taPick("Check a place", "ప్రదేశాన్ని పరిశీలించండి", "ಸ್ಥಳವನ್ನು ಪರಿಶೀಲಿಸಿ")}</h3>
        <p>{taPick("Visit the entrance, record the details, then confirm. Only an editor can publish a draft.",
          "ప్రవేశద్వారం వద్ద వివరాలు నమోదు చేసి నిర్ధారించండి. ఎడిటర్ మాత్రమే ప్రచురించగలరు.",
          "ಪ್ರವೇಶದ್ವಾರದಲ್ಲಿ ವಿವರ ದಾಖಲಿಸಿ ದೃಢೀಕರಿಸಿ. ಸಂಪಾದಕರು ಮಾತ್ರ ಪ್ರಕಟಿಸಬಹುದು.")}</p>
      </div>
    <div className="btn-row" style={{ marginBottom: 12 }}>
      <label className="btn btn-small">{ta("Upload sheet (CSV)")}<input type="file" accept=".csv,text/csv" disabled={act.isPending} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} /></label>
      <button type="button" className="btn btn-quiet btn-small" onClick={()=>download()}>{ta("Download sheet")}</button>
    </div>
    </div>
    {result && <div className="panel panel-mist mb-4">
      <p className="small" role="status">{result}</p>
      {preview && <div className="btn-row">
        <button type="button" className="btn btn-small" disabled={act.isPending} onClick={()=>upload(preview)}>
          {taPick("Import eligible leads", "అర్హమైనవి దిగుమతి చేయండి", "ಅರ್ಹ ದಾಖಲೆಗಳನ್ನು ಆಮದು ಮಾಡಿ")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={()=>{setPreview("");setResult(null);}}>{ta("Cancel")}</button>
      </div>}
    </div>}
    <ErrorLine error={act.error} />
    <div className="pilot-counts">
      {STATUS.map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => {setFilter(k); setPage(0); setCategory(""); setRange("all"); setOpen(null);}}><strong>{q.data?.counts[k] ?? "…"}</strong>{ta(l)}</button>)}
    </div>
    <div className="mb-3 grid gap-2 sm:grid-cols-2">
      <input className="input min-w-0" type="search" aria-label={ta("Lead")} value={search}
        placeholder={taPick("Name, area, reviewer or ID", "పేరు, ప్రాంతం, పరిశీలకుడు లేదా ఐడి", "ಹೆಸರು, ಪ್ರದೇಶ, ಪರಿಶೀಲಕರು ಅಥವಾ ಐಡಿ")}
        onChange={e=>{setSearch(e.target.value); setPage(0); setOpen(null);}} />
      <select aria-label={ta("Category")} value={category} onChange={e=>{setCategory(e.target.value);setPage(0); setOpen(null);}}>
        <option value="">{taPick("All categories", "అన్ని వర్గాలు", "ಎಲ್ಲಾ ವಿಭಾಗಗಳು")}</option>
        {[...categories].sort((a,b)=>a[1].localeCompare(b[1])).map(([key,label])=><option key={key} value={key}>{ta(label)}</option>)}
      </select>
    </div>
    <div className="visit-range">
      <strong>{taPick("From Sowmya Sankalp", "సౌమ్య సంకల్ప్ నుండి", "ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ")}</strong>
      <div className="flex flex-wrap gap-2 my-2">
        {ranges.map(([id,label,test]) => <button type="button" key={id} aria-pressed={range === id}
          onClick={() => {setRange(id); setPage(0); setOpen(null);}}>
          {label} · {candidates.filter(test).length}
        </button>)}
      </div>
      <small>{taPick("Choose a distance for nearest first. ~ means a map estimate.",
        "దగ్గర నుంచి చూడటానికి దూరం ఎంచుకోండి. ~ అంటే మ్యాప్ అంచనా.",
        "ಹತ್ತಿರದ ಸ್ಥಳಗಳನ್ನು ಮೊದಲು ನೋಡಲು ದೂರ ಆಯ್ಕೆಮಾಡಿ. ~ ನಕ್ಷೆಯ ಅಂದಾಜು.")}</small>
    </div>
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <span role="status">{matches.length ? start+1 : 0}–{Math.min(start+size,matches.length)} / {matches.length}</span>
      <button className="btn btn-quiet btn-small" disabled={!start} onClick={()=>setPage(start/size-1)}>← {taPick("Previous","మునుపటి","ಹಿಂದಿನ")}</button>
      <button className="btn btn-quiet btn-small" disabled={page>=last} onClick={()=>setPage(page+1)}>{taPick("Next","తదుపరి","ಮುಂದಿನ")} →</button>
      <button className="btn btn-small" disabled={!matches.length} onClick={()=>download(true)}>
        {taPick("Download this page", "ఈ పేజీ డౌన్‌లోడ్", "ಈ ಪುಟ ಡೌನ್‌ಲೋಡ್")} (CSV)
      </button>
    </div>
    {(search || category || range !== "all") && <button className="pilot-reset" onClick={()=>{setCategory(""); setRange("all");setSearch("");setPage(0);setOpen(null);}}>{taPick("Clear filters", "ఫిల్టర్లు తొలగించండి", "ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ")}</button>}
    {q.isLoading && <p role="status">{ta("Loading…")}</p>}
    <ErrorLine error={q.error} />
    {q.data && matches.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Lead")}</th><th>{ta("Where")}</th><th>{ta("Check")}</th><th /></tr></thead>
      <tbody>{matches.slice(start,start+size).map((l) => <LeadRow key={l.id} lead={l} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} act={act}
        onAdded={(slug) => setResult(`✓ ${l.ref} ${ta("added as a draft listing")}: ${slug}. ${ta("Check it and publish it in Listings.")}`)} />)}</tbody>
    </table></div>
    <a className="small" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors · ODbL ↗</a>
  </section>;
}

function LeadRow({ lead: l, open, onToggle, act, onAdded }: { lead: Lead; open: boolean; onToggle: () => void; act: ReturnType<typeof useAct>; onAdded: (slug: string) => void }) {
  const [f, setF] = useState({ latitude: l.latitude?.toString() ?? "", longitude: l.longitude?.toString() ?? "", address: l.address ?? "", pin: l.pin ?? "",
    reviewer: l.reviewer ?? "", checked_on: l.checked_on ?? "", notes: l.notes ?? "", category: l.category ?? "" });
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const locate = () => {
    const fail = () => {
      setLocating(false);
      setLocationNote(taPick("Location unavailable. Enter the coordinates manually.", "స్థానం అందుబాటులో లేదు. వివరాలు నమోదు చేయండి.", "ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ. ನಿರ್ದೇಶಾಂಕಗಳನ್ನು ನಮೂದಿಸಿ."));
    };
    if (!navigator.geolocation) return fail();
    setLocating(true);
    setLocationNote("");
    navigator.geolocation.getCurrentPosition(({coords}) => {
      setLocating(false);
      setLocationNote(taPick("Accuracy", "ఖచ్చితత్వం", "ನಿಖರತೆ") + " ±" + Math.ceil(coords.accuracy) + " m");
      setF(old => old.latitude || old.longitude ? old : {...old, latitude:coords.latitude.toFixed(6), longitude:coords.longitude.toFixed(6)});
    }, fail, { maximumAge:0, timeout:10000, enableHighAccuracy:true });
  };
  const cats = useQuery({ queryKey: ["admin-cats"], enabled: open, queryFn: () => request<{ slug: string; name_en: string }[]>("/admin/categories", auth) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    if (k === "latitude" || k === "longitude") setLocationNote("");
    setF({ ...f, [k]: e.target.value });
  };
  const patch = (body: Record<string, unknown>) => act.mutate(() => request(`/admin/pilot/leads/${l.id}`, { ...auth, method: "PATCH", body }));
  const save = (e: FormEvent, status?:string) => {
    e.preventDefault();
    patch({ status, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" ? null : v])),
      latitude: f.latitude ? Number(f.latitude) : null, longitude: f.longitude ? Number(f.longitude) : null });
  };
  const add = () => act.mutate(async () => {
    const r = await request<{ slug: string }>(`/admin/pilot/leads/${l.id}/add`, { ...auth, method: "POST" });
    onAdded(r.slug);
  });
  const locked = l.status === "added";
  const ready = l.status === "confirmed" && !l.missing.length && !l.possible_duplicates.length && l.zone !== "outside";
  return <>
    <tr>
      <td><strong className="pilot-name">{l.name}</strong> <span className="pilot-id">{l.ref}</span><div className="small muted">{ta(l.category_hint)}{!l.category && ` · ${ta("choose a category")}`}</div>
        {l.source_url && <a className="small" href={l.source_url} target="_blank" rel="noopener noreferrer">{ta("Lead link")}</a>}
        {l.extra_source && <> · <a className="small" href={l.extra_source} target="_blank" rel="noopener noreferrer">{ta("Other source")}</a></>}</td>
      <td className="small">{l.area_hint}
        {l.estimate_metres != null && !l.area_hint?.includes("~" + l.estimate_metres + " m") && <div>~{l.estimate_metres} m · Sowmya Sankalp</div>}
        {l.pin_lead && <div className="muted">{ta("PIN lead")}: {l.pin_lead}</div>}
        {l.distance_km != null && <div>{l.distance_km} km · {ta(l.zone)}</div>}</td>
      <td className="small">
        {l.place ? <span>{ta("Listing")}: {l.place.slug} ({ta(l.place.status)})</span>
          : l.missing.length ? <span className="muted">{ta("Still needed")}: {l.missing.map((m) => ta(MISSING[m] ?? m)).join(", ")}</span> : ready ? <span>✓ {ta("Ready")}</span> : <span>{ta(l.zone === "outside" ? "outside" : "Needs review")}</span>}
        {l.possible_duplicates.length > 0 && <div className="error-box" style={{ padding: "4px 8px", marginTop: 4 }}>{ta("Maybe already listed")}: {l.possible_duplicates.map((d) => d.name_en).join(", ")}</div>}
        {!open && l.notes && !l.notes.startsWith("© OpenStreetMap contributors") && <div className="muted" style={{ maxWidth: 320 }}>{l.notes}</div>}
      </td>
      <td><div className="btn-row">
        {!locked && <button className="btn btn-quiet btn-small" onClick={onToggle} aria-expanded={open}>{open ? ta("Close") : ta("Review")}</button>}
        {ready && <button disabled={act.isPending} className="btn btn-small" onClick={() => confirm(ta("Add as a draft listing?")) && add()}>{ta("Add as draft")}</button>}
      </div></td>
    </tr>
    {open && !locked && <tr><td colSpan={4}>
      <p className="small">{taPick("Use your own GPS reading at the entrance. Map distances are approximate.", "ప్రవేశద్వారం వద్ద మీ GPS వివరాలు వాడండి. మ్యాప్ దూరాలు అంచనాలు మాత్రమే.", "ಪ್ರವೇಶದ್ವಾರದಲ್ಲಿ ನಿಮ್ಮ GPS ಬಳಸಿ. ನಕ್ಷೆಯ ದೂರ ಅಂದಾಜು ಮಾತ್ರ.")}</p>
      <div className="btn-row mb-3">
        {!f.latitude && !f.longitude && <button type="button" className="btn btn-small btn-quiet" disabled={locating} onClick={locate}>
          {locating ? ta("Loading…") : taPick("Use my location for this entrance", "ఈ ప్రవేశానికి నా స్థానాన్ని వాడండి", "ಈ ಪ್ರವೇಶಕ್ಕೆ ನನ್ನ ಸ್ಥಳ ಬಳಸಿ")}
        </button>}
        <span role="status" className="small">{locationNote}</span>
      </div>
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
          {l.status !== "confirmed" && <button type="button" className="btn btn-quiet btn-small" onClick={e => save(e,"confirmed")}>{ta("Mark confirmed")}</button>}
          {l.status !== "rejected" && <button type="button" className="btn btn-quiet btn-small" onClick={e => save(e,"rejected")}>{ta("Reject (closed, duplicate, outside)")}</button>}
          {l.status !== "needs_review" && <button type="button" className="btn btn-quiet btn-small" onClick={e => save(e,"needs_review")}>{ta("Back to review")}</button>}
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
