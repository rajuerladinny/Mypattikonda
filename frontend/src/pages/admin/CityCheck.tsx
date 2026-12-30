/* Opening a city (M12): its data, coverage, storage and language checks, and the area names a native speaker reads
   through. The names come with the map data; a checked or corrected one is used on the site at once. */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../../api";
import { siteUrl, useOoru } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Line { group: "data" | "coverage" | "storage" | "editorial"; key: string; ok: boolean; label: string; have: string; more: string | null }
const GROUPS: [Line["group"], string][] = [["data", "Data"], ["coverage", "Coverage"], ["storage", "Storage"], ["editorial", "Language"]];

export function CityCheck({ slug, address, draft }: { slug: string; address: string; draft: boolean }) {
  const [on, setOn] = useState(false);
  const q = useQuery({ queryKey: ["city-check", slug], enabled: on, queryFn: () => request<{ ok: boolean; lines: Line[]; review?: { reason: string; area: string; category: string; name: string }[] }>(`/admin/locations/${slug}/check`, auth) });
  return <div className="mt-4 rounded-2xl bg-sand p-3 text-sm" data-testid={"city-check-" + slug}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>🏙️ {ta("City check")}</strong>
      <button className="btn btn-quiet btn-small" disabled={q.isFetching} onClick={() => (on ? void q.refetch() : setOn(true))}>{ta("Run the check")}</button>
    </div>
    <ErrorLine error={q.error} />
    {q.isFetching && <p className="m-0 mt-2" role="status">{ta("Checking… this can take a few seconds.")}</p>}
    {q.data && !q.isFetching && <>
      <p className="mb-2 mt-2 font-semibold" role="status">{q.data.ok ? "✅ " + ta("This city is ready to open.")
        : draft ? "⏳ " + ta("Not ready yet: finish the open lines first.") : "⏳ " + ta("This city is open. These lines still need work.")}</p>
      <dl className="m-0 grid gap-2">
        {GROUPS.map(([g, title]) => <div key={g}><dt className="font-semibold">{ta(title)}</dt>
          {q.data.lines.filter((l) => l.group === g).map((l) => <dd key={l.key} className="m-0">{l.ok ? "✅" : "⬜"} {ta(l.label)} <span className="muted">({l.have})</span>
            {l.more && <> · {ta("Few:")} {l.more}</>}
            {l.key === "names" && !l.ok && <> · <a href={`${address}admin?tab=${encodeURIComponent("Area names")}`}>{ta("Check the names")} →</a></>}</dd>)}
        </div>)}
      </dl>
      {!!q.data.review?.length && <details className="mt-3">
        <summary>{ta("Review map listings")} ({q.data.review.length})</summary>
        <ul>{q.data.review.map((item, i) => <li key={i}>
          <strong>{ta(item.reason)}</strong> · {item.name} · {item.area} · {item.category}
        </li>)}</ul>
      </details>}</>}
  </div>;
}

interface Name { name: string; name_local: string | null; from_map: string | null; page: string | null; places: number; checked_on: string | null }
interface Names { samples?: {title:string; path:string}[]; items: Name[]; pages: number; pages_checked: number; lang: "te" | "kn" | "hi" }
const SHOW = ["To check", "No name yet", "Checked"] as const;
const STEP = 25;

export function AreaNames() {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["area-names", town.slug], queryFn: () => request<Names>("/admin/area-names", auth) });
  // Editors read both scripts even when the rest of the dashboard is in English.
  useEffect(()=>{
    if(town.second_lang==="kn") void import("../../fonts/kannada.css");
    else void import("../../fonts/telugu.css");
  },[town.second_lang]);
  const [onlyPages,setOnlyPages] = useState(false);
  const [show, setShow] = useState<(typeof SHOW)[number]>("To check");
  const [term, setTerm] = useState(""), [count, setCount] = useState(STEP);
  if (q.isPending) return <p role="status">{ta("Checking… this can take a few seconds.")}</p>;
  if (!q.data) return <ErrorLine error={q.error} />;
  const { items, pages, pages_checked, lang } = q.data;
  if (!items.length) return <p className="panel panel-mist">{ta("This place has no city list, so there are no area names to check.")}</p>;
  const kind = (i: Name) => (i.checked_on ? "Checked" : i.name_local ? "To check" : "No name yet");
  const find = term.trim().toLowerCase();
  const repeated = new Map<string,number>();
  const normal = (v:string)=>v.normalize("NFC").replace(/\s+/g," ").trim();
  for (const i of items) if(i.name_local) {
    const key = normal(i.name_local);
    repeated.set(key,(repeated.get(key) ?? 0)+1);
  }
  const clashes = items.filter(i=>i.name_local && (repeated.get(normal(i.name_local)) ?? 0)>1);
  const rows = items.filter((i) => (!onlyPages || !!i.page) && (find ? i.name.toLowerCase().includes(find) || !!i.name_local?.includes(find) : kind(i) === show));
  return <section data-testid="area-names" style={{ maxWidth: 760 }}>
    <h2>🔤 {ta("Area names")} · {town.name_en}</h2>
    <p className="muted">{ta("Read each name aloud. If it is how people here say and write it, press Right. If not, correct it and save. The site changes at once.")}</p>
    <p role="status"><strong>{pages_checked} / {pages}</strong> {ta("areas with a page checked")}</p>
    <progress value={pages_checked} max={pages || 1} style={{ width: "100%", maxWidth: 420, marginBottom: 16, accentColor: "var(--leaf)" }} aria-label={ta("areas with a page checked")} />
    <details className="panel panel-mist mb-4" data-testid="launch-review">
      <summary className="cursor-pointer font-semibold">{town.name_en} · Review {q.data.samples?.length ?? 0} pages</summary>
      <p>Compare up to five areas and two categories in both languages. Opening a page does not approve it.</p>
      {q.data.samples?.map(s=><div key={s.path} className="mb-3 rounded-2xl border border-clay bg-white p-3">
        <strong>{s.title}</strong>
        <div className="btn-row">{["en",lang].map(code=><a key={code} lang={code} className={code==="en"?"btn btn-small btn-quiet":"btn btn-small"}
          href={siteUrl(s.path+"?lang="+code)} target="_blank" rel="noreferrer">
          {code==="en"?"English":code==="te"?"తెలుగు":"ಕನ್ನಡ"}</a>)}</div>
      </div>)}
    </details>
    {clashes.length>0 && <details className="mb-4"><summary className="cursor-pointer">Same local name · {clashes.length} areas</summary>
      <p>Check the spelling and location before making a change. Different places can share a name.</p>
      {clashes.map(i=><button key={i.name} className="btn btn-quiet btn-small" onClick={()=>{setTerm(i.name);setOnlyPages(false);setCount(STEP);}}>
        {i.name} · {i.name_local}</button>)}
    </details>}
    <label className="mb-3 flex items-center gap-2"><input type="checkbox" checked={onlyPages}
      onChange={ev=>{setOnlyPages(ev.target.checked);setCount(STEP);}}/> Only areas with public pages</label>
    <div className="field" style={{ maxWidth: 420 }}><label htmlFor="an-find">{ta("Find an area (English or local name)")}</label>
      <input id="an-find" className="input" type="search" value={term} onChange={(e) => { setTerm(e.target.value); setCount(STEP); }} /></div>
    {!find && <div className="btn-row mt-4" role="group">{SHOW.map((s) => <button key={s} className={"btn btn-small" + (s === show ? "" : " btn-quiet")} aria-pressed={s === show}
      onClick={() => { setShow(s); setCount(STEP); }}>{ta(s)} ({items.filter((i) => (!onlyPages || i.page) && kind(i) === s).length})</button>)}</div>}
    {show === "No name yet" && !find && <p className="small muted">{ta("An area named for the first time can get its own page within six hours.")}</p>}
    {!rows.length && <p className="panel panel-mist">{find ? ta("Nothing here.") : ta("Nothing left here. Well done!")}</p>}
    <ul className="m-0 mt-4 grid list-none gap-3 p-0">{rows.slice(0, count).map((i) => <One key={i.name + (i.name_local ?? "") + i.checked_on} i={i} lang={lang} />)}</ul>
    {rows.length > count && <button className="btn btn-quiet mt-4" onClick={() => setCount(count + STEP)}>{ta("Show more")} ({rows.length - count})</button>}
  </section>;
}

function One({ i, lang }: { i: Name; lang: string }) {
  const [v, setV] = useState(i.name_local ?? "");
  const act = useAct([["area-names"], ["localities"], ["city-check"]]);
  const same = v.trim() === (i.name_local ?? "");
  const id = "an-" + i.name.replace(/\W+/g, "-");
  return <li className="rounded-2xl border border-clay bg-white p-4" data-area={i.name}>
    <label htmlFor={id}><strong>{i.name}</strong>{i.checked_on && " ✅"}{i.page && <span className="small muted"> · {ta("Has its own page")}</span>}</label>
    <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/area-names", { ...auth, method: "PUT", body: { name: i.name, name_local: v } })); }}>
      <input id={id} className="input" lang={lang} required maxLength={120} value={v} onChange={(e) => setV(e.target.value)} style={{ flex: "1 1 200px", fontSize: "1.15rem" }} />
      {!(i.checked_on && same) && <button className="btn btn-small" disabled={act.isPending || !v.trim()}>{same ? "✓ " + ta("Right") : ta("Save")}</button>}
      {i.checked_on && <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending}
        onClick={() => act.mutate(() => request("/admin/area-names", { ...auth, method: "DELETE", params: { name: i.name } }))}>{ta("Undo")}</button>}
    </form>
    {i.checked_on && i.from_map !== i.name_local && <p className="small muted m-0 mt-1">{ta("The map data said")}: <span lang={lang}>{i.from_map ?? "–"}</span></p>}
    <ErrorLine error={act.error} />
  </li>;
}
