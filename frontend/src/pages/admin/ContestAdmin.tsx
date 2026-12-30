/* The weekly photo contest: approve photos before they are shown. Themes, voting and winners are automatic. */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, request } from "../../api";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { currentPush, phonePush, pushSupported } from "../../push";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

type Entry = { id: number; name: string; caption: string | null; src: string; votes?: number; late?: boolean; from_one_place?: number };
type Theme = { emoji: string; en: string; te: string };
interface Data { on: boolean; checked_by: string | null; on_since: string | null; number: number; theme: Theme; pending: Entry[]; approved: Entry[]; last_week: Entry[]; winners: (Entry & { theme: Theme; number: number })[] }

/** Photos waiting in the other towns, each a tap away. */
function Elsewhere() {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["contest-waiting"], queryFn: () => request<{ slug: string; name_en: string; count: number; path: string }[]>("/admin/contest/waiting", auth), refetchInterval: 120_000 });
  const rows = (q.data ?? []).filter((t) => t.slug !== town.slug);
  if (!rows.length) return null;
  return <div className="panel" data-testid="contest-elsewhere" style={{ marginBottom: 16 }}>
    <p style={{ marginTop: 0 }}><strong>{ta("Photos waiting in other towns")}</strong></p>
    <div className="btn-row">{rows.map((t) => <a key={t.slug} className="btn btn-small btn-secondary" href={t.path}>{t.name_en} · {t.count}</a>)}</div>
  </div>;
}

/** "Photos waiting" messages on this phone, for every town, while someone's photo waits for a check. */
function PhotoReminder() {
  const { lang } = useLang();
  const [on, setOn] = useState<boolean | null>(null), [note, setNote] = useState("");
  const ask = (sub: PushSubscription, want?: boolean) => {
    const { endpoint, keys } = sub.toJSON();
    return request<{ on: boolean }>("/admin/contest/reminder", { ...auth, body: { endpoint, p256dh: keys!.p256dh, auth: keys!.auth, lang, on: want } });
  };
  useEffect(() => {
    if (!pushSupported()) return;
    currentPush().then(async (sub) => setOn(sub ? (await ask(sub)).on : false)).catch(() => setOn(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the tab opens
  }, []);
  const flip = async () => {
    setNote("");
    try {
      const sub = on ? await currentPush() : await phonePush(await api.pushConfig());
      if (!sub) return setOn(false);
      if (typeof sub === "string") return setNote(ta("Notifications are blocked for this site in this phone's settings."));
      setOn((await ask(sub, !on)).on);
    } catch (e) { setNote((e as Error).message); }
  };
  return <div className="panel" data-testid="photo-reminder" style={{ marginBottom: 16 }}>
    <p style={{ marginTop: 0 }}><strong>🔔 {ta("Remind me about waiting photos")}</strong></p>
    <p className="small muted">{ta("A message on this phone at noon and 7 pm, only when a photo is waiting in any town.")}</p>
    {!pushSupported() ? <p className="small">{ta("This browser can't show notifications.")}</p>
      : <button type="button" className={`btn btn-small${on ? " btn-quiet" : ""}`} disabled={on === null} onClick={flip}>{on ? `✓ ${ta("On. Tap to stop")}` : ta("Turn on for this phone")}</button>}
    {note && <p className="small" role="alert">{note}</p>}
  </div>;
}

export function ContestAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["admin-contest"], queryFn: () => request<Data>("/admin/contest", auth) });
  const act = useAct([["admin-contest"], ["contest"], ["contest-teaser"], ["sections"]]);
  const d = q.data;
  if (!d) return <p className="muted">…</p>;
  const decide = (id: number, approve: boolean) => act.mutate(() => request(`/admin/contest/entries/${id}`, { ...auth, method: "PUT", body: { approve } }));
  const card = (e: Entry, pending: boolean) => (
    <li key={e.id} className="panel" style={{ padding: 10 }}>
      <a href={e.src} target="_blank" rel="noreferrer"><img src={e.src} alt="" style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 12 }} /></a>
      <p style={{ margin: "8px 0" }}><strong>{e.name}</strong>{e.caption && <span className="small muted"> · {e.caption}</span>}{!pending && <span className="small"> · ❤️ {e.votes}</span>}</p>
      {e.late && <p className="small">🕛 {ta("Sent last week. It can be shown, but voting has closed.")}</p>}
      {!!e.from_one_place && <p className="small">⚠️ {e.from_one_place} {ta("of these votes came from one connection (one Wi-Fi or one mobile network).")}</p>}
      <div className="btn-row">
        {pending && <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => decide(e.id, true)}>✅ {ta("Approve")}</button>}
        <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending}
          onClick={() => (pending || confirm(ta("Remove this photo and its votes?"))) && decide(e.id, false)}>{pending ? ta("Reject") : ta("Remove")}</button>
      </div>
    </li>);
  return (
    <>
      <p className="muted">{ta("A new theme every Monday, picked automatically. People send photos; approve a photo only if it fits the theme and nobody in it looks unhappy to be photographed. Votes and winners are automatic. Rejected photos are deleted.")}</p>
      <div className="panel" style={{ marginBottom: 16 }}>
        <p style={{ marginTop: 0 }}><strong>{d.on ? `✅ ${ta("Shown on the site")}` : `⏸️ ${ta("Not shown yet")}`}</strong>
          {d.on && <span className="small muted"> · {d.checked_by} ({d.on_since}) · <a href="/photo-contest" target="_blank" rel="noreferrer">/photo-contest ↗</a></span>}</p>
        <p className="small">{d.theme.emoji} {d.theme.en} · {d.theme.te} ({ta("this week")})</p>
        {isAdmin && (d.on
          ? <button type="button" className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request("/admin/contest", { ...auth, method: "PUT", body: { on: false } }))}>{ta("Hide it")}</button>
          : <button type="button" className="btn btn-small" onClick={() => act.mutate(() => request("/admin/contest", { ...auth, method: "PUT", body: { on: true } }))}>{ta("Switch it on")}</button>)}
        <ErrorLine error={act.error} />
      </div>
      {isAdmin && <><PhotoReminder /><Elsewhere /></>}
      <h3>{ta("Waiting for a check")} <span className="small muted">({d.pending.length})</span></h3>
      {d.pending.length === 0 ? <p className="muted small">{ta("Nothing waiting.")}</p>
        : <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>{d.pending.map((e) => card(e, true))}</ul>}
      <h3>{ta("Shown this week")} <span className="small muted">({d.approved.length})</span></h3>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>{d.approved.map((e) => card(e, false))}</ul>
      {d.last_week.length > 0 && <><h3>{ta("Shown last week")} <span className="small muted">({d.last_week.length})</span></h3>
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>{d.last_week.map((e) => card(e, false))}</ul></>}
      {d.winners.length > 0 && <><h3>🏆 {ta("Recent winners")}</h3>
        <ul>{d.winners.map((w) => <li key={w.id}>{ta("Week")} {w.number} · {w.theme.emoji} {w.theme.en}: <strong>{w.name}</strong> (❤️ {w.votes})</li>)}</ul></>}
    </>);
}
