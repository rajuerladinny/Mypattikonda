/* The weekly town quiz: made automatically from the site's checked information. Read this week's
   questions here; an admin switches the quiz on. Nothing to write each week. */
import { useQuery } from "@tanstack/react-query";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

type Q = { kind: string; en: string; options: { en: string }[]; answer: number; link: string };
interface Data { on: boolean; checked_by: string | null; on_since: string | null; number: number; fixed: boolean; questions: Q[]; available: number; needed: number; stats: { players: number; average: number | null } }

export function QuizAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["admin-quiz"], queryFn: () => request<Data>("/admin/quiz", auth) });
  const act = useAct([["admin-quiz"], ["quiz"], ["sections"]]);
  const d = q.data;
  if (!d) return null;
  return (
    <div className="panel" style={{ marginTop: 28 }}>
      <h3 style={{ marginTop: 0 }}>🧠 {ta("Town quiz")} #{d.number}</h3>
      <p className="small muted">{ta("Five questions every Monday, made automatically from what the site already shows (prices, bus and train times, holidays, history, places). Wrong options are other real values of the same kind. Check that the answers below are right; if one is wrong, fix it on its page.")}</p>
      <p><strong>{d.on ? `✅ ${ta("Shown on the site")}` : `⏸️ ${ta("Not shown yet")}`}</strong>
        {d.on && <span className="small muted"> · {d.checked_by} ({d.on_since}) · <a href="/quiz" target="_blank" rel="noreferrer">/quiz ↗</a> · 👥 {d.stats.players}</span>}</p>
      {d.available < d.needed && <p className="small" style={{ color: "#8a5300" }}>⚠️ {ta("Not enough checked information for 5 questions yet. Publish bus timings, holidays, prices or places first.")} ({d.available}/{d.needed})</p>}
      {isAdmin && (d.on
        ? <button type="button" className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request("/admin/quiz", { ...auth, method: "PUT", body: { on: false } }))}>{ta("Hide it")}</button>
        : <button type="button" className="btn btn-small" disabled={d.available < d.needed}
            onClick={() => act.mutate(() => request("/admin/quiz", { ...auth, method: "PUT", body: { on: true } }))}>{ta("Switch it on")}</button>)}
      <ErrorLine error={act.error} />
      <ol style={{ marginTop: 12 }}>
        {d.questions.map((x, i) => (
          <li key={i} style={{ marginBottom: 8 }}>{x.en}<br />
            <span className="small">{x.options.map((o, j) => <span key={j} style={j === x.answer ? { fontWeight: 700, color: "#1d6b3a" } : { opacity: 0.7 }}>{j === x.answer ? "✅ " : ""}{o.en}{j < 3 ? " · " : ""}</span>)}</span>
            {" "}<a className="small" href={x.link} target="_blank" rel="noreferrer">↗</a></li>))}
      </ol>
      {!d.fixed && d.questions.length > 0 && <p className="small muted">{ta("Preview: the questions are fixed the first time someone opens the quiz this week.")}</p>}
    </div>);
}
