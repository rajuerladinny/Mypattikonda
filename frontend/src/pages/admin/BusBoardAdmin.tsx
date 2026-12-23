import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../../api";
import { useOoru } from "../../ooru";
import { formatDate } from "../../util";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta, taPick } from "./adminLang";

/* All the times of a bus stand in one go: look at a photo of its timetable board, type the places and times, check
   how they were read, then publish. The photo is only shown here to read from; it is never uploaded. */

interface Dep { time: string; type: string; type_en: string; type_te: string; via: string | null; service_no: string | null; days: number[]; note: string | null }
interface Group { destination: string; destination_te: string | null; new: boolean; had: number; warnings: string[]; departures: Dep[] }
interface Start { town: string; town_te: string; text: string; today: string; source: string; boarding_point: string; operator: string; places: string[] }
const SOURCES: [string, string][] = [["board", "Timetable board at the bus stand"], ["counter", "Enquiry counter at the bus stand"], ["operator", "The bus operator"]];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const EXAMPLE = "Adoni\n05:30 PV via Tuggali\n6.15 am Express\n\nGooty: 05:45, 7.10, 5.30 pm";

export function BusBoardAdmin({ onDone }: { onDone: () => void }) {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["admin-bus-board", town.slug], queryFn: () => request<Start>("/admin/bus-board", auth) });
  const act = useAct([["admin-routes"], ["admin-bus-board"], ["bus-board"], ["bus-route"]]);
  const [f, setF] = useState({ text: "", source: "board", checked_on: "", boarding_point: "", operator: "" });
  const [read, setRead] = useState<Group[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const d = q.data;
  useEffect(() => {
    if (d) setF((x) => ({ ...x, source: d.source, checked_on: x.checked_on || d.today, boarding_point: x.boarding_point || d.boarding_point, operator: x.operator || d.operator }));
  }, [d]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  // Any change means the times have to be checked again before they can be published.
  const set = (k: keyof typeof f, v: string) => { setF((x) => ({ ...x, [k]: v })); setRead(null); setSaved(false); };
  const send = (dry: boolean) => act.mutate(async () => {
    const r = await request<{ saved: boolean; routes: Group[] }>("/admin/bus-board", { ...auth, body: { ...f, dry_run: dry } });
    setRead(r.routes);
    setSaved(r.saved);
  });
  if (!d) return <ErrorLine error={q.error} />;
  const buses = read?.reduce((n, g) => n + g.departures.length, 0) ?? 0;
  const doubts = read?.reduce((n, g) => n + g.warnings.length, 0) ?? 0;
  const daysText = (x: number[]) => (!x.length || x.length === 7 ? "" : x.map((i) => DAYS[i]).join(", "));
  return (
    <div className="form" style={{ maxWidth: 820 }} data-testid="bus-board-admin">
      <h2 style={{ margin: 0 }}>{ta("Bus times of a whole board")} · {taPick(d.town, d.town_te)}</h2>

      <div className="field"><label htmlFor="bb-photo">{ta("Photo of the board, to read from (stays on this phone)")}</label>
        <input id="bb-photo" type="file" accept="image/*" onChange={(e) => { const x = e.target.files?.[0]; setPhoto(x ? URL.createObjectURL(x) : null); }} /></div>
      {photo && <>
        <div className="bus-board-photo"><img src={photo} alt={ta("Photo of the board")} style={{ width: big ? "250%" : "100%" }} /></div>
        <p><button type="button" className="btn btn-quiet" onClick={() => setBig(!big)}>{big ? ta("Smaller") : ta("Larger")}</button></p>
      </>}

      <div className="field"><label htmlFor="bb-text">{ta("Places and times")}</label>
        <textarea id="bb-text" rows={12} style={{ fontFamily: "monospace" }} placeholder={EXAMPLE} value={f.text} onChange={(e) => set("text", e.target.value)} /></div>
      {d.text && !f.text && <p><button type="button" className="btn btn-quiet" onClick={() => set("text", d.text)}>{ta("Start from the times on the site")}</button></p>}
      <details className="panel panel-mist small" style={{ marginBottom: 16 }}>
        <summary>{ta("How to type it")}</summary>
        <pre style={{ whiteSpace: "pre-wrap" }}>{EXAMPLE}</pre>
        <p>{ta("Write the place on its own line, then one bus per line. The kind of bus, via, days and service number are optional. For times without am or pm, use the 24-hour clock.")}</p>
        <p style={{ marginBottom: 0 }}>{ta("Places the site knows:")} {d.places.join(", ")}</p>
      </details>

      <div className="field"><label htmlFor="bb-src">{ta("Where the times come from")}</label>
        <select id="bb-src" value={f.source} onChange={(e) => set("source", e.target.value)}>{SOURCES.map(([v, l]) => <option key={v} value={v}>{ta(l)}</option>)}</select></div>
      <div className="field"><label htmlFor="bb-day">{ta("Day it was read or photographed")}</label>
        <input id="bb-day" className="input" type="date" max={d.today} value={f.checked_on} onChange={(e) => set("checked_on", e.target.value)} /></div>
      <div className="field"><label htmlFor="bb-stand">{ta("Where to board")}</label>
        <input id="bb-stand" className="input" value={f.boarding_point} onChange={(e) => set("boarding_point", e.target.value)} /></div>
      <div className="field"><label htmlFor="bb-op">{ta("Operator")}</label>
        <input id="bb-op" className="input" placeholder="APSRTC" value={f.operator} onChange={(e) => set("operator", e.target.value)} /></div>

      <div style={{ whiteSpace: "pre-line" }}><ErrorLine error={act.error} /></div>
      <div className="btn-row">
        <button type="button" className="btn btn-secondary" disabled={act.isPending || !f.text.trim() || !f.operator.trim() || !f.checked_on} onClick={() => send(true)}>{ta("Check")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Back")}</button>
      </div>

      {read && <section aria-live="polite">
        {saved
          ? <p className="success" role="status">{ta("Published. The bus times are on the site now.")} <a href={town.slug === "pattikonda" ? "/buses" : `/${town.slug}/buses`} target="_blank" rel="noopener">{ta("See the page")}</a></p>
          : <>
            <h3>{ta("Compare with the board")}: {read.length} {ta("places")}, {buses} {ta("buses")}</h3>
            {doubts > 0 && <p><strong>⚠️ {doubts} {ta("to look at before publishing")}</strong></p>}
          </>}
        {read.map((g) => (
          <div key={g.destination} className="panel bus-board-place">
            <h4 style={{ margin: 0 }}>{g.destination} {g.destination_te && <span lang="te">{g.destination_te}</span>}</h4>
            {!saved && <p className="small muted" style={{ margin: "4px 0" }}>{g.new ? ta("New on the site") : g.had ? `${ta("Replaces the times on the site now")}: ${g.had}` : ta("On the site without times")}</p>}
            {!saved && g.warnings.map((w) => <p key={w} className="small bus-board-warn">⚠️ {w}</p>)}
            <ul>{g.departures.map((x, i) => (
              <li key={i}><strong>{x.time}</strong> {x.type !== "other" && taPick(x.type_en, x.type_te)} {x.via && `via ${x.via}`} {x.service_no && `#${x.service_no}`} {daysText(x.days)} {x.note && `(${x.note})`}</li>))}</ul>
          </div>))}
        {!saved && <div className="btn-row" style={{ marginTop: 16 }}>
          <button type="button" className="btn" disabled={act.isPending} onClick={() => send(false)}>{ta("Publish these times")}</button>
          <span className="small muted">{ta("Read on")} {formatDate(f.checked_on, taPick("en-IN", "te-IN"))}. {ta("Places you did not type stay as they are.")}</span>
        </div>}
      </section>}
    </div>
  );
}
