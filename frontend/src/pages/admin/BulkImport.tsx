/* Bulk import (for starting a town): paste a spreadsheet saved as CSV, check it, then add the rows as
   drafts in the current town. Nothing is saved by "Check"; every problem is listed with its line number. */

import { useState } from "react";
import { request } from "../../api";
import { useOoru } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Result { dry_run: boolean; added: { line: number; name: string; slug?: string; number?: string }[]; problems: { line: number; name: string; problem: string }[] }

const SAMPLES = {
  places: "name_en,name_te,category,area,landmark,phone,whatsapp,opening_hours,latitude,longitude,source\n"
    + "Sri Lakshmi Medicals,శ్రీ లక్ష్మి మెడికల్స్,pharmacies,,Near bus stand,08512 250000,,Mon-Sat 09:00-21:00,,,Visited 3 Dec\n",
  numbers: "label_en,label_te,number,scope,is_emergency,note_en\nTown police station,పోలీస్ స్టేషన్,08512 250000,local,yes,Checked by phone 3 Dec\n",
};

export function BulkImport({ kind }: { kind: "places" | "numbers" }) {
  const { town } = useOoru();
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const act = useAct(kind === "places" ? [["admin-places"]] : [["admin-numbers"], ["numbers"]]);
  const run = (dry_run: boolean) => act.mutate(() => request<Result>(`/admin/import/${kind}`, { ...auth, body: { csv, dry_run } })
    .then((r) => { setResult(r); if (!dry_run) setCsv(""); }));
  const what = kind === "places" ? ta("shops and services") : ta("emergency and helpline numbers");
  return (
    <details className="panel" style={{ marginTop: 24 }}>
      <summary><strong>📥 {ta("Bulk import")}</strong>: {what} · {town.name_en}</summary>
      <p className="muted">{ta("Keep a sheet in Google Sheets or Excel, download it as CSV, and paste it here. The first line must be the column names. Rows are added as drafts in this town: check each one and publish it.")}</p>
      <p className="small">{ta("Columns")}: <code>{SAMPLES[kind].split("\n")[0]}</code>
        {kind === "places" && <> · {ta("category and area use their address (slug), e.g. pharmacies, whitefield")}</>}</p>
      <div className="field"><label htmlFor={`imp-${kind}`}>CSV</label>
        <textarea id={`imp-${kind}`} className="input" rows={8} value={csv} placeholder={SAMPLES[kind]} onChange={(e) => { setCsv(e.target.value); setResult(null); }}
          style={{ fontFamily: "monospace", fontSize: 13 }} /></div>
      <div className="btn-row">
        <input type="file" accept=".csv,text/csv" aria-label={ta("Choose a CSV file")} onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setResult(null); } }} />
        <button type="button" className="btn btn-quiet" disabled={!csv.trim() || act.isPending} onClick={() => run(true)}>{ta("Check")}</button>
        <button type="button" className="btn" disabled={!result?.dry_run || result.added.length === 0 || act.isPending} onClick={() => run(false)}>
          {ta("Add as drafts")}{result?.dry_run ? ` (${result.added.length})` : ""}</button>
      </div>
      <ErrorLine error={act.error} />
      {result && (
        <div style={{ marginTop: 12 }} role="status">
          <p className={result.dry_run ? "" : "success"}>{result.dry_run
            ? `${ta("Ready to add")}: ${result.added.length} · ${ta("Problems")}: ${result.problems.length}`
            : `${ta("Added as drafts")}: ${result.added.length}`}</p>
          {result.problems.length > 0 && (
            <ul className="small">{result.problems.map((p) => <li key={p.line}>{ta("Line")} {p.line}{p.name && ` (${p.name})`}: {p.problem}</li>)}</ul>)}
        </div>
      )}
    </details>
  );
}
