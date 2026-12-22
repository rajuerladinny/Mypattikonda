/* Editor tabs for Milestone 3 (first income): shop offers, and Income (totals, payments, morning card
   sponsors, featured listings, prices). */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import type { Offer, Prices } from "../Business";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { HighlightsAdmin, PlanAsks, PlansAdmin, PriceTrial, PromoReport } from "./GrowthAdmin";
import { TownScope } from "./TownScope";
import { EarningsAdmin } from "./Earnings";
import { CopyToTowns } from "./Campaigns";

const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const plusDays = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/* ---------- offers ---------- */

interface AdminOffer extends Offer { in_plan?: boolean; status: string; payment_ref: string | null; editor_note: string | null; created_at: string }

export function OffersAdmin() {
  const [filter, setFilter] = useState("draft");
  const q = useQuery({ queryKey: ["admin-offers", filter], queryFn: () => request<AdminOffer[]>("/admin/offers", { ...auth, params: { status_filter: filter || undefined } }) });
  const prices = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices") });
  const act = useAct([["admin-offers"], ["offers"], ["admin-today"], ["live"], ["admin-income"], ["sections"]]);
  const [amount, setAmount] = useState<Record<number, string>>({});
  const [adding, setAdding] = useState(false);
  return (
    <>
      <p className="muted">{ta("Shops send offers from their private shop link. Check the payment in the bank app (the UPI reference is shown), then Publish: the amount is added to Income. Don't publish misleading offers (\"100% free\"), or offers for alcohol, tobacco or gambling.")}</p>
      <div className="btn-row" style={{ marginBottom: 12 }}>
        <div className="seg">
          {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
        </div>
        <button type="button" className="btn btn-secondary btn-small" onClick={() => setAdding(!adding)}>＋ {ta("Add an offer for a shop")}</button>
      </div>
      {adding && <NewOffer onDone={() => setAdding(false)} />}
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Offer")}</th><th>{ta("Dates")}</th><th>{ta("Payment")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((o) => (
          <tr key={o.id}>
            <td><strong>{o.place.name_en}</strong><div>{o.title}</div>{o.title_te && <div className="small" lang="te">{o.title_te}</div>}
              {o.details && <div className="small muted">{o.details}</div>}</td>
            <td className="small">{o.starts_on} → {o.ends_on}</td>
            <td className="small">{o.in_plan ? <span className="tag tag-ok">{ta("In plan")}</span> : o.payment_ref ?? "—"}</td>
            <td>{o.status}</td>
            <td><div className="btn-row" style={{ alignItems: "center" }}>
              {o.status !== "published" && <>
                <input className="input" style={{ width: 90, minHeight: 36 }} aria-label={ta("Amount received (₹)")} placeholder="₹"
                  value={amount[o.id] ?? String(prices.data?.offer_week ?? "")} onChange={(e) => setAmount({ ...amount, [o.id]: e.target.value })} />
                <button className="btn btn-small" onClick={() => act.mutate(() => request(`/admin/offers/${o.id}/publish`, { ...auth, body: { amount_rupees: Number(amount[o.id] ?? prices.data?.offer_week ?? 0) || null } }))}>{ta("Publish")}</button>
              </>}
              {o.status !== "archived" && <button className="btn btn-quiet btn-small" onClick={() => {
                const note = prompt(ta("Note for the shop (optional), e.g. why it wasn't published")) ?? undefined;
                act.mutate(() => request(`/admin/offers/${o.id}/archive`, { ...auth, body: { note: note || null } }));
              }}>{o.status === "published" ? ta("End now") : ta("Don't publish")}</button>}
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}

function NewOffer({ onDone }: { onDone: () => void }) {
  const act = useAct([["admin-offers"]]);
  const [f, setF] = useState({ place_slug: "", title: "", title_te: "", details: "", starts_on: today(), ends_on: plusDays(today(), 6) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="form panel" style={{ maxWidth: 640, marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); act.mutate(async () => {
      await request("/admin/offers", { ...auth, body: { ...f, title_te: f.title_te || null, details: f.details || null } }); onDone(); }); }}>
      <div className="field"><label htmlFor="no-s">{ta("Listing address (slug)")}</label><input id="no-s" className="input" required value={f.place_slug} onChange={set("place_slug")} placeholder="sri-lakshmi-stores" /></div>
      <div className="field"><label htmlFor="no-t">{ta("Offer (English)")}</label><input id="no-t" className="input" required minLength={5} maxLength={120} value={f.title} onChange={set("title")} /></div>
      <div className="field"><label htmlFor="no-te">{ta("Offer (Telugu)")}</label><input id="no-te" className="input" maxLength={160} value={f.title_te} onChange={set("title_te")} /></div>
      <div className="field"><label htmlFor="no-d">{ta("Details")}</label><input id="no-d" className="input" maxLength={500} value={f.details} onChange={set("details")} /></div>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="no-a">{ta("Starts")}</label><input id="no-a" className="input" type="date" value={f.starts_on} onChange={set("starts_on")} /></div>
        <div className="field"><label htmlFor="no-b">{ta("Ends")}</label><input id="no-b" className="input" type="date" value={f.ends_on} onChange={set("ends_on")} /></div>
      </div>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn">{ta("Save as waiting")}</button><button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}

/* ---------- income ---------- */

interface Income {
  months: { month: string; total: number; by_kind: Record<string, number> }[];
  payments: { id: number; kind: string; amount_rupees: number; payer: string; reference: string | null; note: string | null; received_on: string }[];
  hosting_cost: number; covers_hosting: boolean;
}
const KINDS: [string, string][] = [["offer", "Shop offer"], ["sponsor", "Morning card sponsor"], ["featured", "Featured listing"], ["wish", "Wish highlight"],
  ["listing", "Shop listing"], ["ad", "Banner ad"], ["plan", "Monthly plan"], ["highlight", "Post highlight"], ["other", "Other"]];
const kindLabel = (k: string) => ta(KINDS.find(([x]) => x === k)?.[1] ?? k);

export function IncomeAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["admin-income"], queryFn: () => request<Income>("/admin/income", auth) });
  const act = useAct([["admin-income"]]);
  const [f, setF] = useState({ kind: "wish", amount_rupees: "", payer: "", reference: "", note: "" });
  const d = q.data;
  const now = d?.months[0];
  const max = Math.max(1, ...(d?.months.map((m) => m.total) ?? [1]), d?.hosting_cost ?? 0);
  return (
    <>
      {d && now && (
        <section className="cards-grid grid-2" style={{ marginBottom: 24 }}>
          <div className="panel">
            <p className="muted" style={{ margin: 0 }}>{ta("This month")}</p>
            <p className="font-display text-5xl font-extrabold text-leaf-700" style={{ margin: "4px 0" }}>{rs(now.total)}</p>
            <p style={{ margin: 0 }}>{now.total >= d.hosting_cost ? `✅ ${ta("Hosting is paid for this month")} (${rs(d.hosting_cost)})`
              : `${ta("Still needed for hosting")}: ${rs(d.hosting_cost - now.total)}`}</p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-sand" role="img" aria-label={`${Math.min(100, Math.round(now.total / d.hosting_cost * 100))}%`}>
              <div className="h-full rounded-full bg-gradient-to-r from-turmeric-400 to-leaf-600" style={{ width: `${Math.min(100, now.total / d.hosting_cost * 100)}%` }} />
            </div>
            <ul className="m-0 mt-4 list-none p-0 small">{Object.entries(now.by_kind).map(([k, v]) => <li key={k}>{kindLabel(k)}: <strong>{rs(v)}</strong></li>)}</ul>
          </div>
          <div className="panel">
            <p className="muted" style={{ marginTop: 0 }}>{ta("Last 6 months")}</p>
            <ul className="m-0 grid list-none gap-2 p-0">
              {[...d.months].reverse().map((m) => (
                <li key={m.month} className="grid grid-cols-[64px_1fr_80px] items-center gap-2 text-sm">
                  <span className="text-ink-2">{m.month}</span>
                  <span className="h-3 rounded-full bg-sand"><span className="block h-full rounded-full bg-leaf-600" style={{ width: `${m.total / max * 100}%` }} /></span>
                  <strong className="text-right">{rs(m.total)}</strong>
                </li>))}
            </ul>
          </div>
        </section>
      )}

      <h2>{ta("Record a payment")}</h2>
      <p className="muted">{ta("Offers, sponsors, featured listings and shop listing fees (confirmed on the listing) are recorded automatically. Record anything else here (wish highlights, banner ads).")}</p>
      <form className="form" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); act.mutate(async () => {
        await request("/admin/payments", { ...auth, body: { ...f, amount_rupees: Number(f.amount_rupees), reference: f.reference || null, note: f.note || null } });
        setF({ ...f, amount_rupees: "", payer: "", reference: "", note: "" }); }); }}>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="pay-k">{ta("For")}</label>
            <select id="pay-k" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map(([k, l]) => <option key={k} value={k}>{ta(l)}</option>)}</select></div>
          <div className="field"><label htmlFor="pay-a">{ta("Amount (₹)")}</label><input id="pay-a" className="input" type="number" min={1} required value={f.amount_rupees} onChange={(e) => setF({ ...f, amount_rupees: e.target.value })} /></div>
          <div className="field"><label htmlFor="pay-p">{ta("Paid by")}</label><input id="pay-p" className="input" required minLength={2} value={f.payer} onChange={(e) => setF({ ...f, payer: e.target.value })} /></div>
          <div className="field"><label htmlFor="pay-r">{ta("UPI reference")}</label><input id="pay-r" className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="pay-n">{ta("Note")}</label><input id="pay-n" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <ErrorLine error={act.error} />
        <div><button className="btn">{ta("Record payment")}</button></div>
      </form>

      {d && d.payments.length > 0 && (
        <div className="table-scroll" style={{ marginTop: 16 }}><table className="admin-table"><thead><tr><th>{ta("Date")}</th><th>{ta("For")}</th><th>{ta("Paid by")}</th><th>{ta("Amount")}</th><th>{ta("UPI reference")}</th><th /></tr></thead>
          <tbody>{d.payments.map((p) => (
            <tr key={p.id}><td>{p.received_on}</td><td>{kindLabel(p.kind)}{p.note && <div className="small muted">{p.note}</div>}</td><td>{p.payer}</td><td><strong>{rs(p.amount_rupees)}</strong></td><td className="small">{p.reference ?? "—"}</td>
              <td>{isAdmin && <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this payment record?")) && act.mutate(() => request(`/admin/payments/${p.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>}</td></tr>))}
          </tbody></table></div>
      )}

      <EarningsAdmin />
      <HighlightsAdmin />
      <PlanAsks />
      <PlansAdmin />
      <PriceTrial />
      <SponsorsAdmin isAdmin={isAdmin} />
      <FeaturedAdmin />
      <PromoReport />
      {isAdmin && <PricesAdmin />}
    </>
  );
}

interface Sponsor { id: number; sponsor_name: string; sponsor_name_te: string | null; tagline: string | null; place_slug: string | null; starts_on: string; ends_on: string; status: string }

function SponsorsAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["admin-sponsors"], queryFn: () => request<Sponsor[]>("/admin/sponsors", auth) });
  const prices = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices") });
  const act = useAct([["admin-sponsors"], ["admin-income"], ["today"]]);
  const [f, setF] = useState({ sponsor_name: "", sponsor_name_te: "", tagline: "", tagline_te: "", place_slug: "", starts_on: today(), days: "7", amount: "", reference: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const days = Number(f.days) || 1;
  const suggested = prices.data ? (days >= 7 ? Math.round(prices.data.sponsor_week * days / 7) : prices.data.sponsor_day * days) : 0;
  return (
    <section style={{ marginTop: 40 }}>
      <h2>☀️ {ta("Morning card sponsors")}</h2>
      <p className="muted">{ta("One sponsor at a time. Their name appears at the bottom of the morning card that people forward every day, and on the card page with a link to their shop.")}</p>
      <form className="form panel" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/sponsors", { ...auth, body: {
        sponsor_name: f.sponsor_name, sponsor_name_te: f.sponsor_name_te || null, tagline: f.tagline || null, tagline_te: f.tagline_te || null,
        place_slug: f.place_slug || null, starts_on: f.starts_on, ends_on: plusDays(f.starts_on, days - 1),
        amount_rupees: Number(f.amount || suggested) || null, reference: f.reference || null } })); }}>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="sp-n">{ta("Sponsor name (English)")}</label><input id="sp-n" className="input" required minLength={2} maxLength={80} value={f.sponsor_name} onChange={set("sponsor_name")} /></div>
          <div className="field"><label htmlFor="sp-nt">{ta("Sponsor name (Telugu)")}</label><input id="sp-nt" className="input" maxLength={120} value={f.sponsor_name_te} onChange={set("sponsor_name_te")} /></div>
          <div className="field"><label htmlFor="sp-t">{ta("Short line (English)")}</label><input id="sp-t" className="input" maxLength={80} value={f.tagline} onChange={set("tagline")} placeholder="Gold and silver since 1985" /></div>
          <div className="field"><label htmlFor="sp-tt">{ta("Short line (Telugu)")}</label><input id="sp-tt" className="input" maxLength={120} value={f.tagline_te} onChange={set("tagline_te")} /></div>
          <div className="field"><label htmlFor="sp-s">{ta("Their listing (slug, optional)")}</label><input id="sp-s" className="input" value={f.place_slug} onChange={set("place_slug")} /></div>
          <div className="field"><label htmlFor="sp-d">{ta("From")}</label><input id="sp-d" className="input" type="date" value={f.starts_on} onChange={set("starts_on")} /></div>
          <div className="field"><label htmlFor="sp-days">{ta("Number of days")}</label><input id="sp-days" className="input" type="number" min={1} max={60} value={f.days} onChange={set("days")} /></div>
          <div className="field"><label htmlFor="sp-a">{ta("Amount received (₹)")}</label><input id="sp-a" className="input" type="number" min={0} value={f.amount} placeholder={String(suggested || "")} onChange={set("amount")} /></div>
          <div className="field"><label htmlFor="sp-r">{ta("UPI reference")}</label><input id="sp-r" className="input" value={f.reference} onChange={set("reference")} /></div>
        </div>
        <ErrorLine error={act.error} />
        <div><button className="btn">{ta("Add sponsor")}</button></div>
      </form>
      {q.data && q.data.length > 0 && (
        <ul className="m-0 mt-4 grid list-none gap-2 p-0">{q.data.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-white px-4 py-3">
            <span><strong>{s.sponsor_name}</strong>{s.tagline && ` · ${s.tagline}`} <span className="small muted">· {s.starts_on} → {s.ends_on} · {s.status}</span></span>
            {s.status === "published" && <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/sponsors/${s.id}/archive`, { ...auth, method: "POST" }))}>{ta("Stop")}</button>}
            {isAdmin && s.status !== "archived" && <div className="w-full"><CopyToTowns kind="sponsor" id={s.id} /></div>}
          </li>))}</ul>
      )}
    </section>
  );
}

function FeaturedAdmin() {
  const q = useQuery({ queryKey: ["admin-featured"], queryFn: () => request<{ slug: string; name_en: string; featured_until: string }[]>("/admin/featured", auth) });
  const prices = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices") });
  const act = useAct([["admin-featured"], ["admin-income"], ["places"]]);
  const [f, setF] = useState({ slug: "", months: "12", amount: "", reference: "" });
  const suggested = prices.data ? Math.round(prices.data.featured_year * (Number(f.months) || 12) / 12) : 0;
  return (
    <section style={{ marginTop: 40 }}>
      <h2>⭐ {ta("Featured listings")}</h2>
      <p className="muted">{ta("Featured shops appear first in Shop Listings, marked \"Sponsored\". Featuring a shop that is already featured adds the months on.")}</p>
      <form className="form panel" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request(`/admin/places/${encodeURIComponent(f.slug.trim())}/feature`, { ...auth, body: {
        months: Number(f.months) || 12, amount_rupees: Number(f.amount || suggested) || null, reference: f.reference || null } })); }}>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="ft-s">{ta("Listing address (slug)")}</label><input id="ft-s" className="input" required value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></div>
          <div className="field"><label htmlFor="ft-m">{ta("Months")}</label><input id="ft-m" className="input" type="number" min={1} max={24} value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} /></div>
          <div className="field"><label htmlFor="ft-a">{ta("Amount received (₹)")}</label><input id="ft-a" className="input" type="number" min={0} placeholder={String(suggested || "")} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div className="field"><label htmlFor="ft-r">{ta("UPI reference")}</label><input id="ft-r" className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></div>
        </div>
        <ErrorLine error={act.error} />
        <div><button className="btn">{ta("Feature this listing")}</button></div>
      </form>
      {q.data && q.data.length > 0 && (
        <ul className="m-0 mt-4 grid list-none gap-2 p-0">{q.data.map((p) => (
          <li key={p.slug} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-white px-4 py-3">
            <span>★ <strong>{p.name_en}</strong> <span className="small muted">· {ta("until")} {p.featured_until}</span></span>
            <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Stop featuring this listing?")) && act.mutate(() => request(`/admin/places/${p.slug}/feature`, { ...auth, method: "DELETE" }))}>{ta("Stop")}</button>
          </li>))}</ul>
      )}
    </section>
  );
}

function PricesAdmin() {
  const q = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices & { town_own_prices?: boolean }>("/site/prices") });
  const act = useAct([["site-prices"]]);
  const [f, setF] = useState<Record<string, string> | null>(null);
  const [scope, setScope] = useState<"all" | "town">("all");
  const v = f ?? (q.data ? { offer_week: String(q.data.offer_week), sponsor_day: String(q.data.sponsor_day), sponsor_week: String(q.data.sponsor_week), featured_year: String(q.data.featured_year),
    plan_plus: String(q.data.plan_plus), plan_premium: String(q.data.plan_premium), highlight_board: String(q.data.highlight_board), highlight_job: String(q.data.highlight_job) } : null);
  if (!v) return null;
  const rows: [string, string][] = [["offer_week", "Shop offer (per week)"], ["sponsor_day", "Morning card sponsor (per day)"], ["sponsor_week", "Morning card sponsor (per week)"], ["featured_year", "Featured listing (per year)"],
    ["plan_plus", "Plus plan (per month)"], ["plan_premium", "Premium plan (per month)"], ["highlight_board", "Board post highlight (7 days)"], ["highlight_job", "Job highlight (15 days)"]];
  return (
    <section style={{ marginTop: 40, maxWidth: 720 }}>
      <h2>{ta("Prices")}</h2>
      <p className="muted">{ta("Shown on the public \"Grow your business\" page and the offer form. The UPI ID for payments is set under Users → Paid highlights for wishes.")}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/site/prices", { ...auth, method: "PUT", params: { scope }, body: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x) || 0])) })); }}>
        <div className="cards-grid grid-2">{rows.map(([k, l]) => (
          <div key={k} className="field"><label htmlFor={`pr-${k}`}>{ta(l)} (₹)</label><input id={`pr-${k}`} className="input" type="number" min={0} value={v[k]} onChange={(e) => setF({ ...v, [k]: e.target.value })} /></div>))}
        </div>
        <TownScope id="pr-scope" scope={scope} setScope={setScope} townOwn={!!q.data?.town_own_prices}
          onReset={() => act.mutate(() => request("/admin/site/prices/town", { ...auth, method: "DELETE" }).then(() => setF(null)))} />
        <ErrorLine error={act.error} />
        {act.isSuccess && <p className="success">{ta("Saved.")}</p>}
        <div><button className="btn">{ta("Save prices")}</button></div>
      </form>
    </section>
  );
}
