/* Holidays and festivals (editors). Paste the year's list from the state government order or RBI's bank
   holiday list, name the source, check the drafts against it, then publish. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row { id: number; day: string; name_en: string; name_te: string | null; kind: string; source: string; status: string }
interface ImportResult { added: number; problems: { line: number; text: string; problem: string }[] }

export function HolidaysAdmin() {
  const [year, setYear] = useState(new Date().getFullYear());
  const q = useQuery({ queryKey: ["admin-holidays", year], queryFn: () => request<Row[]>("/admin/holidays", { ...auth, params: { year } }) });
  const act = useAct([["admin-holidays"], ["holidays"]]);
  const [lines, setLines] = useState("");
  const [source, setSource] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const drafts = q.data?.filter((h) => h.status === "draft").length ?? 0;
  return (
    <>
      <p className="muted">{ta("Copy the year's list from the government holiday order (or RBI's bank holiday list for your state). One line per day: date | English name | local name | kind. Kind is public, optional, bank or festival. Everything is added as a draft: check it against the order, then publish.")}</p>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request<ImportResult>("/admin/holidays/import", { ...auth, body: { lines, source } }).then((r) => { setResult(r); if (!r.problems.length) setLines(""); })); }}>
        <div className="field"><label htmlFor="hol-lines">{ta("Holidays, one per line")}</label>
          <textarea id="hol-lines" className="input" rows={8} required value={lines} onChange={(e) => setLines(e.target.value)}
            placeholder={"2027-01-14 | Sankranti | సంక్రాంతి | public\n2027-01-26 | Republic Day | గణతంత్ర దినోత్సవం | public\n2027-03-06 | Maha Shivaratri | మహాశివరాత్రి | optional"} /></div>
        <div className="field"><label htmlFor="hol-src">{ta("Source (order number or web page)")}</label>
          <input id="hol-src" className="input" required minLength={5} maxLength={300} value={source} onChange={(e) => setSource(e.target.value)} placeholder="G.O.Rt.No. …, General Administration Department" /></div>
        <button className="btn" disabled={act.isPending}>{ta("Add as drafts")}</button>
        <ErrorLine error={act.error} />
        {result && <div role="status" className="small" style={{ marginTop: 8 }}>✅ {result.added} {ta("added")}
          {result.problems.length > 0 && <ul>{result.problems.map((p) => <li key={p.line}>⚠️ {ta("Line")} {p.line}: {p.problem} <span className="muted">({p.text})</span></li>)}</ul>}</div>}
      </form>
      <div className="btn-row" style={{ margin: "16px 0" }}>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setYear(year - 1)}>← {year - 1}</button>
        <strong>{year}</strong>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setYear(year + 1)}>{year + 1} →</button>
        {drafts > 0 && <button type="button" className="btn btn-small" onClick={() => confirm(ta("Checked every draft against the order? Publish them all?")) && act.mutate(() => request(`/admin/holidays/publish-year/${year}`, { ...auth, method: "POST" }))}>
          {ta("Publish all drafts")} ({drafts})</button>}
      </div>
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Date")}</th><th>{ta("Name")}</th><th>{ta("Kind")}</th><th>{ta("Source")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((h) => (
          <tr key={h.id}><td>{h.day}</td><td><strong>{h.name_en}</strong>{h.name_te && <div className="small">{h.name_te}</div>}</td>
            <td>{h.kind}</td><td className="small muted">{h.source}</td><td>{h.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/holidays/${h.id}/status/${h.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>
                {h.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this day?")) && act.mutate(() => request(`/admin/holidays/${h.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td></tr>))}</tbody></table></div>
    </>
  );
}
