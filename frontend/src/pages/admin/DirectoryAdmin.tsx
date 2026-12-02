/* Editor tabs: town facts (each with a source), and how-to guides. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Fact { key: string; label_en: string; label_te: string | null; value: string; value_te?: string | null; source: string }

export function DirectoryAdmin() {
  const q = useQuery({ queryKey: ["admin-facts"], queryFn: () => request<{ facts: Fact[] }>("/admin/directory/facts", auth) });
  const act = useAct([["admin-facts"], ["directory"]]);
  const [f, setF] = useState<Fact[] | null>(null);
  const v = f ?? q.data?.facts;
  if (!v) return <div className="skeleton" style={{ height: 200 }} />;
  const set = (i: number, k: keyof Fact, val: string) => setF(v.map((x, j) => (j === i ? { ...x, [k]: val } : x)));
  return (
    <div style={{ maxWidth: 900 }}>
      <p className="muted">{ta("Key facts shown at the top of the Directory page. Every fact needs a source: where you checked it (an office board, a government website, a letter). Add a fact only once you have checked it. Shops and offices themselves are added under Listings with the matching category (post offices, Sachivalayam, MeeSeva, ration shops, gas agencies, petrol bunks…). See docs/DIRECTORY_CHECKLIST.md for what to collect.")}</p>
      {v.map((x, i) => (
        <div key={i} className="panel" style={{ marginBottom: 12 }}>
          <div className="cards-grid grid-2">
            <div className="field"><label htmlFor={`fk${i}`}>{ta("Key (a short word, e.g. mandal)")}</label><input id={`fk${i}`} className="input" value={x.key} onChange={(e) => set(i, "key", e.target.value)} /></div>
            <div className="field"><label htmlFor={`fv${i}`}>{ta("Value")}</label><input id={`fv${i}`} className="input" value={x.value} onChange={(e) => set(i, "value", e.target.value)} /></div>
            <div className="field"><label htmlFor={`fl${i}`}>{ta("Label (English)")}</label><input id={`fl${i}`} className="input" value={x.label_en} onChange={(e) => set(i, "label_en", e.target.value)} /></div>
            <div className="field"><label htmlFor={`flt${i}`}>{ta("Label (Telugu)")}</label><input id={`flt${i}`} className="input" value={x.label_te ?? ""} onChange={(e) => set(i, "label_te", e.target.value)} /></div>
            <div className="field"><label htmlFor={`fvt${i}`}>{ta("Value (Telugu, optional)")}</label><input id={`fvt${i}`} className="input" value={x.value_te ?? ""} onChange={(e) => set(i, "value_te", e.target.value)} /></div>
            <div className="field"><label htmlFor={`fs${i}`}>{ta("Source")}</label><input id={`fs${i}`} className="input" value={x.source} onChange={(e) => set(i, "source", e.target.value)} /></div>
          </div>
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setF(v.filter((_, j) => j !== i))}>{ta("Remove")}</button>
        </div>
      ))}
      <div className="btn-row">
        <button type="button" className="btn btn-quiet" onClick={() => setF([...v, { key: "", label_en: "", label_te: "", value: "", value_te: "", source: "" }])}>＋ {ta("Add fact")}</button>
        <button type="button" className="btn" onClick={() => act.mutate(() => request("/admin/directory/facts", { ...auth, method: "PUT",
          body: { facts: v.map((x) => ({ ...x, label_te: x.label_te || null, value_te: x.value_te || null })) } }))}>{ta("Save")}</button>
      </div>
      <ErrorLine error={act.error} />
      {act.isSuccess && <p className="success" style={{ marginTop: 12 }}>{ta("Saved.")}</p>}
    </div>
  );
}

interface Line { en: string; te?: string | null }
interface AdminGuide {
  id: number; slug: string; icon: string; title_en: string; title_te: string | null; summary_en: string; summary_te: string | null;
  where_en: string; where_te: string | null; documents: Line[]; steps: Line[]; tips_en: string | null; tips_te: string | null;
  online_url: string | null; online_label: string | null; directory_category: string | null; sort_order: number; status: string; checked_on: string | null;
}
const toText = (ls: Line[]) => ls.map((l) => `${l.en} | ${l.te ?? ""}`.trim()).join("\n");
const fromText = (t: string): Line[] => t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [en, te] = l.split("|").map((x) => x.trim()); return { en, te: te || null }; });

export function GuidesAdmin() {
  const q = useQuery({ queryKey: ["admin-guides"], queryFn: () => request<AdminGuide[]>("/admin/guides", auth) });
  const act = useAct([["admin-guides"], ["guides"], ["directory"]]);
  const [edit, setEdit] = useState<(Omit<AdminGuide, "documents" | "steps"> & { documents: string; steps: string }) | null>(null);
  const start = (g?: AdminGuide) => setEdit(g ? { ...g, documents: toText(g.documents), steps: toText(g.steps) }
    : { id: 0, slug: "", icon: "📄", title_en: "", title_te: "", summary_en: "", summary_te: "", where_en: "", where_te: "", documents: "", steps: "",
        tips_en: "", tips_te: "", online_url: "", online_label: "", directory_category: "sachivalayam", sort_order: 100, status: "draft", checked_on: null });
  const save = () => edit && act.mutate(async () => {
    const { id, status: _s, checked_on: _c, ...rest } = edit;
    const body = { ...rest, documents: fromText(edit.documents), steps: fromText(edit.steps),
      online_url: edit.online_url || null, online_label: edit.online_label || null, directory_category: edit.directory_category || null };
    await request(id ? `/admin/guides/${id}` : "/admin/guides", { ...auth, method: id ? "PUT" : "POST", body });
    setEdit(null);
  });
  const t = (k: "slug" | "icon" | "title_en" | "title_te" | "summary_en" | "summary_te" | "where_en" | "where_te" | "tips_en" | "tips_te" | "online_url" | "online_label" | "directory_category", label: string, area = false) => (
    <div className="field"><label htmlFor={`g-${k}`}>{ta(label)}</label>
      {area ? <textarea id={`g-${k}`} rows={3} value={(edit![k] as string) ?? ""} onChange={(e) => setEdit({ ...edit!, [k]: e.target.value })} />
        : <input id={`g-${k}`} className="input" value={(edit![k] as string) ?? ""} onChange={(e) => setEdit({ ...edit!, [k]: e.target.value })} />}</div>);
  return (
    <>
      <p className="muted">{ta("Step-by-step guides for certificates and documents. Before publishing, check each guide at the village/ward secretariat: documents, fee and time. Link only to official (.gov.in) websites.")}</p>
      {!edit && <button type="button" className="btn" onClick={() => start()}>＋ {ta("Add guide")}</button>}
      {edit && (
        <form className="form panel" style={{ maxWidth: 860 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="cards-grid grid-2">{t("title_en", "Title (English)")}{t("title_te", "Title (Telugu)")}{t("slug", "Address (slug)")}{t("icon", "Icon (emoji)")}</div>
          {t("summary_en", "Summary (English)", true)}{t("summary_te", "Summary (Telugu)", true)}
          {t("where_en", "Where to apply (English)", true)}{t("where_te", "Where to apply (Telugu)", true)}
          <div className="field"><label htmlFor="g-docs">{ta("Documents to take: one per line, English | Telugu")}</label><textarea id="g-docs" rows={5} value={edit.documents} onChange={(e) => setEdit({ ...edit, documents: e.target.value })} /></div>
          <div className="field"><label htmlFor="g-steps">{ta("Steps: one per line, English | Telugu")}</label><textarea id="g-steps" rows={5} value={edit.steps} onChange={(e) => setEdit({ ...edit, steps: e.target.value })} /></div>
          {t("tips_en", "Tip (English, optional)")}{t("tips_te", "Tip (Telugu, optional)")}
          <div className="cards-grid grid-2">{t("online_url", "Official website (https)")}{t("online_label", "Website name")}{t("directory_category", "Directory section (e.g. sachivalayam)")}</div>
          <ErrorLine error={act.error} />
          <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={() => setEdit(null)}>{ta("Cancel")}</button></div>
        </form>
      )}
      <div className="table-scroll" style={{ marginTop: 16 }}><table className="admin-table"><thead><tr><th>{ta("Guide")}</th><th>{ta("Checked")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((g) => (
          <tr key={g.id}><td>{g.icon} <strong>{g.title_en}</strong><div className="small muted">/guides/{g.slug}</div></td><td>{g.checked_on ?? "—"}</td><td>{g.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => start(g)}>{ta("Edit")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/guides/${g.id}/status/${g.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>
                {g.status === "published" ? ta("Hide") : ta("Publish")}</button>
            </div></td></tr>))}</tbody></table></div>
    </>
  );
}
