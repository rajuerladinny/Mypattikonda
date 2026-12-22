/* Editor tools for Milestone 9 (shown in the Income tab): monthly shop plans, paid highlight requests,
   and the report of views and taps to share with sponsors and shops. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import type { Prices } from "../Business";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Plan { id: number; place: { slug: string; name_en: string }; plan: string; starts_on: string; ends_on: string; offers_per_month: number; monthly_rupees: number; status: string }

export function PlansAdmin() {
  const q = useQuery({ queryKey: ["admin-plans"], queryFn: () => request<Plan[]>("/admin/plans", auth) });
  const prices = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices") }).data;
  const act = useAct([["admin-plans"], ["admin-income"], ["admin-featured"], ["places"], ["admin-plan-asks"], ["admin-today"]]);
  const [f, setF] = useState({ place_slug: "", plan: "plus", months: "1", amount: "", reference: "" });
  const monthly = prices ? (f.plan === "premium" ? prices.plan_premium : prices.plan_plus) : 0;
  const suggested = monthly * (Number(f.months) || 1);
  return (
    <section style={{ marginTop: 40 }}>
      <h2>📦 {ta("Monthly shop plans")}</h2>
      <p className="muted">{ta("Plus: featured listing and 2 offers a month. Premium: featured, 4 offers a month and one morning card sponsor day each month (add that day under Morning card sponsors). Offers within the plan need no payment; the Offers tab marks them \"In plan\".")}</p>
      <form className="form panel" style={{ maxWidth: 760 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/plans", { ...auth, body: {
        place_slug: f.place_slug.trim(), plan: f.plan, months: Number(f.months) || 1, amount_rupees: Number(f.amount || suggested) || null, reference: f.reference || null } })); }}>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="pl-s">{ta("Listing address (slug)")}</label><input id="pl-s" className="input" required value={f.place_slug} onChange={(e) => setF({ ...f, place_slug: e.target.value })} /></div>
          <div className="field"><label htmlFor="pl-p">{ta("Plan")}</label><select id="pl-p" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}>
            <option value="plus">Plus{prices && ` (₹${prices.plan_plus}/${ta("month")})`}</option><option value="premium">Premium{prices && ` (₹${prices.plan_premium}/${ta("month")})`}</option></select></div>
          <div className="field"><label htmlFor="pl-m">{ta("Months")}</label><input id="pl-m" className="input" type="number" min={1} max={24} value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} /></div>
          <div className="field"><label htmlFor="pl-a">{ta("Amount received (₹)")}</label><input id="pl-a" className="input" type="number" min={0} placeholder={String(suggested || "")} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div className="field"><label htmlFor="pl-r">{ta("UPI reference")}</label><input id="pl-r" className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></div>
        </div>
        <ErrorLine error={act.error} />
        <div><button className="btn">{ta("Start plan")}</button></div>
      </form>
      {q.data && q.data.length > 0 && (
        <ul className="m-0 mt-4 grid list-none gap-2 p-0">{q.data.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-white px-4 py-3">
            <span><strong>{p.place.name_en}</strong> · {p.plan === "premium" ? "Premium" : "Plus"} <span className="small muted">· {p.starts_on} → {p.ends_on} · ₹{p.monthly_rupees}/{ta("month")} · {p.status}</span></span>
            {p.status === "published" && <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Stop this plan?")) && act.mutate(() => request(`/admin/plans/${p.id}/stop`, { ...auth, method: "POST" }))}>{ta("Stop")}</button>}
          </li>))}</ul>
      )}
    </section>
  );
}

interface PlanAsk { id: number; want: "plus" | "premium" | "stop"; months: number; asked_at: string; place: { slug: string; name_en: string; phone: string | null } }

/** What owners asked for on their private page. Starting or stopping the plan below closes the request. */
export function PlanAsks() {
  const q = useQuery({ queryKey: ["admin-plan-asks"], queryFn: () => request<PlanAsk[]>("/admin/plan-asks", auth) });
  const act = useAct([["admin-plan-asks"], ["admin-today"]]);
  if (!q.data?.length) return null;
  return (
    <section style={{ marginTop: 40 }} data-testid="plan-asks">
      <h2>☎️ {ta("Shop owners to call about a plan")}</h2>
      <p className="muted">{ta("Call first. Start or stop the plan below; the request then closes by itself.")}</p>
      <ErrorLine error={act.error} />
      <ul className="m-0 grid list-none gap-2 p-0">{q.data.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-white px-4 py-3">
          <span><strong>{a.place.name_en}</strong> · {a.want === "stop" ? ta("wants to stop the plan") : `${a.want === "premium" ? "Premium" : "Plus"}, ${a.months} ${ta("months")}`} <span className="small muted">· {a.place.slug}</span></span>
          <span className="btn-row">{a.place.phone && <a className="btn btn-small" href={`tel:${a.place.phone.replace(/\s/g, "")}`}>📞 {a.place.phone}</a>}
            <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/plan-asks/${a.id}`, { ...auth, method: "DELETE" }))}>{ta("Close without a change")}</button></span>
        </li>))}</ul>
    </section>
  );
}

interface Trial { owners: number; answers: number; enough: boolean; needed: number; tiers: { rupees: number; shops: number }[] }

/** What owners said they would pay each month. Totals only. */
export function PriceTrial() {
  const t = useQuery({ queryKey: ["admin-price-trial"], queryFn: () => request<Trial>("/admin/price-trial", auth) }).data;
  if (!t) return null;
  return (
    <section style={{ marginTop: 40 }} data-testid="price-trial-totals">
      <h2>🧮 {ta("What owners would pay each month")}</h2>
      <p className="muted">{ta("Asked on each owner's private page. Totals only; sample listings aren't counted. Nothing at these prices is on sale.")}</p>
      <table className="table" style={{ maxWidth: 420 }}><tbody>{t.tiers.map((x) => <tr key={x.rupees}><th scope="row" className="pr-8 text-left">{x.rupees ? `₹${x.rupees}` : ta("Free only")}</th><td>{x.shops}</td></tr>)}</tbody></table>
      <p>{t.answers} / {t.owners} {ta("owners with a private link have answered.")} {!t.enough && `${ta("Too few to decide a price. Answers needed:")} ${t.needed}.`}</p>
    </section>
  );
}

interface HL { kind: "board" | "job" | "property"; id: number; reference: string; title: string; status: string; boost_ref: string | null; requested_at: string | null; boosted_until: string | null; rental?: boolean }

export function HighlightsAdmin() {
  const q = useQuery({ queryKey: ["admin-highlights"], queryFn: () => request<HL[]>("/admin/highlights", auth) });
  const prices = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices") }).data;
  const act = useAct([["admin-highlights"], ["admin-income"], ["board"], ["jobs"], ["admin-today"]]);
  if (!q.data?.length) return null;
  return (
    <section style={{ marginTop: 40 }}>
      <h2>★ {ta("Paid highlights")}</h2>
      <p className="muted">{ta("Check the UPI reference in the bank app before confirming. Board posts run 7 days, jobs 15 days. The post must also be approved on the Board or Jobs tab.")}</p>
      <ErrorLine error={act.error} />
      <ul className="m-0 grid list-none gap-2 p-0">{q.data.map((h) => (
        <li key={`${h.kind}-${h.id}`} className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${h.requested_at ? "border-turmeric-400 bg-turmeric-50" : "border-clay bg-white"}`}>
          <span><span className="tag">{h.rental ? ta("Rental") : h.kind === "property" ? ta("Property") : h.kind === "board" ? ta("Board") : ta("Job")}</span> <strong>{h.title}</strong>
            <span className="small muted"> · {h.reference} · {h.status}{h.boost_ref && ` · UPI ${h.boost_ref}`}{h.boosted_until && ` · ★ ${ta("until")} ${h.boosted_until}`}</span></span>
          <span className="btn-row">
            {h.requested_at && <button className="btn btn-small" onClick={() => act.mutate(() => request(`/admin/highlights/${h.kind}/${h.id}`, { ...auth,
              body: { days: h.kind === "job" ? 15 : 7, amount_rupees: (h.kind === "property" ? (h.rental ? prices?.highlight_rent : prices?.highlight_sale)
                : h.kind === "board" ? prices?.highlight_board : prices?.highlight_job) ?? null } }))}>{ta("Payment received: highlight")}</button>}
            <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/highlights/${h.kind}/${h.id}`, { ...auth, method: "DELETE" }))}>{h.requested_at && !h.boosted_until ? ta("Reject") : ta("Stop")}</button>
          </span>
        </li>))}</ul>
    </section>
  );
}

type Row = { id: number; name: string; views: number; clicks: number; page_views?: number; from?: string; to?: string | null };
interface Report { days: number; since: string; sponsors: Row[]; offers: Row[]; featured: Row[]; board: Row[]; job: Row[] }

export function PromoReport() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ["promo-report", days], queryFn: () => request<Report>("/admin/promo-report", { ...auth, params: { days } }) });
  const r = q.data;
  const block = (title: string, rows: Row[] | undefined, extra?: boolean) => rows && rows.length > 0 && (
    <div style={{ marginTop: 16 }}><h3 style={{ marginBottom: 8 }}>{ta(title)}</h3>
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Name")}</th>{extra && <th>{ta("Page views")}</th>}<th>{ta("Shown")}</th><th>{ta("Taps")}</th><th>{ta("Dates")}</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.id}><td>{x.name}</td>{extra && <td>{x.page_views ?? 0}</td>}<td>{x.views}</td><td>{x.clicks}</td><td className="small">{x.from ? `${x.from} → ` : ""}{x.to ?? ""}</td></tr>)}</tbody></table></div></div>);
  return (
    <section style={{ marginTop: 40 }}>
      <h2>📊 {ta("What paid placements got")}</h2>
      <p className="muted">{ta("Views and taps (call, WhatsApp, link) for each sponsor, offer, featured shop and highlighted post. Share these with businesses when they renew. Counts only: nothing about visitors is stored.")}</p>
      <div className="seg">{[7, 30, 90].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} {ta("days")}</button>)}</div>
      {r && !r.sponsors.length && !r.offers.length && !r.featured.length && !r.board.length && !r.job.length && <p className="panel panel-mist" style={{ marginTop: 12 }}>{ta("Nothing yet.")}</p>}
      {block("Morning card sponsors", r?.sponsors)}{block("Shop offers", r?.offers)}{block("Featured shops", r?.featured, true)}
      {block("Highlighted board posts", r?.board)}{block("Highlighted jobs", r?.job)}
    </section>
  );
}
