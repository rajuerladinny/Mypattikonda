/* How this town is doing (M12): visitors week by week, what people look for and don't find, which areas and kinds of
   places they want. Built from daily totals only; the server hides small numbers (backend/app/demand.py). */
import { useQuery } from "@tanstack/react-query";
import { request } from "../../api";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { auth, ErrorLine } from "./Admin";
import { ta } from "./adminLang";

interface Week { start: string; visitors: number; views: number; searches: number }
interface Asked { query: string; searches: number; change_pct: number | null; found_now?: boolean }
interface Guess { value: number; low: number; high: number; method: "same" | "average" | "trend"; miss: number; baseline_miss: number; tested: number }
interface Report {
  days: number; small: number; searches: number; missed_searches: number; hidden_searches: number; missed: Asked[]; top: Asked[];
  kinds: { category: string; label: string; label_local: string; searches: number; missed: number; change_pct: number | null }[];
  areas: { slug: string; name: string; name_local: string; views: number; change_pct: number | null }[];
  city: boolean; weeks: Week[]; change_pct: Record<"visitors" | "views" | "searches", number | null>; next_week: Guess | null; needs: { weeks: number; visitors: number };
}
const n = (x: number) => x.toLocaleString("en-IN");
const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const METHOD = { same: "Nothing tried was clearly better than \"the same as this week\", so that is the guess.",
  average: "From the average of the last four weeks, which was closer than \"the same as this week\".",
  trend: "From the change since the week before, which was closer than \"the same as this week\"." };

function Change({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  return <span className="small muted" style={{ whiteSpace: "nowrap" }}>{pct > 0 ? "▲" : pct < 0 ? "▼" : "="} {Math.abs(pct)}%</span>;
}

/** Visitors per week as columns, with the guess for next week as an outlined one. */
function Weeks({ weeks, next }: { weeks: Week[]; next: Guess | null }) {
  const max = Math.max(1, ...weeks.map((w) => w.visitors), next?.value ?? 0);
  const col = (key: string, value: number, title: string, under: string, guess = false) =>
    <div key={key} title={title} tabIndex={0} aria-label={title} style={{ flex: "1 1 0", maxWidth: 48, minWidth: 0, textAlign: "center" }}>
      <div style={{ height: 120, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
        <div style={{ flex: "none", height: Math.max(2, Math.round((value / max) * 116)), borderRadius: "4px 4px 0 0", boxSizing: "border-box",
          ...(guess ? { border: "2px dashed var(--leaf)", borderBottom: 0 } : { background: "var(--leaf)" }) }} />
      </div>
      <div className="small muted" style={{ borderTop: "1px solid var(--line)", whiteSpace: "nowrap", fontSize: ".7rem", paddingTop: 4 }}>{under}</div>
    </div>;
  return <div style={{ display: "flex", gap: 2 }} role="group" aria-label={ta("Visitors each week")}>
    {weeks.map((w, i) => col(w.start, w.visitors, `${day(w.start)}: ${n(w.visitors)} ${ta("visitors")}`,
      i % 3 === 0 && !(next && i === weeks.length - 1) ? day(w.start) : "\u00a0"))}
    {next && col("next", next.value, `${ta("Next week, our guess")}: ${n(next.low)}–${n(next.high)}`, ta("Next"), true)}
  </div>;
}

function List({ title, rows, empty }: { title: string; rows: Asked[]; empty: string }) {
  const { town } = useOoru();
  return <div><h4 className="mt-0">{title}</h4>
    {rows.length === 0 ? <p className="muted">{empty}</p> : <table className="admin-table"><tbody>{rows.map((r) => <tr key={r.query}>
      <td>{r.query}{r.found_now && <span className="small"> · ✅ <a href={`${town.slug === "pattikonda" ? "" : "/" + town.slug}/search?q=${encodeURIComponent(r.query)}`}>{ta("found now")}</a></span>}</td>
      <td style={{ textAlign: "right" }}>{n(r.searches)}× <Change pct={r.change_pct} /></td></tr>)}</tbody></table>}
  </div>;
}

export function Demand() {
  const { town } = useOoru();
  const { lang } = useLang();
  const q = useQuery({ queryKey: ["demand", town.slug], queryFn: () => request<Report>("/admin/demand", auth) });
  const d = q.data;
  if (!d) return q.error ? <ErrorLine error={q.error} /> : <p role="status">{ta("Loading…")}</p>;
  const local = lang !== "en", last = d.weeks.at(-1), g = d.next_week;
  return <section className="panel" data-testid="demand" aria-labelledby="demand-h" style={{ marginBottom: 16 }}>
    <h3 id="demand-h" style={{ marginTop: 0 }}>📈 {ta("How it is doing")} · {local && town.name_te ? town.name_te : town.name_en}</h3>
    {!last ? <p className="muted">{ta("No complete week has been counted yet.")}</p> : <>
      <p className="m-0"><strong style={{ fontSize: "2rem" }}>{n(last.visitors)}</strong> {ta("visitors in the last 7 days")} <Change pct={d.change_pct.visitors} /></p>
      <p className="muted m-0 mb-3">{n(last.views)} {ta("page views")} <Change pct={d.change_pct.views} /> · {n(last.searches)} {ta("searches")} <Change pct={d.change_pct.searches} /></p>
      <h4>{ta("Visitors each week")}</h4>
      <div style={{ maxWidth: 620 }}><Weeks weeks={d.weeks} next={g} /></div>
      {g ? <p className="small" data-testid="guess"><strong>{ta("Next week, our guess")}: {n(g.low)}–{n(g.high)}</strong>. {ta(METHOD[g.method])}{" "}
          <span className="muted">{ta("Tried on past weeks")}: {g.tested}. {ta("Usual miss")}: {n(g.miss)} ({ta("same as this week")}: {n(g.baseline_miss)}).</span></p>
        : <p className="small muted" data-testid="guess">{ta("No guess for next week yet. It needs six complete weeks, with at least 30 visitors in each of the last two.")}</p>}
      <details className="mb-4"><summary>{ta("Show as a table")}</summary>
        <table className="admin-table"><thead><tr><th>{ta("Week from")}</th><th>{ta("Visitors")}</th><th>{ta("Page views")}</th><th>{ta("Searches")}</th></tr></thead>
          <tbody>{d.weeks.map((w) => <tr key={w.start}><td>{day(w.start)}</td><td>{n(w.visitors)}</td><td>{n(w.views)}</td><td>{n(w.searches)}</td></tr>)}</tbody></table></details>
    </>}
    <h4>{ta("What people looked for in the last 28 days")}</h4>
    <p className="m-0 mb-3"><strong>{n(d.searches)}</strong> {ta("searches")} · <strong>{n(d.missed_searches)}</strong> {ta("found nothing")}</p>
    <div className="split">
      <List title={"🔍 " + ta("Looked for, not found")} rows={d.missed} empty={ta("Nothing asked often enough to show.")} />
      <List title={"⭐ " + ta("Looked for most")} rows={d.top} empty={ta("Nothing asked often enough to show.")} />
    </div>
    <div className="split" style={{ marginTop: 16 }}>
      <div><h4 className="mt-0">🏪 {ta("Kinds of places wanted")}</h4>
        {d.kinds.length === 0 ? <p className="muted">{ta("Nothing asked often enough to show.")}</p> : <table className="admin-table"><tbody>{d.kinds.map((k) => <tr key={k.category}>
          <td>{local ? k.label_local : k.label}{k.missed > 0 && <span className="small muted"> · {n(k.missed)} {ta("found nothing")}</span>}</td>
          <td style={{ textAlign: "right" }}>{n(k.searches)}× <Change pct={k.change_pct} /></td></tr>)}</tbody></table>}</div>
      {d.city && <div><h4 className="mt-0">📍 {ta("Areas people open")}</h4>
        {d.areas.length === 0 ? <p className="muted">{ta("No area page opened often enough yet. Counting began on 22 December 2026.")}</p> : <table className="admin-table"><tbody>{d.areas.map((a) => <tr key={a.slug}>
          <td>{local ? a.name_local : a.name}</td><td style={{ textAlign: "right" }}>{n(a.views)} {ta("views")} <Change pct={a.change_pct} /></td></tr>)}</tbody></table>}</div>}
    </div>
    <p className="small muted mb-0">{ta("A search is shown here only when it was asked at least 5 times on two different days. The others are counted in the totals only.")} {ta("Not shown")}: {n(d.hidden_searches)}. {ta("▲▼ compares with the same time before, when both numbers are big enough.")}</p>
  </section>;
}
