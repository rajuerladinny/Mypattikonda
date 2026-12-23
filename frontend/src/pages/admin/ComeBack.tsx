/* Did it work? (M24): do more people come back since "This week" writes itself and Sunday's message goes out?
   Totals only (backend/app/come_back.py). */
import { useQuery } from "@tanstack/react-query";
import { request } from "../../api";
import { useOoru } from "../../ooru";
import { auth, ErrorLine } from "./Admin";
import { ta } from "./adminLang";

interface Week { start: string; visits: number; came_back: number; page: number; sent_on: number; message_taps: number; alert_taps: number }
interface Report {
  weeks: Week[]; phones: number; answer_from: string; answer: "more" | "fewer" | "same" | "wait" | "few" | "no_before";
  before_pct: number | null; after_pct: number | null; before_weeks: number; after_weeks: number;
}
const n = (x: number) => x.toLocaleString("en-IN");
const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const share = (w: Week) => (w.visits ? `${Math.round((100 * w.came_back) / w.visits)}%` : "–");
const COUNTED_FROM = "2026-12-21"; // sends and taps were not counted in the weeks before this one
const ANSWER = {
  more: "Yes, more people come back than before.", fewer: "No, fewer people come back than before.",
  same: "No clear change yet.", few: "Too few visits so far to say. It needs 100 on each side.",
  no_before: "This town had no two full weeks of counts before the change, so there is nothing to compare with. Watch the weeks below.",
};

export function ComeBack() {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["come-back", town.slug], queryFn: () => request<Report>("/admin/come-back", auth) });
  const d = q.data;
  if (!d) return q.error ? <ErrorLine error={q.error} /> : null;
  const now = d.weeks[0];
  const tile = (value: string, label: string) => <div className="stat"><p className="m-0" style={{ fontSize: "1.8rem", fontWeight: 700 }}>{value}</p><p className="muted small m-0">{label}</p></div>;
  return <section className="panel" data-testid="come-back" aria-labelledby="come-back-h" style={{ marginBottom: 16 }}>
    <h3 id="come-back-h" style={{ marginTop: 0 }}>🔁 {ta("Do people come back?")}</h3>
    <p data-testid="come-back-answer"><strong>{d.answer === "wait" ? `${ta("Too early to say. First answer on")} ${day(d.answer_from)}.` : ta(ANSWER[d.answer])}</strong>
      {d.before_pct !== null && d.after_pct !== null && <> {ta("Before")}: {d.before_pct}%. {ta("Since then")}: {d.after_pct}%.</>}</p>
    {now && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
      {tile(share(now), ta("of this week's visits were by people who had been here before"))}
      {tile(n(now.page), ta("times \"This week\" was opened this week"))}
      {tile(n(now.sent_on), ta("times it was sent on WhatsApp or copied"))}
      {tile(n(d.phones), ta("phones get the Sunday message"))}
    </div>}
    {d.weeks.length === 0 ? <p className="muted">{ta("No visits counted yet.")}</p> : <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{ta("Week from")}</th><th>{ta("Visits")}</th><th>{ta("Came back")}</th><th>{ta("\"This week\" opened")}</th><th>{ta("Sent on")}</th><th>{ta("Sunday message tapped")}</th><th>{ta("All alerts tapped")}</th></tr></thead>
      <tbody>{d.weeks.map((w, i) => <tr key={w.start}><td>{day(w.start)}{i === 0 && <span className="small muted"> · {ta("so far")}</span>}</td>
        <td>{n(w.visits)}</td><td>{share(w)}</td><td>{n(w.page)}</td>{[w.sent_on, w.message_taps, w.alert_taps].map((x, j) => <td key={j}>{w.start < COUNTED_FROM ? "–" : n(x)}</td>)}</tr>)}</tbody></table></div>}
    <p className="small muted mb-0">{ta("Visits are counted once a day per phone, so one person on three days counts three times. The share also rises by itself while a site is new. This shows whether things changed, not why. Taps and sends are counted since late December 2026.")}</p>
  </section>;
}
