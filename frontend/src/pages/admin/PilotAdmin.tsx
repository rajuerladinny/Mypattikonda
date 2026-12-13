/* Neighbourhood pilot (Kodigehalli): real progress against the milestones, gaps by directory group, and
 * owners asking to manage their listing. Counts include only published, checked, non-fictional records. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { siteUrl } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { OsmStarter } from "./BulkImport";
import { ooruSlug } from "../../ooru";
import { FieldLeads, SurveyStreets } from "./PilotField";
import { ta, taPick } from "./adminLang";

interface Group { key: string; en: string; kn: string; te: string; core: number; extended: number }
interface Milestone { key: string; en: string; target: number; have: number; done: boolean }
interface Coverage {
  pilot: { core_km: number; max_km: number; area: string };
  area_found: boolean; groups: Group[]; missing: string[]; milestones: Milestone[];
  unpinned: number; stale: number; stale_days: number; checked_on: string;
  streets?: { total: number; done: number; in_progress: number };
}
interface Claim {
  id: number; place: { slug: string; name_en: string; has_owner_link: boolean };
  name: string; role: string; phone: string; note: string | null; status: string; editor_note: string | null; created_at: string;
}

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export function PilotAdmin() {
  if (ooruSlug() !== "bengaluru") return <><h2>{ta("Owners claiming a listing")}</h2><Claims /></>;
  return <>
    <PilotCoverage />
    <OsmStarter pilot />
    <p className="small muted">{ta("Imported places start as drafts and don't count above until someone checks them: residents answer \"Is it there?\" on the Help check page, or an editor checks and publishes them in Listings.")}</p>
    <h2 style={{ marginTop: 28 }}>{ta("Research leads")}</h2>
    <FieldLeads />
    <h2 style={{ marginTop: 28 }}>{ta("Street survey")}</h2>
    <SurveyStreets />
    <h2 style={{ marginTop: 28 }}>{ta("Owners claiming a listing")}</h2>
    <Claims />
  </>;
}

function PilotCoverage() {
  const q = useQuery({ queryKey: ["admin-pilot"], queryFn: () => request<Coverage>("/admin/pilot/coverage", auth) });
  const d = q.data;
  if (q.isError) return <p className="error-box">{q.error.message}</p>;
  if (!d) return <p className="muted">{ta("Loading…")}</p>;
  return <>
    <p className="muted">{ta("Kodigehalli pilot. Only published, checked places count. Core is up to 3 km and extended up to 5 km from Sadaramangala Lake (straight-line distance).")}</p>
    {!d.area_found && <p className="error-box">{ta("The Kodigehalli area is missing in this town. Open this tab in Bengaluru.")}</p>}
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Milestone")}</th><th>{ta("Now")}</th><th>{ta("Target")}</th><th /></tr></thead>
      <tbody>{d.milestones.map(m => <tr key={m.key}>
        <td><strong>{m.key}</strong> {ta(m.en)}</td><td>{m.have}</td><td>{m.target}</td>
        <td>{m.done ? "✓" : <progress max={m.target} value={m.have} aria-label={m.key} />}</td></tr>)}</tbody>
    </table></div>
    <p className="small">{ta("Places with no map pin")}: {d.unpinned} · {ta("Not checked for 180 days")}: {d.stale}
      {d.streets && <> · {ta("Streets surveyed")}: {d.streets.done} / {d.streets.total}{d.streets.in_progress > 0 && <> ({d.streets.in_progress} {ta("in progress")})</>}</>}</p>
    <h3>{ta("Directory groups")}</h3>
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Group")}</th><th>{ta("Core")}</th><th>{ta("Extended")}</th></tr></thead>
      <tbody>{d.groups.map(g => <tr key={g.key} style={g.core + g.extended === 0 ? { background: "var(--mist, #f1f5f0)" } : undefined}>
        <td>{taPick(g.en, g.te, g.kn)}{g.core + g.extended === 0 && <span className="small muted"> · {ta("missing")}</span>}</td>
        <td>{g.core}</td><td>{g.key === "home-services" ? "—" : g.extended}</td></tr>)}</tbody>
    </table></div>
    <p className="small muted">{ta("Home services counts published workers whose area matches Kodigehalli.")} {ta("Checked on")} {d.checked_on}.</p>
  </>;
}

function Claims() {
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected">("pending");
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const q = useQuery({ queryKey: ["admin-claims", filter], queryFn: () => request<Claim[]>("/admin/claims", { ...auth, params: { status: filter } }) });
  const act = useAct([["admin-claims"], ["admin-pilot"]]);
  const decide = (c: Claim, approve: boolean) => act.mutate(async () => {
    const note = approve ? undefined : prompt(ta("Why? (only editors see this)")) ?? undefined;
    const r = await request<{ owner_url?: string }>(`/admin/claims/${c.id}`, { ...auth, method: "POST", body: { approve, note } });
    if (r.owner_url) setLink({ name: c.place.name_en, url: r.owner_url });
  });
  return <>
    <p className="muted">{ta("Call the person first. Check they really run the business (visit, shop board, or a bill in the business name). Approving makes a private owner link, shown once. Any older owner link stops working.")}</p>
    <div className="seg" style={{ marginBottom: 12 }}>
      {([["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"]] as const).map(([k, l]) =>
        <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>)}
    </div>
    <ErrorLine error={act.error} />
    {link && <div className="panel panel-mist" style={{ marginBottom: 12 }}>
      <p className="small" style={{ marginTop: 0 }}>{ta("Owner link for")} {link.name}. {ta("Send it only to the owner. It is shown once.")}</p>
      <input className="input" readOnly value={link.url} onFocus={e => e.target.select()} />
    </div>}
    {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
    <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Listing")}</th><th>{ta("Person")}</th><th>{ta("Contact")}</th><th /></tr></thead>
      <tbody>{q.data?.map(c => <tr key={c.id}>
        <td><a href={siteUrl(`/places/${c.place.slug}`)} target="_blank" rel="noreferrer">{c.place.name_en}</a>
          {c.place.has_owner_link && <div className="small muted">{ta("Already has an owner link")}</div>}</td>
        <td><strong>{c.name}</strong> · {ta(c.role)}<div className="small muted">{fmt(c.created_at)}</div>
          {c.note && <div className="small" style={{ maxWidth: 380, whiteSpace: "pre-wrap" }}>{c.note}</div>}
          {c.editor_note && <div className="small muted">{c.editor_note}</div>}</td>
        <td><a href={`tel:${c.phone}`}>{c.phone}</a></td>
        <td>{c.status === "pending" && <div className="btn-row">
          <button className="btn btn-small" onClick={() => confirm(ta("Approve and make the owner link?")) && decide(c, true)}>{ta("Approve")}</button>
          <button className="btn btn-quiet btn-small" onClick={() => decide(c, false)}>{ta("Reject")}</button>
        </div>}</td>
      </tr>)}</tbody>
    </table></div>
  </>;
}
