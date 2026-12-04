/* Advertise in several towns (admins only). A banner ad or morning-card sponsor is copied into other towns;
   each town keeps its own copy, so visitors still see only their town's content. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { useOoru } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface AdminTown { slug: string; name_en: string; status: string }
interface CopyResult { added: { town: string; status: string }[]; skipped: { town: string; reason: string }[] }
interface Campaign {
  campaign: string; kind: "ad" | "sponsor"; name: string; starts_on: string; ends_on: string; views: number; clicks: number;
  towns: { slug: string; name_en: string; town_status: string; id: number; status: string; views: number; clicks: number }[];
}

const useAdminTowns = () => useQuery({ queryKey: ["admin-locations"], queryFn: () => request<AdminTown[]>("/admin/locations", auth) });

/** "Show in other towns" under one banner or sponsor of the current town. */
export function CopyToTowns({ kind, id }: { kind: "ad" | "sponsor"; id: number }) {
  const { town } = useOoru();
  const towns = useAdminTowns();
  const act = useAct([kind === "ad" ? ["admin-ads"] : ["admin-sponsors"], ["admin-campaigns"], ["admin-income"]]);
  const [picked, setPicked] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [result, setResult] = useState<CopyResult | null>(null);
  const others = (towns.data ?? []).filter((t) => t.slug !== town.slug);
  const name = (slug: string) => others.find((t) => t.slug === slug)?.name_en ?? slug;
  return (
    <details className="mt-2">
      <summary className="small">🏘️ {ta("Show in other towns")}</summary>
      <div className="btn-row mt-2">{others.map((t) => (
        <label key={t.slug} className="check small"><input type="checkbox" checked={picked.includes(t.slug)}
          onChange={() => setPicked((p) => (p.includes(t.slug) ? p.filter((x) => x !== t.slug) : [...p, t.slug]))} />
          {" "}{t.name_en}{t.status !== "published" && ` (${ta("Draft")})`}</label>))}</div>
      <div className="btn-row">
        <input className="input" style={{ width: 150 }} type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)}
          placeholder={ta("Extra paid (₹)")} aria-label={ta("Extra amount received for the other towns (₹)")} />
        <input className="input" style={{ width: 150 }} value={reference} onChange={(e) => setReference(e.target.value)}
          placeholder={ta("UPI reference")} aria-label={ta("UPI reference")} />
        <button type="button" className="btn btn-small" disabled={picked.length === 0 || act.isPending} onClick={() => act.mutate(
          () => request<CopyResult>("/admin/campaigns", { ...auth, body: { kind, id, towns: picked, amount_rupees: Number(amount) || null, reference: reference || null } })
            .then((r) => { setResult(r); setPicked([]); setAmount(""); setReference(""); }))}>
          {ta("Copy")}{picked.length > 0 && ` (${picked.length})`}</button>
      </div>
      <p className="small muted m-0">{ta("Each town gets its own copy with the same dates and status, and its own view and click counts. A payment entered here is recorded in this town.")}</p>
      <ErrorLine error={act.error} />
      {result && <ul className="small" role="status">
        {result.added.map((a) => <li key={a.town}>✅ {name(a.town)}: {a.status === "published" ? ta("Live") : ta("Draft")}</li>)}
        {result.skipped.map((s) => <li key={s.town}>⚠️ {name(s.town)}: {s.reason}</li>)}</ul>}
    </details>
  );
}

/** A private link for the advertiser: views and clicks per town and month. Making a new one stops the old. */
export function ReportLink({ id }: { id: number }) {
  const act = useAct([]);
  const [link, setLink] = useState("");
  return (
    <div className="mt-2">
      <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => act.mutate(
        () => request<{ link: string }>(`/admin/ads/${id}/report-link`, { ...auth, method: "POST" }).then((r) => setLink(r.link)))}>
        📊 {ta("Report link for the advertiser")}</button>
      {link && <div className="small" role="status"><input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label={ta("Report link")} />
        <span className="muted">{ta("Send this to the advertiser on WhatsApp. It is shown only once; an older link stops working.")}</span></div>}
      <ErrorLine error={act.error} />
    </div>
  );
}

/** Every campaign that runs in more than one town, with a switch for all its copies. */
export function CampaignsOverview() {
  const q = useQuery({ queryKey: ["admin-campaigns"], queryFn: () => request<Campaign[]>("/admin/campaigns", auth) });
  const act = useAct([["admin-campaigns"], ["admin-ads"], ["admin-sponsors"]]);
  const set = (c: Campaign, value: string) => act.mutate(() => request(`/admin/campaigns/${c.campaign}/status/${value}`, { ...auth, method: "POST" }));
  return (
    <section style={{ marginTop: 40 }}>
      <h2>📣 {ta("Advertisers in several towns")}</h2>
      <p className="muted">{ta("To start one, open a banner (Ads tab) or a morning card sponsor (Income tab) in its first town and use “Show in other towns”.")}</p>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="muted">{ta("None yet.")}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">{q.data?.map((c) => (
        <li key={c.campaign} className="rounded-3xl border border-clay bg-white p-4 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><strong>{c.name}</strong> <span className="small muted">· {c.kind === "ad" ? ta("Banner ad") : ta("Morning card sponsor")} · {c.starts_on} → {c.ends_on}
              {c.kind === "ad" && <> · {ta("Views")} {c.views} · {ta("Clicks")} {c.clicks}</>}</span></div>
            <div className="btn-row">
              <button className="btn btn-small" onClick={() => set(c, "published")}>{ta("Show in all")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => set(c, "draft")}>{ta("Pause in all")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Stop this advertiser in every town?")) && set(c, "archived")}>{ta("Stop in all")}</button>
            </div>
          </div>
          <ul className="small m-0 mt-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">{c.towns.map((t) => (
            <li key={t.id}>{t.status === "published" ? "🟢" : t.status === "draft" ? "⏸️" : "⏹️"} {t.name_en}
              {c.kind === "ad" && <span className="muted"> ({t.views}/{t.clicks})</span>}</li>))}</ul>
        </li>))}</ul>
    </section>
  );
}
