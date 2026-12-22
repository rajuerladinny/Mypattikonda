/* Mana Ooru phase 3 (admins only): add a town, check it's ready, publish it, and see money per town.
   Editors fill in a draft town by opening it (its address, or "Change town" in the header) and using the
   usual tabs; everything they add belongs to that town. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { CampaignsOverview } from "./Campaigns";
import { CityCheck } from "./CityCheck";
import { logoUrl } from "../../components/Logo";

interface Health { visitors: number; returning_pct: number | null; alert_phones: number; drafts: number; stale: number; shares?: number; channel_taps?: number; income_month?: number; missed_searches: { query: string; searches: number }[] }
interface Check { key: string; ok: boolean; label_en: string; have: number; tab: string }
interface Town {
  slug: string; name_en: string; name_te: string; district: string; district_te: string | null; state: string;
  latitude: number; longitude: number; mandi_market: string; mandi_district: string | null; kind: "town" | "city";
  second_lang: "te" | "kn"; status: "draft" | "published"; sort_order: number;
  is_default: boolean; known_market: boolean; city_list: boolean; address: string; readiness: Check[]; health?: Health;
  logo: { motif: string; colour: string; custom: boolean; v: string };
}
interface Motif { motif: string; label: string; why: string }
interface Income { month: string; towns: { slug: string; name_en: string; status: string; this_month: number; last_month: number }[]; total_this_month: number; total_last_month: number }

const EMPTY = { slug: "", name_en: "", name_te: "", district: "Kurnool", district_te: "కర్నూలు", state: "Andhra Pradesh",
  latitude: "", longitude: "", mandi_market: "", mandi_district: "Kurnool", kind: "town", second_lang: "te", sort_order: "0" };
type Form = typeof EMPTY;

function body(f: Form, withSlug: boolean) {
  return { ...(withSlug ? { slug: f.slug.trim().toLowerCase() } : {}), name_en: f.name_en.trim(), name_te: f.name_te.trim(),
    district: f.district.trim(), district_te: f.district_te.trim() || null, state: f.state.trim(),
    latitude: Number(f.latitude), longitude: Number(f.longitude), mandi_market: f.mandi_market.trim(),
    mandi_district: f.mandi_district.trim() || null, kind: f.kind, second_lang: f.second_lang, sort_order: Number(f.sort_order) || 0 };
}

function TownForm({ initial, isNew, onDone }: { initial: Form; isNew: boolean; onDone: () => void }) {
  const [f, setF] = useState(initial);
  const act = useAct([["admin-locations"], ["ooru-list"]]);
  const field = (k: keyof Form, label: string, extra: Record<string, unknown> = {}) => (
    <div className="field"><label htmlFor={`loc-${k}`}>{ta(label)}</label>
      <input id={`loc-${k}`} className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></div>);
  return (
    <form className="form panel" style={{ maxWidth: 760 }} onSubmit={(e) => {
      e.preventDefault();
      act.mutate(() => (isNew ? request("/admin/locations", { ...auth, body: body(f, true) })
        : request(`/admin/locations/${f.slug}`, { ...auth, method: "PUT", body: body(f, false) })), { onSuccess: onDone });
    }}>
      <div className="cards-grid grid-2">
        {isNew && field("slug", "Address (e.g. adoni)", { required: true, pattern: "[a-z][a-z0-9-]{1,39}", placeholder: "adoni" })}
        {field("name_en", "Name in English", { required: true })}
        <div className="field"><label htmlFor="loc-second_lang">{ta("Town's own language")}</label>
          <select id="loc-second_lang" value={f.second_lang} onChange={(e) => setF({ ...f, second_lang: e.target.value })}>
            <option value="te">తెలుగు (Telugu)</option><option value="kn">ಕನ್ನಡ (Kannada)</option></select></div>
        {field("name_te", "Name in the town's language", { required: true, lang: f.second_lang })}
        {field("district", "District", { required: true })}
        {field("district_te", "District in the town's language", { lang: f.second_lang })}
        <div className="field"><label htmlFor="loc-kind">{ta("Town or city")}</label>
          <select id="loc-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            <option value="town">{ta("Town (with nearby villages)")}</option><option value="city">{ta("City (with areas)")}</option></select></div>
        {field("state", "State", { required: true })}
        {field("latitude", "Latitude of the town centre", { required: true, type: "number", step: "0.0001", min: 6, max: 37.5 })}
        {field("longitude", "Longitude of the town centre", { required: true, type: "number", step: "0.0001", min: 68, max: 97.5 })}
        {field("mandi_market", "Market name in the price data", { required: true, placeholder: "Adoni" })}
        {field("mandi_district", "District in the price data (Agmarknet)", { placeholder: "Kurnool" })}
        {field("sort_order", "Order in the town list", { type: "number", min: 0, max: 1000 })}
      </div>
      <p className="small muted">{ta("Take the centre from a map (long-press the main bus stand or market in Google Maps). It is used for the weather and distances. The address can't be changed later.")}</p>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn" disabled={act.isPending}>{isNew ? ta("Add town as a draft") : ta("Save")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}

/** A city whose check isn't finished is refused with the reasons; the admin can still insist. */
async function publish(slug: string) {
  const go = (params?: { anyway: string }) => request(`/admin/locations/${slug}/status/published`, { ...auth, method: "POST", params });
  try { await go(); } catch (e) {
    if (!(e instanceof ApiError && e.status === 409 && confirm(`${e.message}\n\n${ta("Publish anyway?")}`))) throw e;
    await go({ anyway: "true" });
  }
}

export function OoruAdmin() {
  const q = useQuery({ queryKey: ["admin-locations"], queryFn: () => request<Town[]>("/admin/locations", auth) });
  const money = useQuery({ queryKey: ["admin-locations-income"], queryFn: () => request<Income>("/admin/locations/income", auth) });
  const act = useAct([["admin-locations"], ["ooru-list"]]);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section>
      <h2>🏘️ {ta("Mana Ooru towns")}</h2>
      <p className="muted">{ta("Each town has its own address, content, editors and settings. A new town starts as a draft: editors can open it and fill it in, but visitors and search engines don't see it until you publish it. Add its editors from the Users tab while you are in that town.")}</p>
      {editing === "" ? <TownForm initial={EMPTY} isNew onDone={() => setEditing(null)} />
        : <button className="btn" onClick={() => setEditing("")}>+ {ta("Add a town")}</button>}
      <ErrorLine error={act.error} />
      <ul className="m-0 mt-6 grid list-none gap-4 p-0">
        {q.data?.map((t) => {
          const ready = t.readiness.filter((c) => c.ok).length;
          return (
            <li key={t.slug} className="rounded-3xl border border-clay bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <img src={logoUrl(t.slug, t.logo.v)} width={48} height={48} alt="" />
                  <div>
                  <h3 className="m-0 text-xl">{t.name_en} <span lang="te" className="font-te text-base text-ink-2">{t.name_te}</span></h3>
                  <p className="small muted m-0">{t.kind === "city" ? ta("City") : ta("Town")} · {t.second_lang === "kn" ? "ಕನ್ನಡ" : "తెలుగు"} · {t.district} · {t.state} · <a href={t.address} target="_blank" rel="noreferrer">{t.address}</a> · {ta("market")}: {t.mandi_market}
                    {!t.known_market && <> ({ta("no automatic prices for this market yet")})</>}</p>
                  <LogoPicker t={t} />
                  </div>
                </div>
                <span className={`tag ${t.status === "published" ? "" : "!bg-turmeric-50 !text-ink"}`}>{t.status === "published" ? ta("Live") : ta("Draft")}</span>
              </div>
              {t.health && (
                <div className="mt-4 rounded-2xl bg-sand p-3 text-sm">
                  <p className="m-0 font-semibold">📈 {ta("Last 7 days")}</p>
                  <p className="m-0">👥 {t.health.visitors} {ta("visitors")}{t.health.returning_pct != null && <> · 🔁 {t.health.returning_pct}% {ta("came back")}</>} · 🔔 {t.health.alert_phones} {ta("phones with alerts")} · 💰 ₹{(t.health.income_month ?? 0).toLocaleString("en-IN")} {ta("income this month")} · 📤 {t.health.shares ?? 0} {ta("cards shared")}{(t.health.channel_taps ?? 0) > 0 && <> · 📢 {t.health.channel_taps} {ta("taps on the WhatsApp channel")}</>}</p>
                  <p className="m-0">
                    {t.health.drafts > 0 ? <a href={`${t.address}admin?tab=Listings`}>📝 {t.health.drafts} {ta("drafts to check")}</a> : <>📝 0 {ta("drafts to check")}</>}
                    {" · "}{t.health.stale > 0 ? <a href={`${t.address}admin?tab=Re-check`}>⏳ {t.health.stale} {ta("listings not checked for a year")}</a> : <>⏳ 0 {ta("listings not checked for a year")}</>}</p>
                  {t.health.missed_searches.length > 0 && (
                    <p className="m-0">🔍 {ta("Searched for, not found")}: {t.health.missed_searches.map((m) => `${m.query} (${m.searches})`).join(", ")}</p>)}
                  <p className="m-0"><a href={`${t.address}admin?tab=Stats`}>📈 {ta("How it is doing")} →</a></p>
                </div>)}
              <p className="mb-2 mt-4 font-semibold">{ta("Ready for launch")}: {ready}/{t.readiness.length}</p>
              <ul className="m-0 grid list-none gap-1 p-0 text-sm sm:grid-cols-2">
                {t.readiness.map((c) => <li key={c.key}>{c.ok ? "✅" : "⬜"} {ta(c.label_en)} <span className="muted">({c.have})</span>
                  {/* Opens this town's editor on the tab where the item is filled in. */}
                  {!c.ok && <> · <a href={`${t.address}admin?tab=${encodeURIComponent(c.tab)}`}>{ta("Fill in")} →</a></>}</li>)}
              </ul>
              {t.city_list && <CityCheck slug={t.slug} address={t.address} draft={t.status === "draft"} />}
              <div className="btn-row mt-4">
                <button className="btn btn-quiet btn-small" onClick={() => setEditing(editing === t.slug ? null : t.slug)}>{ta("Edit")}</button>
                {!t.is_default && (t.status === "draft"
                  ? <button className="btn btn-small" onClick={() => (ready === t.readiness.length || confirm(ta("Some launch items are still missing. Publish anyway?")))
                      && act.mutate(() => publish(t.slug))}>{ta("Publish")}</button>
                  : <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Hide this town from visitors?"))
                      && act.mutate(() => request(`/admin/locations/${t.slug}/status/draft`, { ...auth, method: "POST" }))}>{ta("Back to draft")}</button>)}
              </div>
              {editing === t.slug && <div className="mt-4"><TownForm isNew={false} onDone={() => setEditing(null)} initial={{
                slug: t.slug, name_en: t.name_en, name_te: t.name_te, district: t.district, district_te: t.district_te ?? "", state: t.state,
                latitude: String(t.latitude), longitude: String(t.longitude), mandi_market: t.mandi_market,
                mandi_district: t.mandi_district ?? "", kind: t.kind, second_lang: t.second_lang, sort_order: String(t.sort_order) }} /></div>}
            </li>
          );
        })}
      </ul>
      {money.data && (
        <section style={{ marginTop: 40 }}>
          <h2>💰 {ta("Income by town")} · {money.data.month}</h2>
          <div className="table-scroll"><table className="admin-table">
            <thead><tr><th>{ta("Town")}</th><th>{ta("This month")}</th><th>{ta("Last month")}</th></tr></thead>
            <tbody>
              {money.data.towns.map((t) => <tr key={t.slug}><td>{t.name_en}{t.status !== "published" && ` (${ta("Draft")})`}</td><td>₹{t.this_month}</td><td>₹{t.last_month}</td></tr>)}
              <tr><td><strong>{ta("All towns")}</strong></td><td><strong>₹{money.data.total_this_month}</strong></td><td><strong>₹{money.data.total_last_month}</strong></td></tr>
            </tbody></table></div>
          <p className="small muted">{ta("Each town's Income tab shows its own payments in detail.")}</p>
        </section>
      )}
      <VolunteerOffers />
      <CampaignsOverview />
      <AirSetting />
    </section>
  );
}

/** Air quality from CPCB stations (via data.gov.in): off until an admin has compared it with CPCB's own site. */
function AirSetting() {
  const q = useQuery({ queryKey: ["admin-air"], queryFn: () => request<{ enabled: boolean; key_set: boolean }>("/admin/settings/air-quality", auth) });
  const act = useAct([["admin-air"], ["air"]]);
  if (!q.data) return null;
  return (
    <section className="panel" style={{ marginTop: 40, maxWidth: 760 }}>
      <h2 style={{ marginTop: 0 }}>🌬️ {ta("Air quality on the weather page")}</h2>
      <p className="small muted">{ta("Shows the National Air Quality Index from the nearest pollution-board station (CPCB, via data.gov.in), only in towns with a station within 25 km. Before turning it on, open the weather page of a city and compare the number with the same station on CPCB's own site (airquality.cpcb.gov.in).")}</p>
      {!q.data.key_set && <p className="small">{ta("Needs DATA_GOV_API_KEY on the server (the same key as market prices).")}</p>}
      <label className="check"><input type="checkbox" checked={q.data.enabled} disabled={!q.data.key_set || act.isPending}
        onChange={(e) => act.mutate(() => request("/admin/settings/air-quality", { ...auth, method: "PUT", body: { enabled: e.target.checked } }))} />
        {" "}<strong>{ta("Show air quality")}</strong></label>
      <ErrorLine error={act.error} />
    </section>
  );
}

/** Choose the town's emblem (picture and colour). It is used for the header, browser tab, phone app
 *  icon, alerts and the WhatsApp share picture. */
function LogoPicker({ t }: { t: Town }) {
  const [open, setOpen] = useState(false);
  const [motif, setMotif] = useState(t.logo.motif);
  const [colour, setColour] = useState(t.logo.colour);
  const motifs = useQuery({ queryKey: ["logo-motifs"], enabled: open, staleTime: Infinity, queryFn: () => request<Motif[]>("/admin/logo-motifs", auth) });
  const act = useAct([["admin-locations"], ["ooru"], ["ooru-list"]]);
  if (!open) return <button type="button" className="btn btn-quiet btn-small mt-2" onClick={() => setOpen(true)}>🎨 {ta("Logo")}</button>;
  const why = motifs.data?.find((m) => m.motif === motif)?.why;
  return (
    <div className="panel mt-2" style={{ maxWidth: 520 }}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="field" style={{ margin: 0 }}><label htmlFor={`lg-m-${t.slug}`}>{ta("Picture")}</label>
          <select id={`lg-m-${t.slug}`} value={motif} onChange={(e) => setMotif(e.target.value)}>
            {motifs.data?.map((m) => <option key={m.motif} value={m.motif}>{ta(m.label)}</option>)}</select></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor={`lg-c-${t.slug}`}>{ta("Colour")}</label>
          <input id={`lg-c-${t.slug}`} type="color" value={colour} onChange={(e) => setColour(e.target.value.toUpperCase())} style={{ width: 56, height: 40 }} /></div>
        {/^#[0-9A-F]{6}$/i.test(colour) && <img src={`/api/brand-preview.svg?${new URLSearchParams({ motif, colour, name: t.name_en })}`} width={64} height={64} alt={ta("Preview")} />}
      </div>
      {why && <p className="small muted" style={{ margin: "8px 0" }}>{ta(why)}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => act.mutate(() => request(`/admin/locations/${t.slug}/logo`, { ...auth, method: "PUT", body: { motif, colour } }), { onSuccess: () => setOpen(false) })}>{ta("Save")}</button>
        {t.logo.custom && <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => act.mutate(() => request(`/admin/locations/${t.slug}/logo`, { ...auth, method: "PUT" }), { onSuccess: () => setOpen(false) })}>{ta("Back to the built-in logo")}</button>}
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{ta("Cancel")}</button>
      </div>
      <ErrorLine error={act.error} />
    </div>
  );
}

interface Offer { id: number; town: string; town_name: string; address: string; name: string; phone: string; email: string | null; languages: string[]; hours: string; about: string; status: "new" | "contacted" | "accepted" | "declined"; on: string }

/** "Become your town's editor" offers from every town: call, then add the person from the Users tab in that town. */
export function VolunteerOffers() {
  const q = useQuery({ queryKey: ["admin-volunteers"], queryFn: () => request<Offer[]>("/admin/volunteers", auth) });
  const act = useAct([["admin-volunteers"]]);
  const set = (o: Offer, status: Offer["status"]) => act.mutate(() => request(`/admin/volunteers/${o.town}/${o.id}`, { ...auth, body: { status } }));
  return (
    <section style={{ marginTop: 40 }}>
      <h2>✍️ {ta("People offering to be a town's editor")}</h2>
      <p className="muted">{ta("From the Become your town's editor page. Call them; if it fits, open their town and add them from the Users tab. Closed offers are deleted after 180 days.")}</p>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="muted">{ta("No offers yet.")}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">
        {q.data?.map((o) => (
          <li key={`${o.town}-${o.id}`} className="rounded-2xl border border-clay bg-white p-4">
            <p className="m-0"><strong>{o.name}</strong> · {o.town_name} · <a href={`tel:+91${o.phone}`}>{o.phone}</a>{o.email && <> · <a href={`mailto:${o.email}`}>{o.email}</a></>}</p>
            <p className="small muted m-0">{o.on} · {o.languages.join(", ")} · {o.hours} {ta("hours a week")} · <span className="tag">{ta(o.status)}</span></p>
            <p className="m-0 mt-2" style={{ whiteSpace: "pre-wrap" }}>{o.about}</p>
            <div className="btn-row mt-2">
              {o.status === "new" && <button className="btn btn-small btn-quiet" onClick={() => set(o, "contacted")}>{ta("Called")}</button>}
              {o.status !== "accepted" && <a className="btn btn-small" href={`${o.address}admin?tab=Users`} onClick={() => set(o, "accepted")}>{ta("Accept and add as editor")}</a>}
              {o.status !== "declined" && <button className="btn btn-small btn-quiet" onClick={() => set(o, "declined")}>{ta("Not now")}</button>}
            </div>
          </li>))}
      </ul>
    </section>
  );
}
