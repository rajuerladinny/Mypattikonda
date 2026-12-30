import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";

/* Local tournaments (cricket, kabaddi, volleyball…): fixtures, live scores and results. Editors
   create tournaments; the organiser updates scores from the ground with a private link. */

export interface Match {
  id: number; team_a: string; team_b: string; starts_at: string | null; stage: string | null;
  score_a: string | null; score_b: string | null; result: string | null; status: "upcoming" | "live" | "finished" | "abandoned";
}
export interface Tournament {
  slug: string; name: string; name_te: string | null; sport: string; place: string | null; organiser: string | null;
  starts_on: string | null; ends_on: string | null; notes: string | null; matches: Match[];
}

export const SPORTS: Record<string, { icon: string; en: string; te: string }> = {
  cricket: { icon: "🏏", en: "Cricket", te: "క్రికెట్" },
  kabaddi: { icon: "🤼", en: "Kabaddi", te: "కబడ్డీ" },
  volleyball: { icon: "🏐", en: "Volleyball", te: "వాలీబాల్" },
  "kho-kho": { icon: "🏃", en: "Kho-kho", te: "ఖో-ఖో" },
  other: { icon: "🏅", en: "Sports", te: "క్రీడలు" },
};
const STATUS: Record<Match["status"], [string, string]> = {
  upcoming: ["Upcoming", "రాబోయే"], live: ["LIVE", "లైవ్"], finished: ["Result", "ఫలితం"], abandoned: ["Abandoned", "రద్దు"],
};

function when(iso: string | null, locale: string) {
  if (!iso) return null;
  return new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function MatchRow({ m }: { m: Match }) {
  const { pick, locale } = useLang();
  const [en, te] = STATUS[m.status];
  return (
    <li className={`match match-${m.status}`}>
      <span className={`match-tag t-${m.status}`}>{m.status === "live" && <span className="live-dot" aria-hidden="true" />}{pick(en, te)}</span>
      <span className="match-teams">
        <span><strong>{m.team_a}</strong> {m.score_a && <span className="match-score">{m.score_a}</span>}</span>
        <span><strong>{m.team_b}</strong> {m.score_b && <span className="match-score">{m.score_b}</span>}</span>
      </span>
      <span className="small muted match-meta">
        {m.stage && <span>{m.stage}</span>}
        {m.starts_at && m.status === "upcoming" && <span>{when(m.starts_at, locale)}</span>}
      </span>
      {m.result && <span className="match-result">{m.result}</span>}
    </li>
  );
}

function dates(t: Tournament, locale: string) {
  if (!t.starts_on) return null;
  return t.ends_on && t.ends_on !== t.starts_on ? `${formatDate(t.starts_on, locale)} – ${formatDate(t.ends_on, locale)}` : formatDate(t.starts_on, locale);
}

function order(ms: Match[]) {
  const rank = { live: 0, upcoming: 1, finished: 2, abandoned: 3 };
  return [...ms].sort((a, b) => rank[a.status] - rank[b.status]
    || (a.status === "upcoming" ? 1 : -1) * ((a.starts_at ?? "").localeCompare(b.starts_at ?? "")) || b.id - a.id);
}

export function Sports() {
  const { pick, locale } = useLang();
  const title = pick("Local tournaments", "స్థానిక టోర్నమెంట్లు");
  useTitle(title);
  const q = useQuery({ queryKey: ["sports"], queryFn: () => request<Tournament[]>("/sports"), refetchInterval: 60_000 });
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <h1>🏆 {title}</h1>
      <p className="muted">{pick("Cricket, kabaddi and volleyball tournaments in and around {town}. Scores are updated by the organisers from the ground.",
        "{townTe} చుట్టుపక్కల క్రికెట్, కబడ్డీ, వాలీబాల్ టోర్నమెంట్లు. స్కోర్లను నిర్వాహకులు మైదానం నుంచే నవీకరిస్తారు.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      {q.data?.map((t) => {
        const s = SPORTS[t.sport] ?? SPORTS.other;
        const ms = order(t.matches).slice(0, 4);
        return (
          <section key={t.slug} className="panel tournament" aria-labelledby={`t-${t.slug}`}>
            <div className="live-head">
              <h2 id={`t-${t.slug}`} style={{ margin: 0 }}><Link to={`/sports/${t.slug}`}>{s.icon} {pick(t.name, t.name_te ?? t.name)}</Link></h2>
              <span className="small muted">{[t.place, dates(t, locale)].filter(Boolean).join(" · ")}</span>
            </div>
            {ms.length > 0 ? <ul className="matches">{ms.map((m) => <MatchRow key={m.id} m={m} />)}</ul>
              : <p className="small muted">{pick("Fixtures coming soon.", "మ్యాచ్‌ల వివరాలు త్వరలో.")}</p>}
            {t.matches.length > ms.length && <Link className="small" to={`/sports/${t.slug}`}>{pick(`All ${t.matches.length} matches`, `మొత్తం ${t.matches.length} మ్యాచ్‌లు`)} →</Link>}
          </section>
        );
      })}
      {q.data && q.data.length === 0 && <p className="panel panel-mist">{pick("No tournaments right now.", "ప్రస్తుతం టోర్నమెంట్లు లేవు.")}</p>}
      <p className="small muted" style={{ marginTop: 24 }}>{pick("Organising a tournament? Send the details through Contact and we'll give you a private link to post scores.",
        "టోర్నమెంట్ నిర్వహిస్తున్నారా? వివరాలను కాంటాక్ట్ ద్వారా పంపండి, స్కోర్లు పెట్టడానికి ప్రైవేట్ లింక్ ఇస్తాం.")} <Link to="/contact">{pick("Contact", "సంప్రదించండి")}</Link></p>
    </div>
  );
}

export function TournamentPage() {
  const { slug = "" } = useParams();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["sports", slug], queryFn: () => request<Tournament>(`/sports/${encodeURIComponent(slug)}`), retry: unlessMissing, refetchInterval: 60_000 });
  const t = q.data;
  useTitle(t ? pick(t.name, t.name_te ?? t.name) : pick("Local tournaments", "స్థానిక టోర్నమెంట్లు"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!t) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  const s = SPORTS[t.sport] ?? SPORTS.other;
  const ms = order(t.matches);
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/sports">{pick("Tournaments", "టోర్నమెంట్లు")}</Link> / {pick(t.name, t.name_te ?? t.name)}</nav>
      <h1>{s.icon} {pick(t.name, t.name_te ?? t.name)}</h1>
      <p className="muted">{[pick(s.en, s.te), t.place, dates(t, locale), t.organiser && pick(`Organised by ${t.organiser}`, `నిర్వాహకులు: ${t.organiser}`)].filter(Boolean).join(" · ")}</p>
      {t.notes && <p>{t.notes}</p>}
      {ms.length > 0 ? <ul className="matches panel">{ms.map((m) => <MatchRow key={m.id} m={m} />)}</ul>
        : <p className="panel panel-mist">{pick("Fixtures coming soon.", "మ్యాచ్‌ల వివరాలు త్వరలో.")}</p>}
      <div className="btn-row" style={{ marginTop: 16 }}>
        <ShareButton small={false} text={`${s.icon} ${pick(t.name, t.name_te ?? t.name)} — ${pick("scores and fixtures", "స్కోర్లు, మ్యాచ్‌లు")}`} />
      </div>
    </div>
  );
}

/* ---------- organiser's private scores page (/sports/scores#key) ---------- */

const EMPTY = { team_a: "", team_b: "", stage: "", starts_at: "", score_a: "", score_b: "", result: "", status: "upcoming" as Match["status"] };
type Draft = typeof EMPTY;
const toDraft = (m: Match): Draft => ({ team_a: m.team_a, team_b: m.team_b, stage: m.stage ?? "", score_a: m.score_a ?? "", score_b: m.score_b ?? "",
  result: m.result ?? "", status: m.status, starts_at: m.starts_at ? new Date(new Date(m.starts_at).getTime() + 330 * 60_000).toISOString().slice(0, 16) : "" });
const fromDraft = (d: Draft) => ({ ...d, stage: d.stage || null, score_a: d.score_a || null, score_b: d.score_b || null, result: d.result || null,
  starts_at: d.starts_at ? `${d.starts_at}:00+05:30` : null });

export function OrganiserScores() {
  const { pick } = useLang();
  useTitle(pick("Update scores", "స్కోర్లు నవీకరించండి"));
  const [key] = useState(() => {
    const k = window.location.hash.slice(1);
    if (k) { try { sessionStorage.setItem("ptk-organiser", k); } catch { /* ok */ } history.replaceState(null, "", window.location.pathname); }
    try { return k || sessionStorage.getItem("ptk-organiser") || ""; } catch { return k; }
  });
  const headers = { "X-Organiser-Key": key };
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["organiser"], queryFn: () => request<Tournament & { status: string }>("/sports-organiser/me", { headers }), retry: false, enabled: !!key });
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [d, setD] = useState<Draft>(EMPTY);
  const save = useMutation({
    mutationFn: () => editing === "new"
      ? request("/sports-organiser/matches", { body: fromDraft(d), headers })
      : request(`/sports-organiser/matches/${editing}`, { method: "PUT", body: fromDraft(d), headers }),
    onSuccess: () => { setEditing(null); qc.invalidateQueries({ queryKey: ["organiser"] }); },
  });
  if (!key || q.isError) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
      <h1>{pick("Update scores", "స్కోర్లు నవీకరించండి")}</h1>
      <p className="error-box">{q.error?.message ?? pick("Open the private link the {town} editors sent you.", "{townTe} ఎడిటర్లు పంపిన ప్రైవేట్ లింక్‌ను తెరవండి.")}</p>
    </div>
  );
  const t = q.data;
  if (!t) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });
  const form = (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="o-a">{pick("Team 1", "జట్టు 1")}</label><input id="o-a" className="input" value={d.team_a} onChange={set("team_a")} required maxLength={80} /></div>
        <div className="field"><label htmlFor="o-b">{pick("Team 2", "జట్టు 2")}</label><input id="o-b" className="input" value={d.team_b} onChange={set("team_b")} required maxLength={80} /></div>
        <div className="field"><label htmlFor="o-sa">{pick("Team 1 score", "జట్టు 1 స్కోరు")}</label><input id="o-sa" className="input" value={d.score_a} onChange={set("score_a")} maxLength={40} placeholder="142/6 (20)" /></div>
        <div className="field"><label htmlFor="o-sb">{pick("Team 2 score", "జట్టు 2 స్కోరు")}</label><input id="o-sb" className="input" value={d.score_b} onChange={set("score_b")} maxLength={40} /></div>
        <div className="field"><label htmlFor="o-st">{pick("Stage", "దశ")}</label><input id="o-st" className="input" value={d.stage} onChange={set("stage")} maxLength={40} placeholder={pick("League, Semi-final, Final", "లీగ్, సెమీ ఫైనల్, ఫైనల్")} /></div>
        <div className="field"><label htmlFor="o-at">{pick("Start time", "ప్రారంభ సమయం")}</label><input id="o-at" className="input" type="datetime-local" value={d.starts_at} onChange={set("starts_at")} /></div>
      </div>
      <div className="seg" role="group" aria-label={pick("Status", "స్థితి")} style={{ flexWrap: "wrap" }}>
        {(Object.keys(STATUS) as Match["status"][]).map((k) => <button key={k} type="button" aria-pressed={d.status === k} onClick={() => setD({ ...d, status: k })}>{pick(...STATUS[k])}</button>)}
      </div>
      <div className="field"><label htmlFor="o-r">{pick("Result", "ఫలితం")}</label><input id="o-r" className="input" value={d.result} onChange={set("result")} maxLength={200} placeholder={pick("e.g. {town} XI won by 4 runs", "ఉదా: {townTe} XI 4 పరుగుల తేడాతో గెలిచింది")} /></div>
      {save.isError && <p className="error-box" role="alert">{save.error.message}</p>}
      <div className="btn-row"><button className="btn" disabled={save.isPending}>{pick("Save", "సేవ్")}</button>
        <button type="button" className="btn btn-quiet" onClick={() => setEditing(null)}>{pick("Cancel", "రద్దు")}</button></div>
    </form>
  );
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <h1>{pick(t.name, t.name_te ?? t.name)}</h1>
      <p className="muted">{t.status === "published" ? pick("Changes show on the website straight away.", "మార్పులు వెంటనే వెబ్‌సైట్‌లో కనిపిస్తాయి.")
        : pick("The editors haven't published this tournament yet; your scores will show once they do.", "ఎడిటర్లు ఈ టోర్నమెంట్‌ను ఇంకా ప్రచురించలేదు; ప్రచురించిన తర్వాత స్కోర్లు కనిపిస్తాయి.")}
        {" "}{pick("Keep this link private.", "ఈ లింక్‌ను ఎవరికీ ఇవ్వకండి.")}</p>
      {editing === "new" ? form : <button type="button" className="btn" onClick={() => { setD(EMPTY); setEditing("new"); }}>＋ {pick("Add a match", "మ్యాచ్ జోడించండి")}</button>}
      <ul className="matches" style={{ marginTop: 16 }}>
        {order(t.matches).map((m) => editing === m.id ? <li key={m.id}>{form}</li> : (
          <li key={m.id} className="organiser-match">
            <ul className="matches" style={{ margin: 0 }}><MatchRow m={m} /></ul>
            <button type="button" className="btn btn-small btn-secondary" onClick={() => { setD(toDraft(m)); setEditing(m.id); }}>✏️ {pick("Update score", "స్కోరు మార్చండి")}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
