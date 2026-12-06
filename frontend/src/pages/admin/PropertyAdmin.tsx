/* Editor → Property: listings hidden after reports (or moved from the old rental board), the dealer
   plan for brokers and layout builders, and every live listing. Listings need no approval; editors only
   step in when something is reported. Layout banners are ads: Ads tab, placement "Property". */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import type { Prices } from "../Business";
import { inr, kindOf, type Listing } from "../../components/propertyKit";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Dealer { id: number; name: string; firm: string | null; phone: string; is_builder: boolean; plan_until: string; on_plan: boolean; max_listings: number; active: number; url?: string | null }

export function PropertyAdmin() {
  const q = useQuery({ queryKey: ["admin-property"], queryFn: () => request<Listing[]>("/admin/property", auth) });
  const act = useAct([["admin-property"], ["property"], ["property-summary"]]);
  const rows = q.data ?? [];
  const hidden = rows.filter((p) => p.status === "draft");
  const live = rows.filter((p) => p.status === "published");
  const row = (p: Listing, hiddenRow: boolean) => (
    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-white px-4 py-3">
      <span>
        <span className="tag">{kindOf(p.kind).icon} {p.deal === "rent" ? ta("Rent") : ta("Sale")}</span> <a href={`/property/${p.id}`} target="_blank" rel="noreferrer"><strong>{p.title}</strong></a>
        <span className="small muted"> · {inr(p.price_rupees)} · {p.contact_name} {p.contact_phone} · 👀 {p.views} · 📞 {p.calls} · {p.reference}{p.resolved_at ? ` · ${ta("done")}` : ""}</span>
        {p.editor_note && <span className="small" style={{ display: "block", color: "var(--tomato-700, #b33)" }}>{p.editor_note}</span>}
      </span>
      <span className="btn-row">
        {hiddenRow && <button className="btn btn-small" onClick={() => act.mutate(() => request(`/admin/property/${p.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish again")}</button>}
        <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Remove this listing from the site?")) && act.mutate(() => request(`/admin/property/${p.id}/status/archived`, { ...auth, method: "POST" }))}>{ta("Remove")}</button>
      </span>
    </li>);
  return (
    <section>
      <h2>🏡 {ta("Property")}</h2>
      <p className="muted">{ta("Listings go live at once after automatic checks (sensible price, 2 free listings per mobile number, no links, no repeats). Three reports from different people hide a listing: check it here, then publish it again or remove it. Banners for new layouts are sold as ads: Ads tab, placement \"Property (new layouts)\".")}</p>
      <ErrorLine error={act.error} />
      <h3>{ta("Hidden, waiting for you")} ({hidden.length})</h3>
      {hidden.length ? <ul className="m-0 grid list-none gap-2 p-0">{hidden.map((p) => row(p, true))}</ul> : <p className="muted">{ta("Nothing to check.")}</p>}
      <DealersAdmin />
      <h3 style={{ marginTop: 32 }}>{ta("On the site")} ({live.length})</h3>
      <ul className="m-0 grid list-none gap-2 p-0">{live.map((p) => row(p, false))}</ul>
    </section>
  );
}

function DealersAdmin() {
  const q = useQuery({ queryKey: ["admin-dealers"], queryFn: () => request<Dealer[]>("/admin/property-dealers", auth) });
  const prices = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices") }).data;
  const act = useAct([["admin-dealers"], ["admin-income"]]);
  const [f, setF] = useState({ name: "", firm: "", phone: "", is_builder: false, months: "1", max: "15", amount: "", reference: "" });
  const [link, setLink] = useState<{ who: string; url: string } | null>(null);
  const suggested = (prices?.property_dealer ?? 699) * (Number(f.months) || 1);
  const send = (r: unknown, who: string) => { const u = (r as { url?: string | null }).url; if (u) setLink({ who, url: u }); };
  return (
    <section style={{ marginTop: 32 }}>
      <h3>🤝 {ta("Dealer plan (brokers and layout builders)")}</h3>
      <p className="muted">{ta("Up to 15 listings at once with their firm's name, and one private link to post and manage them. Record the payment here once it is in the bank app; the same mobile number extends the plan.")}</p>
      <form className="form panel" style={{ maxWidth: 760 }} onSubmit={(e) => {
        e.preventDefault();
        act.mutate(async () => {
          const r = await request("/admin/property-dealers", { ...auth, body: { name: f.name, firm: f.firm || null, phone: f.phone, is_builder: f.is_builder,
            months: Number(f.months) || 1, max_listings: Number(f.max) || 15, amount_rupees: Number(f.amount || suggested) || null, reference: f.reference || null } });
          send(r, f.firm || f.name);
          return r;
        });
      }}>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="dl-n">{ta("Name")}</label><input id="dl-n" className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="dl-f">{ta("Firm (shown on listings)")}</label><input id="dl-f" className="input" value={f.firm} onChange={(e) => setF({ ...f, firm: e.target.value })} /></div>
          <div className="field"><label htmlFor="dl-p">{ta("Mobile number")}</label><input id="dl-p" className="input" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          <div className="field"><label htmlFor="dl-m">{ta("Months")}</label><input id="dl-m" className="input" type="number" min={1} max={24} value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} /></div>
          <div className="field"><label htmlFor="dl-x">{ta("Listings at once")}</label><input id="dl-x" className="input" type="number" min={1} max={200} value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></div>
          <div className="field"><label htmlFor="dl-a">{ta("Amount received (₹)")}</label><input id="dl-a" className="input" type="number" min={0} placeholder={String(suggested)} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div className="field"><label htmlFor="dl-r">{ta("UPI reference")}</label><input id="dl-r" className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></div>
          <label className="check" style={{ alignSelf: "end" }}><input type="checkbox" checked={f.is_builder} onChange={(e) => setF({ ...f, is_builder: e.target.checked })} /> {ta("Layout builder")}</label>
        </div>
        <div><button className="btn">{ta("Start or extend plan")}</button></div>
      </form>
      {link && (
        <div className="success" role="status" style={{ marginTop: 12 }}>
          <p style={{ margin: 0 }}><strong>{ta("Link for")} {link.who}</strong>: {ta("send it to them on WhatsApp. It is shown only once; an older link stops working.")}</p>
          <p style={{ wordBreak: "break-all" }}>{link.url}</p>
          <a className="btn btn-small btn-whatsapp" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Your Mana Ooru dealer page (private, don't share): ${link.url}`)}`}>WhatsApp</a>
        </div>)}
      {!!q.data?.length && (
        <ul className="m-0 mt-4 grid list-none gap-2 p-0">{q.data.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-white px-4 py-3">
            <span><strong>{d.firm || d.name}</strong> {d.is_builder ? "🏗️" : "🤝"} <span className="small muted">· {d.name} {d.phone} · {ta("until")} {d.plan_until}{d.on_plan ? "" : ` (${ta("ended")})`} · {d.active}/{d.max_listings}</span></span>
            <span className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Make a new link? The dealer's current link stops working.")) && act.mutate(async () => { const r = await request(`/admin/property-dealers/${d.id}/link`, { ...auth, method: "POST" }); send(r, d.firm || d.name); return r; })}>{ta("New link")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Stop this dealer? Their link stops working.")) && act.mutate(() => request(`/admin/property-dealers/${d.id}/stop`, { ...auth, method: "POST" }))}>{ta("Stop")}</button>
            </span>
          </li>))}</ul>)}
      <ErrorLine error={act.error} />
    </section>
  );
}
