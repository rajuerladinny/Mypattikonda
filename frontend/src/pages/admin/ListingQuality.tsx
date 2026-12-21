import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { useOoru } from "../../ooru";

type Check = { field: string; state: string; version: string; value: string; note: string | null;
  source: string | null; date: string | null };
type Row = { slug: string; name: string; area: string | null; status: string; category: string;
  source: string | null; fields: Check[]; flags: string[]; claims: number; reports: number };
type Result = { rows: Row[]; age_days: number; closures: { ref_id: string; name: string;
  area: string; reports: number; gone_on: string | null }[] };
const labels: Record<string, string> = {
  claim: "Ownership claims", owner: "Owner edits", report: "Corrections", conflict: "Disputed or changed",
  hours: "Hours to check", contact: "Missing contact", pin: "Missing pin",
};
const names: Record<string, string> = { name: "Name", hours: "Hours", contact: "Contact", pin: "Map pin" };
const endpoint = "/admin/listing-quality";

function Review({ row, field }: { row: Row; field: Check }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [source, setSource] = useState("editor");
  const save = useMutation({
    mutationFn: (decision: string) => request(endpoint + "/" + encodeURIComponent(row.slug), {
      auth: true, method: "POST", body: { field: field.field, version: field.version, note, source, decision },
    }),
    onSuccess: async () => {
      await Promise.all(["listing-quality", "admin-places", "place", "places", "admin-activity"].map(key =>
        qc.invalidateQueries({ queryKey: [key] })));
    },
  });
  const blocked = note.trim().length < 3 || save.isPending;
  return <details className="border-b border-stone-200 py-3 has-[input:focus]:pb-20">
    <summary className="cursor-pointer"><strong>{names[field.field]}</strong> · {field.state}</summary>
    <p className="my-2 break-words">{field.value || "Add this information in Edit listing."}</p>
    {field.source && <p className="small muted">{[field.source, field.date, field.note].filter(Boolean).join(" · ")}</p>}
    {field.state !== "missing" && <div className="grid gap-2">
      <label>Evidence source<select className="input" value={source} onChange={e => setSource(e.target.value)}>
        <option value="editor">Editor check</option><option value="owner">Approved owner</option>
        <option value="resident">Resident information</option>
      </select></label>
      <label>Private review reason<input className="input" value={note} maxLength={180}
        placeholder="How did you check this value?" onChange={e => setNote(e.target.value)} /></label>
      <div className="btn-row">
        <button className="btn" disabled={blocked} onClick={() => save.mutate("confirm")}>Confirm field</button>
        <button className="btn btn-quiet" disabled={blocked} onClick={() => save.mutate("dispute")}>Flag dispute</button>
      </div>
      {save.error && <p role="alert">{save.error.message}</p>}
    </div>}
  </details>;
}

export function ListingQuality() {
  const { town } = useOoru();
  const [filter, setFilter] = useState("attention");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(10);
  const q = useQuery({ queryKey: ["listing-quality", town.slug],
    queryFn: () => request<Result>(endpoint, { auth: true }), gcTime: 0, retry: false });
  const d = q.data;
  if (!d) return q.isError ? <div role="alert">Could not load listing checks.
    <button className="btn" onClick={() => q.refetch()}>Retry</button></div> : <p role="status">Loading listings…</p>;
  const rows = d.rows.filter(r => !category || r.category === category);
  const pending = rows.filter(r => r.flags.length);
  const matches = rows.filter(r => (filter === "all" || (filter === "attention" ? r.flags.length : r.flags.includes(filter)))
    && [r.name, r.slug, r.area].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <section aria-labelledby="quality-title" className="mx-auto max-w-3xl pb-12" lang="en">
    <div className="rounded-2xl bg-emerald-950 p-5 text-white">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-widest">{town.name_en} · Editor</span>
        <button className="rounded-full border border-white/50 px-3 py-1 text-sm" onClick={() => q.refetch()}>Refresh</button>
      </div>
      <h2 id="quality-title" className="mt-3 text-2xl font-bold text-white">Listing quality</h2>
      <p className="mt-1 text-sm">{pending.length} of {rows.length} draft and published listings need review</p>
    </div>
    {q.isError && <p role="alert">Refresh failed. Showing the last available checks.</p>}
    <div className="my-4 grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">Category<select className="input" value={category}
        onChange={e => { setCategory(e.target.value); setLimit(10); }}>
        <option value="">All categories</option>
        {[...new Set(d.rows.map(r => r.category))].sort().map(c => <option key={c}>{c}</option>)}
      </select></label>
      <label className="text-sm font-semibold">Review queue<select className="input" value={filter}
        onChange={e => { setFilter(e.target.value); setLimit(10); }}>
        <option value="attention">Needs review ({pending.length})</option>
        {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label} ({rows.filter(r => r.flags.includes(id)).length})</option>)}
        <option value="all">All listings ({rows.length})</option>
      </select></label>
    </div>
    <input className="input" type="search" aria-label="Find a listing" placeholder="Find a listing or neighbourhood"
      value={search} onChange={e => setSearch(e.target.value)} />
    <p className="small muted my-3" role="status">{matches.length} matches · Recheck hours after {d.age_days} days</p>
    {matches.slice(0, limit).map(r => <article key={r.slug} className="mb-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-lg">{r.name}</strong><span className="tag">{r.status}</span>
      </div>
      <p className="small muted">{[r.category, r.area].filter(Boolean).join(" · ")}</p>
      <div className="my-3 flex flex-wrap gap-2">{r.flags.map(flag => <span key={flag}
        className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-950">{labels[flag]}</span>)}</div>
      <details><summary className="cursor-pointer font-semibold text-emerald-800">Review details</summary>
        <p className="small muted mt-2 break-words">Source · {r.source || "Not recorded"}</p>
        <div className="btn-row mt-3">
          <a className="btn btn-quiet" href={"?tab=Listings&listing=" + encodeURIComponent(r.slug)}>Edit listing</a>
          {(r.claims > 0 || r.flags.includes("owner")) && <a href="?tab=Shop+owners">Shop owners ({r.claims} {r.claims === 1 ? "claim" : "claims"})</a>}
          {r.reports > 0 && <a href="?tab=Inbox">Inbox ({r.reports} {r.reports === 1 ? "correction" : "corrections"})</a>}
        </div>
        {r.fields.map(field => <Review key={field.version + field.field} row={r} field={field} />)}
      </details>
    </article>)}
    {matches.length > limit && <button className="btn" onClick={() => setLimit(limit + 10)}>Show more</button>}
    <details className="panel my-4">
      <summary className="cursor-pointer font-semibold">Town-wide closure and move reports ({d.closures.length})</summary>
      {d.closures.map(c => <p key={c.area + c.ref_id}><strong>{c.name}</strong> · {c.area} · {c.reports} reports
        {c.gone_on ? " · Hidden " + c.gone_on : " · Pending review"}</p>)}
    </details>
  </section>;
}
