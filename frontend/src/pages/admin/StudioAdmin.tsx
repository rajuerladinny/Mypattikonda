/* Our own offer, "A website or app for your shop" (/get-a-website): the one place to fill in the email
   and WhatsApp number people use to ask. Until one of them is filled in, nothing on the site links to it. */
import { useEffect, useState } from "react";
import { type StudioInfo, useStudio } from "../../components/studio";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

export function StudioAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useStudio();
  const act = useAct([["studio"], ["sections"]]);
  const [v, setV] = useState({ name: "", email: "", whatsapp: "" });
  useEffect(() => { if (q.data) setV({ name: q.data.name, email: q.data.email ?? "", whatsapp: q.data.whatsapp ?? "" }); }, [q.data]);
  if (!q.data) return null;
  const d: StudioInfo = q.data;
  return (
    <div className="panel" style={{ marginBottom: 20 }}>
      <h3 style={{ marginTop: 0 }}>💻 {ta("Our ad: a website or app for your shop")}</h3>
      <p className="small muted">{d.ready ? `✅ ${ta("Shown on the site")}` : `⏸️ ${ta("Hidden until an email or WhatsApp number is filled in")}`} · <a href="/get-a-website" target="_blank" rel="noreferrer">/get-a-website ↗</a></p>
      {isAdmin ? (
        <form className="form" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/studio", { ...auth, method: "PUT", body: { name: v.name || undefined, email: v.email || null, whatsapp: v.whatsapp || null } })); }}>
          <div className="field"><label htmlFor="st-name">{ta("Name shown on the ad")}</label>
            <input id="st-name" className="input" value={v.name} maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} data-no-script="1" /></div>
          <div className="field"><label htmlFor="st-email">{ta("Email for enquiries (shown publicly)")}</label>
            <input id="st-email" className="input" type="email" placeholder="you@example.com" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} data-no-script="1" /></div>
          <div className="field"><label htmlFor="st-wa">{ta("WhatsApp number for enquiries (shown publicly)")}</label>
            <input id="st-wa" className="input" inputMode="tel" placeholder="+91 98765 43210" value={v.whatsapp} onChange={(e) => setV({ ...v, whatsapp: e.target.value })} data-no-script="1" /></div>
          <button className="btn btn-small" disabled={act.isPending}>{ta("Save")}</button>
          <ErrorLine error={act.error} />
        </form>
      ) : <p className="small muted">{ta("Only an admin can change these.")}</p>}
    </div>);
}
