/* Panchangam (editors look, admins switch on): compare a week of the calculated calendar with a printed
   Telugu or Kannada panchangam. Only when every tithi, nakshatra and month name matches, and the end times
   are within a few minutes, should an admin switch it on, naming the panchangam they compared with. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { nm, type PanchangDay } from "../../components/Panchang";
import { useLang } from "../../i18n";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Data { on: boolean; compared_with: string | null; on_since: string | null; days: PanchangDay[] }

export function PanchangAdmin({ isAdmin }: { isAdmin: boolean }) {
  const { lang } = useLang();
  const [start, setStart] = useState("");
  const q = useQuery({ queryKey: ["admin-panchang", start], queryFn: () => request<Data>("/admin/panchang", { ...auth, params: start ? { start } : {} }) });
  const act = useAct([["admin-panchang"], ["panchang"]]);
  const [compared, setCompared] = useState("");
  const d = q.data;
  const cell = (l: { name: { en: string; te: string; kn: string }; ends: { time: string; next_day: boolean } }) => (
    <>{nm(l.name, lang)}<div className="small muted">{ta("till")} {l.ends.time}{l.ends.next_day ? ` (${ta("next day")})` : ""}</div></>);
  return (
    <>
      <p className="muted">{ta("The calendar day is worked out from the positions of the sun and moon, each as it is at sunrise in the town. Before it is shown, compare this week with a printed Telugu or Kannada panchangam: every tithi, nakshatra and month name should match, and end times should be within a few minutes. Then an admin switches it on.")}</p>
      <div className="panel" style={{ marginBottom: 16 }}>
        <p style={{ marginTop: 0 }}><strong>{d?.on ? `✅ ${ta("Shown on the site")}` : `⏸️ ${ta("Not shown yet")}`}</strong>
          {d?.on && d.compared_with && <span className="small muted"> · {ta("Compared with")}: {d.compared_with} ({d.on_since})</span>}</p>
        {isAdmin && (d?.on
          ? <button type="button" className="btn btn-quiet btn-small" onClick={() => confirm(ta("Hide the panchangam from the site?")) && act.mutate(() => request("/admin/panchang", { ...auth, method: "PUT", body: { on: false } }))}>{ta("Hide it")}</button>
          : <form className="btn-row" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/panchang", { ...auth, method: "PUT", body: { on: true, compared_with: compared } })); }}>
              <div className="field" style={{ flex: 1, minWidth: 260, margin: 0 }}><label htmlFor="pc-cmp">{ta("Printed panchangam and the days you compared")}</label>
                <input id="pc-cmp" className="input" required minLength={5} maxLength={200} value={compared} onChange={(e) => setCompared(e.target.value)} placeholder="… panchangam 2026-27, 4-10 December" /></div>
              <button className="btn btn-small" style={{ alignSelf: "flex-end" }} disabled={act.isPending}>{ta("Everything matched: show it")}</button>
            </form>)}
        {!isAdmin && !d?.on && <p className="small muted" style={{ marginBottom: 0 }}>{ta("Tell an admin when you have compared a week and everything matched.")}</p>}
        <ErrorLine error={act.error} />
      </div>
      <div className="field" style={{ maxWidth: 220 }}><label htmlFor="pc-start">{ta("Week from")}</label>
        <input id="pc-start" className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
      <div className="table-scroll"><table className="admin-table">
        <thead><tr><th>{ta("Day")}</th><th>{ta("Month")}</th><th>{ta("Tithi")}</th><th>{ta("Nakshatra")}</th><th>{ta("Yoga")}</th><th>{ta("Karana")}</th></tr></thead>
        <tbody>{d?.days.map((x) => (
          <tr key={x.date}>
            <td style={{ whiteSpace: "nowrap" }}><strong>{x.date}</strong><div className="small muted">{nm(x.vara, lang)} · {ta("sunrise")} {x.sunrise}</div></td>
            <td className="small">{nm(x.samvatsara.name, lang)}<div>{nm(x.masa.name, lang)} {nm(x.paksha, lang)}</div></td>
            <td>{cell(x.tithi)}</td><td>{cell(x.nakshatra)}</td><td>{cell(x.yoga)}</td><td>{cell(x.karana)}</td>
          </tr>))}</tbody>
      </table></div>
    </>
  );
}
