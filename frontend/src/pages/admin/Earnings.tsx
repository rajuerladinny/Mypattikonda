import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

/* The local editor's revenue share for this town: a statement per month (an editor sees their own),
   the rate (admins), and payouts with the UPI reference (admins). See backend app/routers/earnings.py. */

interface Row { editor_id: number; name: string; sales: number; share: number; paid: number; due: number }
interface Earnings {
  month: string; share_pct: number; max_pct: number; income: number; is_admin: boolean; rows: Row[];
  editors: { id: number; name: string }[]; payouts: { id: number; editor_id: number; amount_rupees: number; reference: string; paid_on: string }[];
}

const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(new Date());

export function EarningsAdmin() {
  const [month, setMonth] = useState(thisMonth());
  const q = useQuery({ queryKey: ["earnings", month], queryFn: () => request<Earnings>("/admin/earnings", { ...auth, params: { month } }) });
  const act = useAct([["earnings"]]);
  const [pct, setPct] = useState<string | null>(null);
  const [pay, setPay] = useState({ editor_id: "", amount_rupees: "", reference: "" });
  const d = q.data;
  if (!d) return null;
  const names = Object.fromEntries([...d.rows.map((r) => [r.editor_id, r.name]), ...d.editors.map((e) => [e.id, e.name])]);
  return (
    <section style={{ marginTop: 32 }} aria-labelledby="earn-h">
      <h2 id="earn-h">🤝 {ta("Local editor's share")}</h2>
      <p className="muted">{ta("The town's local editors earn a share of what they sell (shop plans, featured listings, offers, sponsor days, listing fees). The rate is fixed on each sale when it is recorded; sales recorded by an admin earn no share.")}</p>
      <div className="btn-row" style={{ alignItems: "end" }}>
        <div className="field" style={{ margin: 0 }}><label htmlFor="earn-m">{ta("Month")}</label>
          <input id="earn-m" className="input" type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} /></div>
        <p style={{ margin: 0 }}>{ta("Town income")}: <strong>{rs(d.income)}</strong> · {ta("Share rate now")}: <strong>{d.share_pct}%</strong></p>
      </div>

      {d.rows.length === 0 ? <p className="panel panel-mist" style={{ marginTop: 12 }}>{ta("No sales by local editors this month.")}</p> : (
        <div className="table-scroll" style={{ marginTop: 12 }}><table className="admin-table">
          <thead><tr><th>{ta("Editor")}</th><th>{ta("Sold")}</th><th>{ta("Share")}</th><th>{ta("Paid")}</th><th>{ta("Still due")}</th></tr></thead>
          <tbody>{d.rows.map((r) => (
            <tr key={r.editor_id}><td>{r.name}</td><td>{rs(r.sales)}</td><td><strong>{rs(r.share)}</strong></td><td>{rs(r.paid)}</td>
              <td>{r.due > 0 ? <strong className="text-tomato-600">{rs(r.due)}</strong> : "✅"}</td></tr>))}
          </tbody></table></div>)}

      {d.payouts.length > 0 && (
        <ul className="small" style={{ marginTop: 8 }}>{d.payouts.map((p) => (
          <li key={p.id}>{p.paid_on} · {names[p.editor_id] ?? "?"} · {rs(p.amount_rupees)} · {ta("UPI reference")} {p.reference}</li>))}</ul>)}

      {d.is_admin && (
        <div className="cards-grid grid-2" style={{ marginTop: 16 }}>
          <form className="panel form" onSubmit={(e) => { e.preventDefault(); act.mutate(async () => {
            await request("/admin/earnings/share", { ...auth, method: "PUT", body: { percent: Number(pct ?? d.share_pct) } }); setPct(null); }); }}>
            <div className="field"><label htmlFor="earn-p">{ta("Share for new sales (%)")}</label>
              <input id="earn-p" className="input" type="number" min={0} max={d.max_pct} required value={pct ?? String(d.share_pct)} onChange={(e) => setPct(e.target.value)} /></div>
            <p className="small muted" style={{ margin: 0 }}>{ta("Past sales keep the rate they were recorded with.")}</p>
            <div><button className="btn btn-secondary">{ta("Save")}</button></div>
          </form>
          <form className="panel form" onSubmit={(e) => { e.preventDefault(); act.mutate(async () => {
            await request("/admin/earnings/payouts", { ...auth, body: { editor_id: Number(pay.editor_id), month, amount_rupees: Number(pay.amount_rupees), reference: pay.reference } });
            setPay({ editor_id: "", amount_rupees: "", reference: "" }); }); }}>
            <p className="m-0 font-semibold">{ta("Record a payout")} ({month})</p>
            <div className="field"><label htmlFor="earn-e">{ta("Editor")}</label>
              <select id="earn-e" required value={pay.editor_id} onChange={(e) => {
                const due = d.rows.find((r) => String(r.editor_id) === e.target.value)?.due;
                setPay({ ...pay, editor_id: e.target.value, amount_rupees: due ? String(due) : pay.amount_rupees }); }}>
                <option value="">—</option>
                {d.rows.filter((r) => r.due > 0).map((r) => <option key={r.editor_id} value={r.editor_id}>{r.name} ({rs(r.due)})</option>)}
              </select></div>
            <div className="field"><label htmlFor="earn-a">{ta("Amount (₹)")}</label>
              <input id="earn-a" className="input" type="number" min={1} required value={pay.amount_rupees} onChange={(e) => setPay({ ...pay, amount_rupees: e.target.value })} /></div>
            <div className="field"><label htmlFor="earn-r">{ta("UPI reference")}</label>
              <input id="earn-r" className="input" required minLength={4} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></div>
            <div><button className="btn">{ta("Record payout")}</button></div>
          </form>
        </div>)}
      <ErrorLine error={act.error} />
    </section>);
}
