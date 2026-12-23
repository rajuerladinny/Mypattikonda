import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { ooruSlug, siteUrl, useOoru } from "../../ooru";
import { telHref } from "../../util";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

/* People who asked for their shop's page. The editor calls, writes down what the owner says, and approves: the page is
   on the site at once, and the owner gets the private link by WhatsApp. */

interface Claim {
  id: number; place: { slug: string | null; name_en: string; status: string | null; has_owner_link: boolean };
  on_map: { category: string; locality: string | null; lat: number | null; lon: number | null } | null;
  name: string; role: string; phone: string; note: string | null; status: string; editor_note: string | null; created_at: string;
}
interface MadeLink { name: string; url: string; phone?: string; live?: boolean }
type Town = { name_en: string; name_te: string };

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The message that carries the owner's private link: the town's language first, then English. */
export function ownerLinkText(l: MadeLink, town: Town): string {
  const kannada = ooruSlug() === "bengaluru";
  const local = kannada
    ? `ನಮಸ್ಕಾರ! "ನಮ್ಮ ಊರು" ${town.name_te} ಸೈಟ್‌ನಲ್ಲಿ ${l.name}: ${l.live ? "ನಿಮ್ಮ ಪುಟ ಈಗ ಸೈಟ್‌ನಲ್ಲಿದೆ. ಫೋಟೋ ಸೇರಿಸಲು ಅಥವಾ ವಿವರ ಬದಲಿಸಲು" : "ಫೋನ್ ಸಂಖ್ಯೆ, ಸಮಯ ಮತ್ತು ಫೋಟೋ ಸೇರಿಸಲು"} ಕೆಳಗಿನ ಲಿಂಕ್ ತೆರೆಯಿರಿ. ಇದು ನಿಮಗೆ ಮಾತ್ರ: ಯಾರಿಗೂ ಕಳುಹಿಸಬೇಡಿ.`
    : `నమస్కారం! "మన ఊరు" ${town.name_te} సైట్‌లో ${l.name}: ${l.live ? "మీ పేజీ ఇప్పుడు సైట్‌లో ఉంది. ఫోటోలు చేర్చడానికి, వివరాలు మార్చడానికి" : "ఫోన్ నంబర్, సమయాలు, ఫోటో చేర్చడానికి"} కింది లింక్ తెరవండి. ఇది మీకు మాత్రమే: ఎవరికీ పంపకండి.`;
  const english = `Hello! ${l.name} on Mana Ooru, the ${town.name_en} town guide: ${l.live ? "your page is now on the site. To add photos or change details" : "to add your phone number, timings and a photo"}, open the link below. It is only for you: please don't pass it on.`;
  return `${local}\n\n${english}\n\n${l.url}`;
}

export function OwnerLinkBox({ link }: { link: MadeLink }) {
  const { town } = useOoru();
  const [copied, setCopied] = useState(false);
  const to = link.phone ? link.phone.replace(/\D/g, "").slice(-10) : "";
  return <div className="panel panel-mist" style={{ margin: "12px 0" }} data-testid="owner-link" role="status">
    {link.live && <p style={{ marginTop: 0 }}><strong>{link.name}: {ta("now on the site")}</strong></p>}
    <p className="small" style={{ marginTop: 0 }}>{ta("Owner link for")} {link.name}{link.phone && ` (${link.phone})`}. {ta("Send it only to the owner. It is shown once.")}</p>
    <div className="btn-row">
      <a className="btn btn-whatsapp" target="_blank" rel="noopener noreferrer"
        href={`https://wa.me/${to ? "91" + to : ""}?text=${encodeURIComponent(ownerLinkText(link, town))}`}>{ta("Send the link by WhatsApp")}</a>
      <button type="button" className="btn btn-quiet" onClick={() => void navigator.clipboard?.writeText(link.url).then(() => setCopied(true))}>{copied ? ta("Copied") : ta("Copy")}</button>
    </div>
    <input className="input" style={{ marginTop: 12 }} readOnly aria-label={`${ta("Owner link for")} ${link.name}`} value={link.url} onFocus={(e) => e.target.select()} />
  </div>;
}

/** What the owner said on the call. Anything left empty can be added later from the owner's own page. */
function Approve({ c, onMade, onClose }: { c: Claim; onMade: (l: MadeLink) => void; onClose: () => void }) {
  const act = useAct([["admin-claims"], ["admin-owner-progress"], ["admin-pilot"], ["admin-today"], ["admin-places"], ["places"], ["place"], ["map-place"]]);
  const [phone, setPhone] = useState("");
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");
  const [off, setOff] = useState("");
  const hidden = c.place.status !== "published";
  const some = !!(phone.trim() || (opens && closes));
  const approve = () => act.mutate(async () => {
    if (!!opens !== !!closes) throw new Error(ta("Write both the opening and the closing time, or leave both empty."));
    const days = off === "" ? "Daily" : DAYS.filter((_, i) => i !== Number(off)).join(",");
    const r = await request<{ owner_url: string; live: boolean }>(`/admin/claims/${c.id}`, { ...auth, method: "POST",
      body: { approve: true, phone: phone.trim() || null, opening_hours: opens ? `${days} ${opens}-${closes}` : null } });
    onMade({ name: c.place.name_en, url: r.owner_url, phone: c.phone, live: r.live && hidden });
  });
  const id = (k: string) => `cl-${k}-${c.id}`;
  return <form className="form" style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 16 }} onSubmit={(e) => { e.preventDefault(); approve(); }}>
    <p style={{ margin: 0 }}><strong>{ta("Ask on the call, and write what they say")}</strong></p>
    <div className="field"><label htmlFor={id("phone")}>{ta("Phone number customers can see")}</label>
      <input id={id("phone")} type="tel" className="input" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
      {phone !== c.phone && <button type="button" className="linkish small" onClick={() => setPhone(c.phone)}>{ta("They agree to show this number:")} {c.phone}</button>}</div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
      <div className="field" style={{ flex: "1 1 120px", margin: 0 }}><label htmlFor={id("opens")}>{ta("Opens at")}</label><input id={id("opens")} type="time" className="input" value={opens} onChange={(e) => setOpens(e.target.value)} /></div>
      <div className="field" style={{ flex: "1 1 120px", margin: 0 }}><label htmlFor={id("closes")}>{ta("Closes at")}</label><input id={id("closes")} type="time" className="input" value={closes} onChange={(e) => setCloses(e.target.value)} /></div>
      <div className="field" style={{ flex: "1 1 140px", margin: 0 }}><label htmlFor={id("off")}>{ta("Weekly holiday")}</label>
        <select id={id("off")} className="input" value={off} onChange={(e) => setOff(e.target.value)}><option value="">{ta("None")}</option>{DAYS.map((d, i) => <option key={d} value={i}>{ta(d)}</option>)}</select></div>
    </div>
    {hidden && <p className="small muted" style={{ margin: 0 }}>{some ? ta("The page goes on the site now. The owner can add photos and more from the private link.")
      : ta("With nothing written, the page stays hidden until the owner sends details and you approve them.")}</p>}
    <ErrorLine error={act.error} />
    <div className="btn-row">
      <button className="btn" disabled={act.isPending}>{hidden && some ? ta("Approve and put it on the site") : ta("Approve and make the link")}</button>
      <button type="button" className="btn btn-quiet" onClick={onClose}>{ta("Cancel")}</button>
    </div>
  </form>;
}

export function Claims() {
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected">("pending");
  const [link, setLink] = useState<MadeLink | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const q = useQuery({ queryKey: ["admin-claims", filter], queryFn: () => request<Claim[]>("/admin/claims", { ...auth, params: { status: filter } }) });
  const act = useAct([["admin-claims"], ["admin-owner-progress"], ["admin-pilot"], ["admin-today"]]);
  const reject = (c: Claim) => {
    const note = prompt(ta("Why? (only editors see this)"));
    if (note !== null) act.mutate(() => request(`/admin/claims/${c.id}`, { ...auth, method: "POST", body: { approve: false, note: note || null } }));
  };
  const again = (c: Claim) => confirm(ta("Make a new link? The old one stops working.")) && act.mutate(async () => {
    const r = await request<{ url: string }>(`/admin/places/${encodeURIComponent(c.place.slug!)}/owner-link`, { ...auth, method: "POST" });
    setLink({ name: c.place.name_en, url: r.url, phone: c.phone });
  });
  return <div data-testid="owner-claims">
    <p className="muted">{ta("Call the person first. Check they really run the business (visit, shop board, or a bill in the business name). Approving makes a private owner link, shown once. Any older owner link stops working.")}</p>
    <div className="seg" style={{ marginBottom: 12 }}>
      {([["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"]] as const).map(([k, l]) =>
        <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setOpen(null); }}>{ta(l)}</button>)}
    </div>
    <ErrorLine error={act.error} />
    {link && <OwnerLinkBox key={link.url} link={link} />}
    {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
    <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12, maxWidth: 760 }}>{q.data?.map((c) => <li key={c.id} className="panel" style={{ padding: 16 }} data-testid="claim">
      {c.place.slug && c.place.status === "published" ? <a href={siteUrl(`/places/${c.place.slug}`)} target="_blank" rel="noreferrer"><strong>{c.place.name_en}</strong></a> : <strong>{c.place.name_en}</strong>}
      {c.on_map && <div className="small muted">{c.on_map.category}{c.on_map.locality && ` · ${c.on_map.locality}`}{c.on_map.lat !== null && <> · <a target="_blank" rel="noreferrer"
        href={`https://www.openstreetmap.org/?mlat=${c.on_map.lat}&mlon=${c.on_map.lon}#map=18/${c.on_map.lat}/${c.on_map.lon}`}>{ta("Map")}</a></>}</div>}
      <p style={{ margin: "8px 0" }}><a className="btn btn-small btn-quiet" href={telHref(c.phone)}>📞 {c.phone}</a>{" "}
        <span>{c.name} · {ta(c.role)}</span> <span className="small muted">· {fmt(c.created_at)}</span></p>
      {c.note && <p className="small" style={{ whiteSpace: "pre-wrap" }}>{c.note}</p>}
      {c.editor_note && <p className="small muted">{c.editor_note}</p>}
      {c.status === "approved" && c.place.status === "draft" && <p className="small notice">{ta("Not on the site yet: the owner has to send details, and you approve them in Shop owners.")}</p>}
      {c.status === "pending" && c.place.has_owner_link && <p className="small muted">{ta("Already has an owner link")}</p>}
      {c.status === "pending" && open !== c.id && <div className="btn-row">
        <button type="button" className="btn btn-small" onClick={() => setOpen(c.id)}>{ta("I called: approve")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => reject(c)}>{ta("Reject")}</button></div>}
      {c.status === "pending" && open === c.id && <Approve c={c} onClose={() => setOpen(null)} onMade={(l) => { setOpen(null); setLink(l); }} />}
      {c.status === "approved" && c.place.slug && <button type="button" className="btn btn-quiet btn-small" onClick={() => again(c)}>{ta("Lost the link? Make a new one")}</button>}
    </li>)}</ul>
  </div>;
}
