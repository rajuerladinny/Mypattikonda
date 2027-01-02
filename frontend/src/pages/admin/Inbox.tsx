/* Messages people sent with the Contact page and the forms that end there. An admin sees every town's in one list. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request, type Photo } from "../../api";
import { useLang } from "../../i18n";
import { ooruBase, useOoru } from "../../ooru";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { PhoneSwitch } from "./PhoneSwitch";

interface Town { slug: string; name_en: string; name_te?: string | null; second_lang: string }
interface Sub { town?: Town | null; photo: Photo | null; reference: string; kind: string; place_slug: string | null; message: string; reply_contact: string | null; status: string; created_at: string; public_reply?: string | null; editor_note?: string | null; possibly_listed?: { slug: string; name_en: string; name_te: string | null; status: string }[] }

/** The town's name in the editor's language, if the town has one in it. */
const townName = (t: { name_en: string; name_te?: string | null; second_lang?: string }, lang: string) => (lang === t.second_lang && t.name_te) || t.name_en;

/** What the sender sees when they look up their reference ("Phone number corrected on the listing"). */
function ReplyBox({ s, onSave }: { s: Sub; onSave: (reply: string) => void }) {
  const [v, setV] = useState(s.public_reply ?? "");
  return (
    <form className="mt-2" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <input className="input" style={{ width: "100%" }} maxLength={300} value={v} onChange={(e) => setV(e.target.value)}
        placeholder={ta("Reply shown to the sender (optional)")} aria-label={ta("Reply shown to the sender (optional)")} />
      {v !== (s.public_reply ?? "") && <button className="btn btn-quiet btn-small">{ta("Save")}</button>}
    </form>
  );
}

/** A phone number or an address on its own can be tapped; anything else is shown as they wrote it. */
function Contact({ text }: { text: string | null }) {
  const v = text?.trim();
  if (!v) return <>—</>;
  if (/^\+?[\d\s-]{10,16}$/.test(v)) return <a href={`tel:${v.replace(/[\s-]/g, "")}`}>{v}</a>;
  return /^[^\s@<>?&]+@[^\s@<>?&]+\.[a-z]{2,}$/i.test(v) ? <a href={`mailto:${v}`}>{v}</a> : <>{v}</>;
}

/** What else people sent, in any town: each opens where it is answered. Messages are in the list below. */
function AlsoWaiting() {
  const { lang } = useLang();
  const q = useQuery({ queryKey: ["messages-waiting"], queryFn: () => request<(Town & { kind: string; count: number; path: string })[]>("/admin/messages/waiting", auth), refetchInterval: 120_000 });
  const rows = (q.data ?? []).filter((r) => r.kind !== "messages");
  const label: Record<string, string> = { feedback: ta("Feedback"), claims: ta("\"This is my shop\""), shops: ta("Shops sent by owners"), plans: ta("Plans asked for"), delete: ta("Delete requests"), editors: ta("Offers to be an editor") };
  if (!rows.length) return null;
  return <div className="panel" data-testid="also-waiting" style={{ marginBottom: 16 }}>
    <p style={{ marginTop: 0 }}><strong>{ta("Also waiting for you")}</strong></p>
    <div className="btn-row">{rows.map((r) => <a key={r.slug + r.kind} className="btn btn-small btn-secondary" href={r.path}>{townName(r, lang)} · {label[r.kind] ?? r.kind} · {r.count}</a>)}</div>
  </div>;
}

export function Inbox({ isAdmin }: { isAdmin: boolean }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const [all, setAll] = useState(isAdmin);
  const kind: Record<string, string> = { other: ta("Message"), new_listing: ta("New place"), correction: ta("Correction"), photo: ta("Photo") };
  const [filter, setFilter] = useState("new");
  const q = useQuery({ queryKey: ["admin-subs", filter, all], refetchInterval: 120_000,
    queryFn: () => request<Sub[]>("/admin/submissions", { ...auth, params: { status_filter: filter || undefined, everywhere: all ? "true" : undefined } }) });
  const act = useAct([["admin-subs"], ["messages-waiting"]]);
  // A message is answered in its own town, whichever town the editor has open.
  const save = (s: Sub, body: object) => act.mutate(() => request(`/admin/submissions/${s.reference}`, { ...auth, method: "PATCH", body, headers: s.town ? { "X-Location": s.town.slug } : undefined }));
  const setStatus = (s: Sub, status: string) => save(s, { status, editor_note: s.editor_note });
  const listing = (s: Sub, slug: string, text: string) => <a href={`${ooruBase(s.town?.slug)}/shops/${slug}`}>{text}</a>;
  return (
    <>
      <p className="muted">{ta("Submissions never change a listing. Edit and publish the listing separately after checking.")}</p>
      {isAdmin && <PhoneSwitch path="/admin/messages/alerts" testid="message-alerts" title={ta("Tell this phone when someone writes")}
        help={ta("A message within about 15 minutes, from any town, 7 am to 9 pm. It names the town only, not the sender or what they wrote.")} />}
      {isAdmin && <AlsoWaiting />}
      {isAdmin && <label className="check" style={{ maxWidth: 360, marginBottom: 8 }}><span style={{ minWidth: 56 }}>{ta("From")}</span>
        <select value={all ? "all" : "here"} onChange={(e) => setAll(e.target.value === "all")}>
          <option value="all">{ta("All towns")}</option><option value="here">{townName(town, lang)}</option>
        </select>
      </label>}
      <label className="check" style={{ maxWidth: 360, marginBottom: 8 }}><span style={{ minWidth: 56 }}>{ta("Show")}</span>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="new">{ta("New")}</option><option value="in_review">{ta("In review")}</option><option value="resolved">{ta("Resolved")}</option><option value="rejected">{ta("Rejected")}</option><option value="">{ta("All")}</option>
        </select>
      </label>
      <ErrorLine error={act.error} />
      <ul style={{ listStyle: "none", padding: 0, margin: "16px 0", display: "grid", gap: 12 }}>
        {q.data?.map((s) => (
          <li key={s.reference} className="panel" data-testid="message" data-ref={s.reference}>
            <p className="small" style={{ margin: 0, display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "center" }}>
              {s.town && <strong className="tag" data-testid="sub-town">{townName(s.town, lang)}</strong>}
              <strong>{kind[s.kind] ?? s.kind}</strong><span className="muted">{new Date(s.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} · {s.reference}</span>
            </p>
            {s.photo && <a href={s.photo.src} target="_blank" rel="noreferrer"><img src={s.photo.variants[0]?.url ?? s.photo.src} alt="Contributed photo" width={120} style={{ borderRadius: 8, marginTop: 8 }} /></a>}
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "10px 0" }}>{s.message}</p>
            {s.place_slug && <p className="small">{ta("Listing")}: {listing(s, s.place_slug, s.place_slug)}</p>}
            {!!s.possibly_listed?.length && (
              <div className="small" role="note" style={{ margin: "8px 0", padding: "6px 8px", borderRadius: 8, background: "#fff4e0", color: "#8a5300" }}>
                ⚠️ {ta("Already listed? This message names:")}{" "}
                {s.possibly_listed.map((p, i) => <span key={p.slug}>{i > 0 && ", "}{listing(s, p.slug, p.name_en + (p.name_te ? ` (${p.name_te})` : ""))}{p.status !== "published" && ` · ${ta("draft")}`}</span>)}
              </div>)}
            {s.photo && <p className="small muted">Photo #{s.photo.id}: confirm permission and publish it in Photos &amp; slides.</p>}
            <p style={{ margin: "8px 0", overflowWrap: "anywhere" }}><span className="small muted">{ta("Reply to")}: </span><Contact text={s.reply_contact} /></p>
            <ReplyBox s={s} onSave={(reply) => save(s, { status: s.status, editor_note: s.editor_note, public_reply: reply })} />
            <div className="btn-row mt-2">
              {s.status !== "in_review" && <button className="btn btn-small btn-quiet" onClick={() => setStatus(s, "in_review")}>{ta("Review")}</button>}
              {s.status !== "resolved" && <button className="btn btn-small btn-quiet" onClick={() => setStatus(s, "resolved")}>{ta("Resolve")}</button>}
              {s.status !== "rejected" && <button className="btn btn-small btn-quiet" onClick={() => setStatus(s, "rejected")}>{ta("Reject")}</button>}
            </div>
          </li>
        ))}
      </ul>
      {q.data?.length === 0 && <p>{ta("Nothing here.")}</p>}
    </>
  );
}
