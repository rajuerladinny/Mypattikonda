import { useQuery } from "@tanstack/react-query";
import { request } from "../../api";
import { siteUrl } from "../../ooru";
import { formatDate } from "../../util";
import { auth, ErrorLine } from "./Admin";
import { ta, taPick } from "./adminLang";

/* Every shop with an owner: how far it is, and the one thing to do next. */

type Next = "call" | "check" | "link" | "details" | "missing" | "enquiries" | "alerts" | "done";
interface Row { slug: string | null; name: string; asked_on: string | null; live: boolean; missing: ("phone" | "hours" | "photo")[]; enquiries: boolean; alerts: boolean;
  first_enquiry_on: string | null; next: Next }
interface Progress { totals: Record<"invited" | "asked" | "live" | "enquiry" | "price", number>; shops: Row[] }

const TOTALS: [keyof Progress["totals"], string][] = [["invited", "Invited"], ["asked", "Owners"], ["live", "On the site"], ["enquiry", "Got an enquiry"], ["price", "Answered the price question"]];
const NEXT: Record<Next, string> = { call: "Call them, then approve below", check: "Look at what they sent", link: "Make them a private link", details: "Ask for their phone number or hours",
  missing: "Ask them to add:", enquiries: "Ask if they want enquiries", alerts: "Help them turn on phone alerts", done: "Nothing to do" };

export function OwnerProgress() {
  const q = useQuery({ queryKey: ["admin-owner-progress"], queryFn: () => request<Progress>("/admin/owner-progress", auth) });
  const d = q.data;
  const day = (iso: string) => formatDate(iso, taPick("en-IN", "te-IN"));
  return <section data-testid="owner-progress">
    <h2>{ta("How the shops are doing")}</h2>
    <ErrorLine error={q.error} />
    {d && <dl style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "0 0 12px" }}>{TOTALS.map(([k, label]) =>
      <div key={k} className="panel" style={{ padding: "8px 14px", display: "flex", flexDirection: "column-reverse" }}><dt className="small muted">{ta(label)}</dt><dd style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{d.totals[k]}</dd></div>)}</dl>}
    {d?.shops.length === 0 && <p className="panel panel-mist">{ta("No shop has an owner yet. Start in Invite owners.")} <a href="?tab=Invite+owners">{ta("Invite owners")}</a></p>}
    {!!d?.shops.length && <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8, maxWidth: 760 }}>{d.shops.map((s, i) => <li key={s.slug ?? i} className="panel" style={{ padding: 12 }}>
      {s.slug && s.live ? <a href={siteUrl(`/places/${s.slug}`)} target="_blank" rel="noreferrer"><strong>{s.name}</strong></a> : <strong>{s.name}</strong>}
      <div className="small muted">{[s.asked_on && `${ta("asked")} ${day(s.asked_on)}`, s.live ? ta("On the site") : ta("not on the site"), s.enquiries && ta("takes enquiries"), s.alerts && ta("phone alerts on"),
        s.first_enquiry_on && `${ta("first enquiry")} ${day(s.first_enquiry_on)}`].filter(Boolean).join(" · ")}</div>
      <div style={{ marginTop: 4 }}>{s.next === "done" ? <>✅ {ta(NEXT.done)}</> : <><strong>{ta("Next")}:</strong> {ta(NEXT[s.next])}{s.next === "missing" && ` ${s.missing.map((m) => ta(m)).join(", ")}`}
        {(s.next === "check" || s.next === "link") && <> · <a href="?tab=Shop+owners">{ta("Open")}</a></>}</>}</div>
    </li>)}</ul>}
    <p className="small muted">{ta("The price question shows a total only: owners were told we don't see who said what.")}</p>
  </section>;
}
