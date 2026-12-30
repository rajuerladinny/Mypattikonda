/* Local issues: a streetlight, garbage or a drain that stays broken. Residents report, an editor checks, neighbours say
   whether they see it too. Residents' words and an office's words are never mixed, and nothing here is an official complaint. */
import { Img } from "../components/lowData";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { AreaBar, useAreas, useMyArea } from "../components/AreaBar";
import { markGood } from "../components/badges";
import { amComing, byName, dropKey, keepKey, kindIcon, kindName, KINDS, myKeys, officeName, setComing, updateText, type Issue, type Key, type Kind, type MyIssue, type Office, type Said } from "../components/civic";
import { contestDevice } from "../components/contest";
import { Picture } from "../components/Picture";
import { aboutIssues, PollCard, type Poll } from "../components/PollCard";
import { useShrunkPhoto } from "../components/photoShrink";
import { ShareButton } from "../components/Share";
import { useTurnOn } from "../components/StockAlerts";
import { useWords } from "../components/stockText";
import { TownChip, TownSelect } from "../components/TownSelect";
import { useLang } from "../i18n";
import { ooruSlug, useOoru } from "../ooru";
import { useTitle } from "../util";
import "../components/civic.css";

interface List { items: Issue[]; offices: Office[] }

const useName = () => { const { w } = useWords(); return w("Local issues", "స్థానిక సమస్యలు", "ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಗಳು"); };

function Crumbs({ here }: { here?: string }) {
  const { w } = useWords();
  const name = useName();
  return <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{w("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / {here ? <><Link to="/issues">{name}</Link> / {here}</> : name}</nav>;
}

function Status({ i }: { i: Issue }) {
  const { w, day } = useWords();
  const s = i.neighbours;
  return <span className="ci-tags">
    {i.status === "fixed" ? <span className="ci-tag is-fixed">✅ {w("Marked fixed", "సరైందని గుర్తించారు", "ಸರಿಯಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ")}</span>
      : i.status === "published" ? <span className="ci-tag is-open">🟠 {w("Not fixed yet", "ఇంకా సరికాలేదు", "ಇನ್ನೂ ಸರಿಯಾಗಿಲ್ಲ")}</span>
      : i.status === "review" ? <span className="ci-tag">🕒 {w("Waiting for an editor's check", "ఎడిటర్ పరిశీలన కోసం వేచి ఉంది", "ಸಂಪಾದಕರ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ")}</span>
      : <span className="ci-tag">↩️ {w("Sent back to you", "మీకు తిరిగి పంపారు", "ನಿಮಗೆ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ")}</span>}
    {s.same > 0 && <span className="ci-tag">👀 {w(`${s.same} more see it too`, `మరో ${s.same} మంది చూశారు`, `ಇನ್ನೂ ${s.same} ಜನ ನೋಡಿದ್ದಾರೆ`)}</span>}
    {i.status === "published" && s.fixed_at && <span className="ci-tag">🙋 {w("Neighbours say it's fixed", "సరైందని ఇరుగుపొరుగు చెప్పారు", "ಸರಿಯಾಗಿದೆ ಎಂದು ನೆರೆಹೊರೆಯವರು ಹೇಳಿದ್ದಾರೆ")}</span>}
    {i.status === "fixed" && s.still_there && <span className="ci-tag is-open">🙋 {w("Neighbours still see it", "ఇంకా ఉందని ఇరుగుపొరుగు చెప్పారు", "ಇನ್ನೂ ಇದೆ ಎಂದು ನೆರೆಹೊರೆಯವರು ಹೇಳಿದ್ದಾರೆ")}</span>}
    {i.help && !i.help.off && <span className="ci-tag">🤝 {w("Help day", "సహాయ దినం", "ಸಹಾಯ ದಿನ")}: {day(i.help.on_date)}</span>}
  </span>;
}

/** Polls that ask which of the issues should come first. */
function IssuePolls() {
  const q = useQuery({ queryKey: ["polls"], queryFn: () => request<Poll[]>("/polls") });
  const open = q.data?.filter((p) => aboutIssues(p) && !p.closed && p.options.filter((o) => o.issue).length > 1) ?? [];
  return <>{open.map((p) => <div key={p.id} style={{ marginTop: 20 }}><PollCard p={p} /></div>)}</>;
}

function Help({ i }: { i: Issue }) {
  const { w, day } = useWords();
  const qc = useQueryClient();
  const h = i.help!;
  const [coming, setMine] = useState(() => amComing(i.id, h.on_date));
  const m = useMutation({ mutationFn: (yes: boolean) => request<{ coming: number }>(`/issues/${i.id}/help`, { body: { device: contestDevice(), coming: yes } }),
    onSuccess: (_, yes) => { setComing(i.id, yes ? h.on_date : null); setMine(yes); if (yes) markGood(ooruSlug(), "help"); },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ["issue"] }); void qc.invalidateQueries({ queryKey: ["issues"] }); } });
  const time = new Date(`2000-01-01T${h.start}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const title = <h2 id="ci-help">🤝 {w("Help day", "సహాయ దినం", "ಸಹಾಯ ದಿನ")}: {day(h.on_date)}, {time}</h2>;
  if (h.off) return <section className="ci-box" aria-labelledby="ci-help">{title}<p className="ci-note"><strong>{w("This help day is off. Please don't come.", "ఈ సహాయ దినం రద్దయింది. దయచేసి రాకండి.", "ಈ ಸಹಾಯ ದಿನ ರದ್ದಾಗಿದೆ. ದಯವಿಟ್ಟು ಬರಬೇಡಿ.")}</strong></p></section>;
  return <section className="ci-box" aria-labelledby="ci-help">{title}
    <p>📍 {w("Meet at", "కలిసే చోటు", "ಸೇರುವ ಸ್ಥಳ")}: <strong>{h.meet}</strong></p>
    {h.note && <p style={{ whiteSpace: "pre-wrap" }}>{h.note}</p>}
    <p role="status">{h.coming === 0 ? w("Nobody has said yes yet.", "ఇంకా ఎవరూ వస్తామనలేదు.", "ಇನ್ನೂ ಯಾರೂ ಬರುತ್ತೇವೆ ಎಂದಿಲ್ಲ.") : w(`${h.coming} said they'll come`, `వస్తామన్నవారు: ${h.coming}`, `ಬರುತ್ತೇವೆ ಎಂದವರು: ${h.coming}`)}</p>
    <div className="ci-row"><button type="button" className="btn btn-quiet" aria-pressed={coming} disabled={m.isPending} onClick={() => m.mutate(!coming)}>🙋 {w("I'll come", "నేను వస్తాను", "ನಾನು ಬರುತ್ತೇನೆ")}</button></div>
    <p className="ci-small">{w("No name or number is asked, so we can't tell you if plans change: look here again before you start. Come only if you feel well and safe. Children come with an adult.",
      "పేరు, నంబర్ అడగం, కాబట్టి మార్పు ఉంటే మీకు చెప్పలేం: బయల్దేరే ముందు ఇక్కడ మళ్లీ చూడండి. మీకు ఆరోగ్యం, భద్రత అనిపిస్తేనే రండి. పిల్లలు పెద్దలతోనే రావాలి.",
      "ಹೆಸರು, ಸಂಖ್ಯೆ ಕೇಳುವುದಿಲ್ಲ, ಆದ್ದರಿಂದ ಬದಲಾವಣೆ ತಿಳಿಸಲಾಗದು: ಹೊರಡುವ ಮೊದಲು ಇಲ್ಲಿ ಮತ್ತೆ ನೋಡಿ. ಆರೋಗ್ಯ ಮತ್ತು ಸುರಕ್ಷತೆ ಇದ್ದರೆ ಮಾತ್ರ ಬನ್ನಿ. ಮಕ್ಕಳು ದೊಡ್ಡವರೊಂದಿಗೆ ಬರಲಿ.")}</p>
    {m.isError && <p className="error-box" role="alert">{w("Couldn't send. Try again.", "పంపలేకపోయాం. మళ్లీ ప్రయత్నించండి.", "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
  </section>;
}

function Offices({ offices }: { offices: Office[] }) {
  const { w } = useWords();
  return <section className="ci-box" aria-labelledby="ci-off">
    <h2 id="ci-off">🏛️ {w("Complain officially too", "అధికారికంగా కూడా ఫిర్యాదు చేయండి", "ಅಧಿಕೃತವಾಗಿಯೂ ದೂರು ನೀಡಿ")}</h2>
    <p>{w("Mana Ooru is not a government office. A report here tells your neighbours; it does not reach the office by itself.",
      "మన ఊరు ప్రభుత్వ కార్యాలయం కాదు. ఇక్కడ తెలిపినది మీ ఇరుగుపొరుగుకు తెలుస్తుంది; అది తనంతట తానే కార్యాలయానికి చేరదు.",
      "ನಮ್ಮ ಊರು ಸರ್ಕಾರಿ ಕಚೇರಿ ಅಲ್ಲ. ಇಲ್ಲಿನ ವರದಿ ನಿಮ್ಮ ನೆರೆಹೊರೆಗೆ ತಿಳಿಯುತ್ತದೆ; ಅದು ತಾನಾಗಿಯೇ ಕಚೇರಿಗೆ ತಲುಪುವುದಿಲ್ಲ.")}</p>
    <ul className="ci-offices">{offices.map((o) => <li key={o.key}><a href={o.url} target="_blank" rel="noreferrer">{officeName(o, w)} ↗</a></li>)}</ul>
    <p className="ci-small"><Link to="/emergency">{w("Phone numbers for your town", "మీ ఊరి ఫోన్ నంబర్లు", "ನಿಮ್ಮ ಊರಿನ ಫೋನ್ ಸಂಖ್ಯೆಗಳು")}</Link></p>
  </section>;
}

function Card({ i }: { i: Issue }) {
  const { w, when } = useWords();
  return <li><Link className="ci-card" to={`/issues/${i.id}`} data-testid="issue">
    <span>
      <strong>{kindIcon(i.kind)} {kindName(i.kind, w)}</strong>
      <p>{i.place} <TownChip town={i.area} /></p>
      <Status i={i} />
      <p className="ci-small">{i.quiet ? w(`Nobody has confirmed this since ${when(i.active_at)}`, `${when(i.active_at)} తర్వాత ఎవరూ నిర్ధారించలేదు`, `${when(i.active_at)} ನಂತರ ಯಾರೂ ಖಚಿತಪಡಿಸಿಲ್ಲ`)
        : w(`Last word: ${when(i.active_at)}`, `చివరి సమాచారం: ${when(i.active_at)}`, `ಕೊನೆಯ ಮಾಹಿತಿ: ${when(i.active_at)}`)}</p>
    </span>
    {i.photo && <Img src={i.photo.variants[0]?.url ?? i.photo.src} alt="" loading="lazy" width={92} height={92} />}
  </Link></li>;
}

export function LocalIssues() {
  const { w } = useWords();
  const { town } = useOoru();
  const name = useName();
  useTitle(name);
  const [chosen] = useMyArea();
  const areas = useAreas();
  const area = !areas.length || areas.some((a) => a.slug === chosen) ? chosen : "";
  const [kind, setKind] = useState<Kind | "">("");
  const q = useQuery({ queryKey: ["issues", town.slug, area], queryFn: () => request<List>("/issues", { params: { area: area || undefined } }) });
  const all = q.data?.items ?? [];
  const shown = all.filter((i) => !kind || i.kind === kind);
  const open = shown.filter((i) => i.status !== "fixed"), fixed = shown.filter((i) => i.status === "fixed");
  const kinds = KINDS.filter((k) => all.some((i) => i.kind === k));
  return <div className="wrap ci">
    <Crumbs />
    <h1>{name}</h1>
    <p className="lead">{w("Things in town that stay broken, reported by residents and checked by an editor. See what happened next, or say you see it too.",
      "ఊరిలో పాడైపోయి ఉన్నవి: ప్రజలు తెలిపినవి, ఎడిటర్ సరిచూసినవి. తర్వాత ఏం జరిగిందో చూడండి, లేదా మీరూ చూశారని చెప్పండి.",
      "ಊರಿನಲ್ಲಿ ಸರಿಯಾಗದೆ ಉಳಿದವು: ನಿವಾಸಿಗಳು ತಿಳಿಸಿದವು, ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದವು. ಮುಂದೆ ಏನಾಯಿತು ನೋಡಿ, ಅಥವಾ ನೀವೂ ನೋಡಿದ್ದೀರಿ ಎಂದು ತಿಳಿಸಿ.")}</p>
    <div className="ci-top"><Link className="btn" to="/issues/report">➕ {w("Report an issue", "సమస్య తెలియజేయండి", "ಸಮಸ್ಯೆ ತಿಳಿಸಿ")}</Link>
      <Link className="btn btn-quiet" to="/issues/mine">{w("My reports", "నేను తెలిపినవి", "ನನ್ನ ವರದಿಗಳು")}</Link></div>
    <AreaBar share="/issues" />
    {kinds.length > 1 && <div className="field"><label htmlFor="ci-kind">{w("Show", "చూపించు", "ತೋರಿಸಿ")}</label>
      <select id="ci-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind | "")}><option value="">{w("All kinds", "అన్ని రకాలు", "ಎಲ್ಲಾ ವಿಧ")}</option>
        {kinds.map((k) => <option key={k} value={k}>{kindIcon(k)} {kindName(k, w)}</option>)}</select></div>}
    {q.isLoading && <div className="skeleton" style={{ height: 180 }} aria-hidden="true" />}
    {q.isError && <p className="error-box" role="alert">{w("Couldn't load the issues. Check your connection.", "సమస్యలు లోడ్ కాలేదు. ఇంటర్నెట్ చూడండి.", "ಸಮಸ್ಯೆಗಳು ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ನೋಡಿ.")}</p>}
    {q.data && !open.length && <p className="panel panel-mist">{w("No open issue is listed here. That doesn't mean everything works: tell us if something is broken.",
      "ఇక్కడ తెరిచి ఉన్న సమస్య ఏదీ లేదు. అంటే అన్నీ బాగున్నాయని కాదు: ఏదైనా పాడైతే చెప్పండి.",
      "ಇಲ್ಲಿ ಯಾವುದೇ ತೆರೆದ ಸಮಸ್ಯೆ ಇಲ್ಲ. ಎಲ್ಲವೂ ಸರಿಯಿದೆ ಎಂದರ್ಥವಲ್ಲ: ಏನಾದರೂ ಹಾಳಾಗಿದ್ದರೆ ತಿಳಿಸಿ.")}</p>}
    <ul className="ci-list">{open.map((i) => <Card key={i.id} i={i} />)}</ul>
    {fixed.length > 0 && <section aria-labelledby="ci-fx"><h2 id="ci-fx">{w("Fixed in the last 30 days", "గత 30 రోజుల్లో సరైనవి", "ಕಳೆದ 30 ದಿನಗಳಲ್ಲಿ ಸರಿಯಾದವು")}</h2>
      <ul className="ci-list">{fixed.map((i) => <Card key={i.id} i={i} />)}</ul></section>}
    <p className="ci-small" style={{ marginTop: 20 }}><Link to="/report">{w("Power cut or no water right now? Report it here instead.", "ఇప్పుడు కరెంట్ లేదా నీళ్లు లేవా? ఇక్కడ చెప్పండి.", "ಈಗ ವಿದ್ಯುತ್ ಅಥವಾ ನೀರಿಲ್ಲವೇ? ಇಲ್ಲಿ ತಿಳಿಸಿ.")}</Link></p>
    <IssuePolls />
    {q.data && <Offices offices={q.data.offices} />}
  </div>;
}

const ANSWERS = "mana-ooru-issue-answers";
const saved = (): Record<string, "same" | "fixed"> => { try { return JSON.parse(localStorage.getItem(ANSWERS) ?? "{}"); } catch { return {}; } };

function Neighbours({ i }: { i: Issue }) {
  const { w } = useWords();
  const [mine, setMine] = useState<"same" | "fixed" | null>(() => saved()[i.id] ?? null);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (answer: "same" | "fixed" | null) => request<Said>(`/issues/${i.id}/answer`, { body: { device: contestDevice(), answer } }),
    onSuccess: (_, answer) => {
      const rest = saved(); delete rest[i.id]; if (answer) rest[i.id] = answer;
      try { localStorage.setItem(ANSWERS, JSON.stringify(Object.fromEntries(Object.entries(rest).slice(-50)))); } catch { /* private mode */ }
      setMine(answer);
      if (answer) markGood(ooruSlug(), "answered");
      void qc.invalidateQueries({ queryKey: ["issue"] }); void qc.invalidateQueries({ queryKey: ["issues"] });
    },
  });
  const s = m.data ?? i.neighbours;
  const own = m.error instanceof ApiError && m.error.status === 409;
  const button = (a: "same" | "fixed", text: string) => <button type="button" className="btn btn-quiet" aria-pressed={mine === a} disabled={m.isPending} onClick={() => m.mutate(mine === a ? null : a)}>{text}</button>;
  return <section className="ci-box" aria-labelledby="ci-nb">
    <h2 id="ci-nb">🙋 {w("What neighbours say", "ఇరుగుపొరుగు ఏమంటున్నారు", "ನೆರೆಹೊರೆಯವರು ಏನು ಹೇಳುತ್ತಾರೆ")}</h2>
    <p role="status">{s.same + s.fixed === 0 ? w("No answers yet. Have you seen it?", "ఇంకా సమాధానాలు లేవు. మీరు చూశారా?", "ಇನ್ನೂ ಉತ್ತರಗಳಿಲ್ಲ. ನೀವು ನೋಡಿದ್ದೀರಾ?")
      : w(`${s.same} see it too · ${s.fixed} say it's fixed`, `చూసినవారు: ${s.same} · సరైందన్నవారు: ${s.fixed}`, `ನೋಡಿದವರು: ${s.same} · ಸರಿಯಾಗಿದೆ ಎಂದವರು: ${s.fixed}`)}</p>
    <div className="ci-row">{button("same", "👀 " + (i.status === "fixed" ? w("It's still there", "ఇంకా ఉంది", "ಇನ್ನೂ ಇದೆ") : w("I see it too", "నేనూ చూశాను", "ನಾನೂ ನೋಡಿದ್ದೇನೆ")))}
      {button("fixed", "✅ " + w("It's fixed now", "ఇప్పుడు సరైంది", "ಈಗ ಸರಿಯಾಗಿದೆ"))}</div>
    <p className="ci-small">{mine ? w("Your answer is counted. Tap it again to take it back.", "మీ సమాధానం లెక్కించాం. వెనక్కి తీసుకోవడానికి మళ్లీ నొక్కండి.", "ನಿಮ್ಮ ಉತ್ತರ ಎಣಿಸಲಾಗಿದೆ. ಹಿಂಪಡೆಯಲು ಮತ್ತೆ ಒತ್ತಿ.")
      : w("One answer per phone. No name is asked.", "ఫోన్‌కు ఒక సమాధానం. పేరు అడగం.", "ಫೋನ್‌ಗೆ ಒಂದು ಉತ್ತರ. ಹೆಸರು ಕೇಳುವುದಿಲ್ಲ.")}</p>
    {m.isError && <p className="error-box" role="alert">{own ? <>{w("You reported this one yourself.", "దీన్ని మీరే తెలిపారు.", "ಇದನ್ನು ನೀವೇ ತಿಳಿಸಿದ್ದೀರಿ.")} <Link to="/issues/mine">{w("Change it under My reports", "\"నేను తెలిపినవి\"లో మార్చండి", "\"ನನ್ನ ವರದಿಗಳು\"ನಲ್ಲಿ ಬದಲಿಸಿ")}</Link></>
      : w("Couldn't send. Try again.", "పంపలేకపోయాం. మళ్లీ ప్రయత్నించండి.", "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
  </section>;
}

function History({ i, offices }: { i: Issue; offices: Office[] }) {
  const { w, when } = useWords();
  return <section aria-labelledby="ci-hist"><h2 id="ci-hist">{w("What happened", "ఏం జరిగింది", "ಏನಾಯಿತು")}</h2>
    {!i.updates.some((u) => u.by === "office") && <p className="ci-small">{w("No reply from any office is recorded here.", "ఏ కార్యాలయం నుంచీ సమాధానం ఇక్కడ నమోదు కాలేదు.", "ಯಾವುದೇ ಕಚೇರಿಯ ಉತ್ತರ ಇಲ್ಲಿ ದಾಖಲಾಗಿಲ್ಲ.")}</p>}
    <ul className="ci-history">{[...i.updates].reverse().map((u, n) => <li key={n} className={"by-" + u.by} data-testid="update">
      <b>{u.by === "office" ? "🏛️" : u.by === "editor" ? "✍️" : "🙋"} {byName(u.by, w)}</b>
      {updateText(u, offices, w) && <span>{updateText(u, offices, w)}</span>}
      {u.body && <p style={{ whiteSpace: "pre-wrap" }}>{u.body}</p>}
      <p className="ci-small">{when(u.at)}{u.source && <> · {w("Source", "ఆధారం", "ಮೂಲ")}: {u.source_url ? <a href={u.source_url} target="_blank" rel="noreferrer nofollow">{u.source} ↗</a> : u.source}</>}</p>
    </li>)}</ul></section>;
}

function Body({ i }: { i: Issue }) {
  const { w } = useWords();
  return <>
    <Status i={i} />
    <p>📍 <strong>{i.place}</strong> <TownChip town={i.area} /></p>
    <p style={{ whiteSpace: "pre-wrap" }} lang={i.lang}>{i.details}</p>
    {i.spot && <p className="ci-small"><a href={`https://www.openstreetmap.org/?mlat=${i.spot.latitude}&mlon=${i.spot.longitude}#map=17/${i.spot.latitude}/${i.spot.longitude}`} target="_blank" rel="noreferrer">🗺️ {w("See about where on the map ↗", "సుమారు ఎక్కడో మ్యాప్‌లో చూడండి ↗", "ಸುಮಾರು ಎಲ್ಲಿ ಎಂದು ನಕ್ಷೆಯಲ್ಲಿ ನೋಡಿ ↗")}</a> {w("(within about 100 m)", "(సుమారు 100 మీ. లోపు)", "(ಸುಮಾರು 100 ಮೀ. ಒಳಗೆ)")}</p>}
    {i.photo && <figure className="ci-photo"><Picture photo={{ ...i.photo, focal_x: .5, focal_y: .5 }} sizes="(min-width: 860px) 828px, 100vw" alt={`${kindName(i.kind, w)}: ${i.place}`} />
      <figcaption className="ci-small">{w("Photo sent by the resident who reported it", "తెలిపిన నివాసి పంపిన ఫోటో", "ತಿಳಿಸಿದ ನಿವಾಸಿ ಕಳುಹಿಸಿದ ಫೋಟೋ")}</figcaption></figure>}
  </>;
}

export function LocalIssue() {
  const { id } = useParams();
  const { w } = useWords();
  const q = useQuery({ queryKey: ["issue", id], queryFn: () => request<Issue & { offices: Office[] }>(`/issues/${id}`), retry: false });
  const i = q.data;
  const name = useName();
  const title = i ? kindName(i.kind, w) : name;
  useTitle(title);
  return <div className="wrap ci">
    <Crumbs here={i ? title : "…"} />
    {q.isLoading && <div className="skeleton" style={{ height: 220 }} aria-hidden="true" />}
    {q.isError && <><h1>{w("This issue isn't here", "ఈ సమస్య ఇక్కడ లేదు", "ಈ ಸಮಸ್ಯೆ ಇಲ್ಲಿ ಇಲ್ಲ")}</h1>
      <p>{w("The person who sent it may have withdrawn it, or it is being checked again.", "పంపినవారు వెనక్కి తీసుకుని ఉండవచ్చు, లేదా మళ్లీ పరిశీలనలో ఉంది.", "ಕಳುಹಿಸಿದವರು ಹಿಂಪಡೆದಿರಬಹುದು, ಅಥವಾ ಮತ್ತೆ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ.")}</p>
      <Link className="btn" to="/issues">{w("See all issues", "అన్ని సమస్యలు", "ಎಲ್ಲಾ ಸಮಸ್ಯೆಗಳು")}</Link></>}
    {i && <><h1>{kindIcon(i.kind)} {title}</h1><Body i={i} />
      {i.help && <Help key={i.help.on_date} i={i} />}
      <Neighbours i={i} />
      <History i={i} offices={i.offices} />
      <div style={{ marginTop: 16 }}><ShareButton small={false} text={`${kindIcon(i.kind)} ${title}\n📍 ${i.place}\n${w("Reported by a resident. Do you see it too?", "నివాసి తెలిపినది. మీరూ చూశారా?", "ನಿವಾಸಿ ತಿಳಿಸಿದ್ದು. ನೀವೂ ನೋಡಿದ್ದೀರಾ?")}`} path={`/issues/${i.id}`} /></div>
      <Offices offices={i.offices} /></>}
  </div>;
}

/** The kind, place and details fields, shared by a new report and a correction. */
function Words3({ kind, setKind, place, setPlace, details, setDetails, area, setArea, tried }: { kind: Kind | ""; setKind: (k: Kind) => void; place: string; setPlace: (v: string) => void;
  details: string; setDetails: (v: string) => void; area: string; setArea: (v: string) => void; tried: boolean }) {
  const { w } = useWords();
  const { lang } = useLang();
  return <>
    <fieldset className="ci-kinds"><legend>{w("What is broken?", "ఏది పాడైంది?", "ಏನು ಹಾಳಾಗಿದೆ?")}</legend>
      {KINDS.map((k) => <label key={k}><input type="radio" name="ci-k" checked={kind === k} onChange={() => setKind(k)} /><span>{kindIcon(k)} {kindName(k, w)}</span></label>)}</fieldset>
    {tried && !kind && <p className="field-error">{w("Choose one.", "ఒకటి ఎంచుకోండి.", "ಒಂದನ್ನು ಆರಿಸಿ.")}</p>}
    <TownSelect id="ci-area" value={area} onChange={setArea} label={lang === "kn" ? "ಪ್ರದೇಶ" : undefined} />
    <div className="field"><label htmlFor="ci-place">{w("Where?", "ఎక్కడ?", "ಎಲ್ಲಿ?")}</label>
      <p className="help">{w("Street and a nearby landmark. Not a person's house or name.", "వీధి, దగ్గరి గుర్తు. ఎవరి ఇల్లు లేదా పేరు వద్దు.", "ರಸ್ತೆ ಮತ್ತು ಹತ್ತಿರದ ಗುರುತು. ಯಾರ ಮನೆ ಅಥವಾ ಹೆಸರು ಬೇಡ.")}</p>
      <input id="ci-place" className="input" maxLength={160} value={place} onChange={(e) => setPlace(e.target.value)} aria-invalid={tried && place.trim().length < 3} />
      {tried && place.trim().length < 3 && <p className="field-error">{w("Please say where.", "ఎక్కడో చెప్పండి.", "ಎಲ್ಲಿ ಎಂದು ತಿಳಿಸಿ.")}</p>}</div>
    <div className="field"><label htmlFor="ci-details">{w("What do you see, and since when?", "ఏం కనిపిస్తోంది, ఎప్పటి నుంచి?", "ಏನು ಕಾಣುತ್ತಿದೆ, ಯಾವಾಗಿನಿಂದ?")}</label>
      <p className="help">{w("Everyone can read this. Please leave out phone numbers and names.", "దీన్ని అందరూ చదవగలరు. ఫోన్ నంబర్లు, పేర్లు రాయకండి.", "ಇದನ್ನು ಎಲ್ಲರೂ ಓದಬಹುದು. ಫೋನ್ ಸಂಖ್ಯೆ, ಹೆಸರು ಬರೆಯಬೇಡಿ.")}</p>
      <textarea id="ci-details" rows={4} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} aria-invalid={tried && details.trim().length < 10} />
      {tried && details.trim().length < 10 && <p className="field-error">{w("Please write a little more (at least 10 letters).", "ఇంకొంచెం రాయండి (కనీసం 10 అక్షరాలు).", "ಇನ್ನೂ ಸ್ವಲ್ಪ ಬರೆಯಿರಿ (ಕನಿಷ್ಠ 10 ಅಕ್ಷರ).")}</p>}</div>
  </>;
}

export function ReportIssue() {
  const { w } = useWords();
  const { lang } = useLang();
  const { town } = useOoru();
  const title = w("Report a local issue", "స్థానిక సమస్య తెలియజేయండి", "ಸ್ಥಳೀಯ ಸಮಸ್ಯೆ ತಿಳಿಸಿ");
  useTitle(title);
  const [kind, setKind] = useState<Kind | "">("");
  const [place, setPlace] = useState(""), [details, setDetails] = useState("");
  const [myArea] = useMyArea();
  const [area, setArea] = useState(myArea);
  const [contact, setContact] = useState(""), [sure, setSure] = useState(false), [hp, setHp] = useState(""), [tried, setTried] = useState(false);
  const photo = useShrunkPhoto();
  const [spot, setSpot] = useState<{ latitude: number; longitude: number } | null>(null);
  const [spotNote, setSpotNote] = useState("");
  const list = useQuery({ queryKey: ["issues", town.slug, area], queryFn: () => request<List>("/issues", { params: { area: area || undefined } }) });
  const alike = (list.data?.items ?? []).filter((i) => i.kind === kind && i.status === "published").slice(0, 3);
  const m = useMutation({
    mutationFn: () => {
      const f = new FormData();
      const add = (k: string, v: string) => { if (v) f.append(k, v); };
      add("kind", kind); add("place", place.trim()); add("details", details.trim()); add("area", area); add("contact", contact.trim());
      add("device", contestDevice()); add("lang", lang); add("confirm", String(sure)); add("website", hp);
      if (spot) { add("latitude", spot.latitude.toFixed(3)); add("longitude", spot.longitude.toFixed(3)); }
      if (photo.file) f.append("photo", photo.file);
      return request<Key>("/issues", { form: f });
    },
    onSuccess: (k) => keepKey(k),
  });
  const find = () => {
    if (!("geolocation" in navigator)) { setSpotNote(w("Location isn't available on this phone.", "ఈ ఫోన్‌లో లొకేషన్ లేదు.", "ಈ ಫೋನ್‌ನಲ್ಲಿ ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ.")); return; }
    setSpotNote(w("Finding…", "వెతుకుతోంది…", "ಹುಡುಕುತ್ತಿದೆ…"));
    navigator.geolocation.getCurrentPosition((p) => { setSpot({ latitude: p.coords.latitude, longitude: p.coords.longitude }); setSpotNote(""); },
      () => setSpotNote(w("Location is off or not allowed. The place you typed is enough.", "లొకేషన్ ఆఫ్‌లో ఉంది. మీరు రాసిన చోటు చాలు.", "ಸ್ಥಳ ಆಫ್ ಆಗಿದೆ. ನೀವು ಬರೆದ ಸ್ಥಳ ಸಾಕು.")), { enableHighAccuracy: true, timeout: 12_000 });
  };
  const submit = (e: FormEvent) => { e.preventDefault(); setTried(true); if (kind && place.trim().length >= 3 && details.trim().length >= 10 && sure && !photo.busy) m.mutate(); };
  if (m.data) return <div className="wrap ci"><Crumbs here={title} /><div className="success" role="status">
    <h1>🙏 {w("Thank you, we have it", "ధన్యవాదాలు, మాకు అందింది", "ಧನ್ಯವಾದ, ನಮಗೆ ತಲುಪಿದೆ")}</h1>
    <p>{w("An editor checks it before it shows. This phone remembers your report, so you can correct it, withdraw it or say it's fixed under My reports.",
      "చూపించే ముందు ఎడిటర్ సరిచూస్తారు. ఈ ఫోన్ మీ నివేదికను గుర్తుంచుకుంటుంది: \"నేను తెలిపినవి\"లో సరిచేయవచ్చు, వెనక్కి తీసుకోవచ్చు, సరైందని చెప్పవచ్చు.",
      "ತೋರಿಸುವ ಮೊದಲು ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ಈ ಫೋನ್ ನಿಮ್ಮ ವರದಿ ನೆನಪಿಡುತ್ತದೆ: \"ನನ್ನ ವರದಿಗಳು\"ನಲ್ಲಿ ತಿದ್ದಬಹುದು, ಹಿಂಪಡೆಯಬಹುದು, ಸರಿಯಾಗಿದೆ ಎನ್ನಬಹುದು.")}</p>
    <p>{w("To open it on another phone, keep these two:", "వేరే ఫోన్‌లో తెరవడానికి ఈ రెండూ దాచుకోండి:", "ಬೇರೆ ಫೋನ್‌ನಲ್ಲಿ ತೆರೆಯಲು ಈ ಎರಡನ್ನು ಉಳಿಸಿ:")}</p>
    <code className="ci-code">{m.data.reference}<br />{m.data.key}</code>
    <div className="ci-top"><Link className="btn" to="/issues/mine">{w("My reports", "నేను తెలిపినవి", "ನನ್ನ ವರದಿಗಳು")}</Link><Link className="btn btn-quiet" to="/issues">{w("See all issues", "అన్ని సమస్యలు", "ಎಲ್ಲಾ ಸಮಸ್ಯೆಗಳು")}</Link></div>
  </div>{list.data && <Offices offices={list.data.offices} />}</div>;
  return <div className="wrap ci"><Crumbs here={title} /><h1>{title}</h1>
    <p className="ci-note">{w("Someone hurt or in danger, or a live wire down? Call 112 first. This page is read later, not at once.",
      "ఎవరికైనా ప్రమాదమా, కరెంట్ తీగ తెగిపడిందా? ముందు 112కి ఫోన్ చేయండి. ఈ పేజీని వెంటనే చూడరు.",
      "ಯಾರಿಗಾದರೂ ಅಪಾಯವೇ, ವಿದ್ಯುತ್ ತಂತಿ ಬಿದ್ದಿದೆಯೇ? ಮೊದಲು 112ಕ್ಕೆ ಕರೆ ಮಾಡಿ. ಈ ಪುಟವನ್ನು ತಕ್ಷಣ ನೋಡುವುದಿಲ್ಲ.")} <a href="tel:112">112</a></p>
    <form className="form" onSubmit={submit} noValidate>
      <Words3 {...{ kind, setKind, place, setPlace, details, setDetails, area, setArea, tried }} />
      {alike.length > 0 && <section className="ci-box" data-testid="alike"><h2>{w("Is it one of these?", "ఇది వీటిలో ఒకటా?", "ಇದು ಇವುಗಳಲ್ಲಿ ಒಂದೇ?")}</h2>
        <p>{w("Then open it and tap \"I see it too\" instead of reporting it again.", "అయితే మళ్లీ తెలపకుండా దాన్ని తెరిచి \"నేనూ చూశాను\" నొక్కండి.", "ಹಾಗಾದರೆ ಮತ್ತೆ ತಿಳಿಸುವ ಬದಲು ಅದನ್ನು ತೆರೆದು \"ನಾನೂ ನೋಡಿದ್ದೇನೆ\" ಒತ್ತಿ.")}</p>
        <ul className="ci-offices">{alike.map((i) => <li key={i.id}><Link to={`/issues/${i.id}`}>{i.place}</Link></li>)}</ul></section>}
      <div className="field"><label htmlFor="ci-photo">{w("Photo (optional)", "ఫోటో (ఐచ్ఛికం)", "ಫೋಟೋ (ಐಚ್ಛಿಕ)")}</label>
        <p className="help">{w("Only the problem, please: no faces, number plates or house numbers. The place and camera details stored in the photo are removed.",
          "సమస్య మాత్రమే: ముఖాలు, బండి నంబర్లు, ఇంటి నంబర్లు వద్దు. ఫోటోలోని స్థానం, కెమెరా వివరాలు తొలగిస్తాం.",
          "ಸಮಸ್ಯೆ ಮಾತ್ರ: ಮುಖ, ವಾಹನ ಸಂಖ್ಯೆ, ಮನೆ ಸಂಖ್ಯೆ ಬೇಡ. ಫೋಟೋದಲ್ಲಿನ ಸ್ಥಳ ಮತ್ತು ಕ್ಯಾಮೆರಾ ವಿವರ ತೆಗೆಯಲಾಗುತ್ತದೆ.")}</p>
        <input id="ci-photo" type="file" accept="image/*" onChange={(e) => photo.choose(e.target.files?.[0] ?? null)} /></div>
      <div className="field"><strong>{w("Spot on the map (optional)", "మ్యాప్‌లో చోటు (ఐచ్ఛికం)", "ನಕ್ಷೆಯಲ್ಲಿ ಸ್ಥಳ (ಐಚ್ಛಿಕ)")}</strong>
        <p className="help">{w("Only if you are standing there now. It is rounded to about 100 metres and shown to everyone.", "మీరు ఇప్పుడు అక్కడే ఉంటేనే. సుమారు 100 మీటర్లకు గుండ్రం చేసి అందరికీ చూపిస్తాం.", "ನೀವು ಈಗ ಅಲ್ಲೇ ಇದ್ದರೆ ಮಾತ್ರ. ಸುಮಾರು 100 ಮೀಟರ್‌ಗೆ ಸುತ್ತಿ ಎಲ್ಲರಿಗೂ ತೋರಿಸಲಾಗುತ್ತದೆ.")}</p>
        {spot ? <p role="status">📍 {w("Spot added", "చోటు జోడించాం", "ಸ್ಥಳ ಸೇರಿಸಲಾಗಿದೆ")} <button type="button" className="btn btn-quiet btn-small" onClick={() => setSpot(null)}>{w("Remove", "తీసేయండి", "ತೆಗೆಯಿರಿ")}</button></p>
          : <button type="button" className="btn btn-quiet btn-small" onClick={find}>📍 {w("Add where I'm standing", "నేను ఉన్న చోటు జోడించు", "ನಾನಿರುವ ಸ್ಥಳ ಸೇರಿಸಿ")}</button>}
        {spotNote && <p className="ci-small" role="status">{spotNote}</p>}</div>
      <div className="field"><label htmlFor="ci-contact">{w("Your phone (optional)", "మీ ఫోన్ (ఐచ్ఛికం)", "ನಿಮ್ಮ ಫೋನ್ (ಐಚ್ಛಿಕ)")}</label>
        <p className="help">{w("Only editors see it, to check with you. Never shown, and erased when the issue is fixed.", "మీతో సరిచూడటానికి ఎడిటర్లకు మాత్రమే. ఎప్పుడూ చూపించం, సమస్య తీరగానే తొలగిస్తాం.", "ನಿಮ್ಮೊಂದಿಗೆ ಪರಿಶೀಲಿಸಲು ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ. ಎಂದೂ ತೋರಿಸುವುದಿಲ್ಲ, ಸರಿಯಾದಾಗ ಅಳಿಸಲಾಗುತ್ತದೆ.")}</p>
        <input id="ci-contact" className="input" type="tel" autoComplete="tel" maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} /></div>
      <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> {w("I saw this myself, and any photo is mine.", "దీన్ని నేనే చూశాను, ఫోటో ఉంటే అది నాదే.", "ಇದನ್ನು ನಾನೇ ನೋಡಿದ್ದೇನೆ, ಫೋಟೋ ಇದ್ದರೆ ಅದು ನನ್ನದು.")}</label>
      {tried && !sure && <p className="field-error">{w("Please tick this.", "దీన్ని టిక్ చేయండి.", "ಇದನ್ನು ಟಿಕ್ ಮಾಡಿ.")}</p>}
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label></div>
      {m.isError && <p className="error-box" role="alert">{w("Couldn't send it.", "పంపలేకపోయాం.", "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ.")} {m.error.message}</p>}
      <div><button className="btn" disabled={m.isPending || photo.busy}>{m.isPending ? w("Sending…", "పంపుతోంది…", "ಕಳುಹಿಸುತ್ತಿದೆ…") : photo.busy ? w("Preparing the photo…", "ఫోటో సిద్ధమవుతోంది…", "ಫೋಟೋ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…") : w("Send for checking", "పరిశీలనకు పంపండి", "ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಿ")}</button></div>
    </form></div>;
}

export function MyIssues() {
  const { w } = useWords();
  const title = w("My reports", "నేను తెలిపినవి", "ನನ್ನ ವರದಿಗಳು");
  useTitle(title);
  const [params] = useSearchParams();
  const [keys, setKeys] = useState(myKeys);
  const [ref, setRef] = useState(params.get("ref") ?? ""), [code, setCode] = useState("");
  const add = useMutation({
    mutationFn: () => { const k = { reference: ref.trim().toUpperCase(), key: code.trim() }; return request<MyIssue>("/issues/mine", { body: k }).then(() => k); },
    onSuccess: (k) => { keepKey(k); setKeys(myKeys()); setRef(""); setCode(""); },
  });
  return <div className="wrap ci"><Crumbs here={title} /><h1>{title}</h1>
    {!keys.length && <p className="panel panel-mist">{w("No report has been sent from this phone.", "ఈ ఫోన్ నుంచి ఏ సమస్యా తెలపలేదు.", "ಈ ಫೋನ್‌ನಿಂದ ಯಾವುದೇ ವರದಿ ಕಳುಹಿಸಿಲ್ಲ.")} <Link to="/issues/report">{w("Report an issue", "సమస్య తెలియజేయండి", "ಸಮಸ್ಯೆ ತಿಳಿಸಿ")}</Link></p>}
    {keys.map((k) => <Mine key={k.reference} k={k} onGone={() => { dropKey(k.reference); setKeys(myKeys()); }} />)}
    <details className="ci-box"><summary><strong>{w("Open a report from another phone", "వేరే ఫోన్‌లో పంపినది తెరవండి", "ಬೇರೆ ಫೋನ್‌ನಿಂದ ಕಳುಹಿಸಿದ್ದನ್ನು ತೆರೆಯಿರಿ")}</strong></summary>
      <form className="form" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <div className="field"><label htmlFor="ci-ref">{w("Reference", "రిఫరెన్స్", "ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ")}</label><input id="ci-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="CIV-…" /></div>
        <div className="field"><label htmlFor="ci-code">{w("Private code", "ప్రైవేట్ కోడ్", "ಖಾಸಗಿ ಕೋಡ್")}</label><input id="ci-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" /></div>
        {add.isError && <p className="error-box" role="alert">{w("No report matches that reference and code.", "ఆ రిఫరెన్స్, కోడ్‌తో నివేదిక లేదు.", "ಆ ಉಲ್ಲೇಖ ಮತ್ತು ಕೋಡ್‌ಗೆ ವರದಿ ಇಲ್ಲ.")}</p>}
        <div><button className="btn" disabled={add.isPending || ref.trim().length < 5 || code.trim().length < 10}>{w("Open", "తెరవండి", "ತೆರೆಯಿರಿ")}</button></div>
      </form></details>
  </div>;
}

function Mine({ k, onGone }: { k: Key; onGone: () => void }) {
  const { w } = useWords();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-issue", k.reference], queryFn: () => request<MyIssue>("/issues/mine", { body: k }), retry: false });
  const [edit, setEdit] = useState(false);
  const refresh = (d?: MyIssue) => { if (d) qc.setQueryData(["my-issue", k.reference], d); void qc.invalidateQueries({ queryKey: ["issues"] }); void qc.invalidateQueries({ queryKey: ["issue"] }); };
  const state = useMutation({ mutationFn: (fixed: boolean) => request<MyIssue>("/issues/mine/state", { body: { ...k, fixed } }), onSuccess: (d, fixed) => { refresh(d); if (fixed) markGood(ooruSlug(), "fixed"); } });
  const gone = useMutation({ mutationFn: () => request("/issues/mine/withdraw", { body: k }), onSuccess: () => { refresh(); onGone(); } });
  const listed = q.data?.published_at != null;
  useEffect(() => { if (listed) markGood(ooruSlug(), "listed"); }, [listed]);
  if (q.isLoading) return <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />;
  if (!q.data) return <section className="ci-box"><strong>{k.reference}</strong>
    {q.error instanceof ApiError && q.error.status === 404
      ? <p>{w("This report is no longer kept: it was withdrawn, or its time ran out.", "ఈ నివేదిక ఇక లేదు: వెనక్కి తీసుకున్నారు, లేదా గడువు ముగిసింది.", "ಈ ವರದಿ ಈಗ ಇಲ್ಲ: ಹಿಂಪಡೆಯಲಾಗಿದೆ, ಅಥವಾ ಅವಧಿ ಮುಗಿದಿದೆ.")} <button type="button" className="btn btn-quiet btn-small" onClick={onGone}>{w("Remove from this phone", "ఈ ఫోన్ నుంచి తీసేయండి", "ಈ ಫೋನ್‌ನಿಂದ ತೆಗೆಯಿರಿ")}</button></p>
      : <p role="alert">{w("Couldn't load it. Check your connection.", "లోడ్ కాలేదు. ఇంటర్నెట్ చూడండి.", "ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ನೋಡಿ.")} <button type="button" className="btn btn-quiet btn-small" onClick={() => void q.refetch()}>{w("Try again", "మళ్లీ ప్రయత్నించండి", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button></p>}</section>;
  const i = q.data;
  const busy = state.isPending || gone.isPending;
  return <section className="ci-box" data-testid="mine">
    <h2>{kindIcon(i.kind)} {kindName(i.kind, w)}</h2>
    <p className="ci-small">{i.reference}</p>
    {i.editor_note && <p className="ci-note"><strong>{w("The editor asks:", "ఎడిటర్ అడిగినది:", "ಸಂಪಾದಕರು ಕೇಳಿದ್ದು:")}</strong> {i.editor_note}</p>}
    <Body i={i} />
    {edit ? <Correct i={i} k={k} onDone={(d) => { refresh(d); setEdit(false); }} onCancel={() => setEdit(false)} /> : <div className="ci-row">
      {i.status === "published" && <button type="button" className="btn" disabled={busy} onClick={() => state.mutate(true)}>✅ {w("It's fixed", "సరైంది", "ಸರಿಯಾಗಿದೆ")}</button>}
      {i.status === "fixed" && <button type="button" className="btn" disabled={busy} onClick={() => state.mutate(false)}>{w("It's still broken", "ఇంకా పాడైపోయే ఉంది", "ಇನ್ನೂ ಸರಿಯಾಗಿಲ್ಲ")}</button>}
      {i.status !== "fixed" && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setEdit(true)}>✏️ {w("Correct it", "సరిచేయండి", "ತಿದ್ದಿ")}</button>}
      <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => { if (window.confirm(w("Withdraw this report? It is deleted with its photo and history, and can't be brought back.",
        "ఈ నివేదిక వెనక్కి తీసుకోవాలా? ఫోటో, చరిత్రతో సహా తొలగిస్తాం, తిరిగి తేలేం.", "ಈ ವರದಿ ಹಿಂಪಡೆಯಬೇಕೇ? ಫೋಟೋ, ಇತಿಹಾಸದೊಂದಿಗೆ ಅಳಿಸಲಾಗುತ್ತದೆ, ಮರಳಿ ತರಲಾಗದು."))) gone.mutate(); }}>🗑️ {w("Withdraw it", "వెనక్కి తీసుకోండి", "ಹಿಂಪಡೆಯಿರಿ")}</button>
      {(i.status === "published" || i.status === "fixed") && <Link className="btn btn-quiet" to={`/issues/${i.id}`}>{w("See its page", "దాని పేజీ చూడండి", "ಅದರ ಪುಟ ನೋಡಿ")}</Link>}
    </div>}
    {(state.isError || gone.isError) && <p className="error-box" role="alert">{w("That didn't work. Try again.", "అది జరగలేదు. మళ్లీ ప్రయత్నించండి.", "ಅದು ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    <Alerts i={i} k={k} onDone={refresh} />
    {!edit && i.status !== "fixed" && <Complaint i={i} k={k} onDone={refresh} />}
  </section>;
}

function Alerts({ i, k, onDone }: { i: MyIssue; k: Key; onDone: (d: MyIssue) => void }) {
  const { w } = useWords();
  const on = useTurnOn<MyIssue>("/issues/mine/alerts", k, undefined, onDone);
  const off = useMutation({ mutationFn: () => request<MyIssue>("/issues/mine/alerts/off", { body: k }), onSuccess: onDone });
  return <div data-testid="issue-alert" style={{ margin: "12px 0" }}>
    {i.alert ? <p className="ci-small">🔔 {w("Your phone is told when an editor or an office does something with this report.", "ఎడిటర్ లేదా కార్యాలయం ఏదైనా చేస్తే మీ ఫోన్‌కు తెలుస్తుంది.", "ಸಂಪಾದಕರು ಅಥವಾ ಕಚೇರಿ ಏನಾದರೂ ಮಾಡಿದರೆ ನಿಮ್ಮ ಫೋನ್‌ಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ.")}{" "}
        <button type="button" className="btn btn-quiet btn-small" disabled={off.isPending} onClick={() => off.mutate()}>{w("Turn off", "ఆపండి", "ನಿಲ್ಲಿಸಿ")}</button></p>
      : <button type="button" className="btn btn-quiet btn-small" disabled={on.isPending} onClick={() => on.mutate()}>🔔 {w("Tell this phone when something changes", "మార్పు ఉంటే ఈ ఫోన్‌కు చెప్పండి", "ಬದಲಾವಣೆ ಆದರೆ ಈ ಫೋನ್‌ಗೆ ತಿಳಿಸಿ")}</button>}
    {(on.error ?? off.error) && <p className="error-box" role="alert">{(on.error ?? off.error)!.message}</p>}
  </div>;
}

function Correct({ i, k, onDone, onCancel }: { i: MyIssue; k: Key; onDone: (d: MyIssue) => void; onCancel: () => void }) {
  const { w } = useWords();
  const [kind, setKind] = useState<Kind | "">(i.kind), [place, setPlace] = useState(i.place), [details, setDetails] = useState(i.details), [area, setArea] = useState(i.area?.slug ?? "");
  const [noPhoto, setNoPhoto] = useState(false), [noSpot, setNoSpot] = useState(false), [tried, setTried] = useState(false);
  const m = useMutation({ mutationFn: () => request<MyIssue>("/issues/mine/correct", { body: { ...k, kind, place, details, area: area || null, remove_photo: noPhoto, remove_spot: noSpot } }), onSuccess: onDone });
  return <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (place.trim().length >= 3 && details.trim().length >= 10) m.mutate(); }}>
    <p className="ci-note">{w("An editor checks your new words again, so the issue leaves the site until then.", "మీ కొత్త మాటలను ఎడిటర్ మళ్లీ సరిచూస్తారు, అప్పటివరకు సమస్య సైట్‌లో కనిపించదు.", "ನಿಮ್ಮ ಹೊಸ ಮಾತನ್ನು ಸಂಪಾದಕರು ಮತ್ತೆ ಪರಿಶೀಲಿಸುತ್ತಾರೆ, ಅಲ್ಲಿಯವರೆಗೆ ಸಮಸ್ಯೆ ಸೈಟ್‌ನಲ್ಲಿ ಕಾಣುವುದಿಲ್ಲ.")}</p>
    <Words3 {...{ kind, setKind, place, setPlace, details, setDetails, area, setArea, tried }} />
    {i.photo && <label className="check"><input type="checkbox" checked={noPhoto} onChange={(e) => setNoPhoto(e.target.checked)} /> {w("Delete the photo", "ఫోటో తొలగించు", "ಫೋಟೋ ಅಳಿಸಿ")}</label>}
    {i.spot && <label className="check"><input type="checkbox" checked={noSpot} onChange={(e) => setNoSpot(e.target.checked)} /> {w("Delete the spot on the map", "మ్యాప్‌లోని చోటు తొలగించు", "ನಕ್ಷೆಯ ಸ್ಥಳ ಅಳಿಸಿ")}</label>}
    {m.isError && <p className="error-box" role="alert">{w("Couldn't send it.", "పంపలేకపోయాం.", "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ.")} {m.error.message}</p>}
    <div className="ci-row"><button className="btn" disabled={m.isPending}>{w("Send for checking", "పరిశీలనకు పంపండి", "ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಿ")}</button>
      <button type="button" className="btn btn-quiet" onClick={onCancel}>{w("Cancel", "రద్దు", "ರದ್ದು")}</button></div>
  </form>;
}

function Complaint({ i, k, onDone }: { i: MyIssue; k: Key; onDone: (d: MyIssue) => void }) {
  const { w } = useWords();
  const [office, setOffice] = useState(i.offices[0]?.key ?? ""), [number, setNumber] = useState(i.complaint_number ?? "");
  useEffect(() => setNumber(i.complaint_number ?? ""), [i.complaint_number]);
  const m = useMutation({ mutationFn: () => request<MyIssue>("/issues/mine/complaint", { body: { ...k, office, number: number.trim() || null } }), onSuccess: onDone });
  return <details><summary><strong>🏛️ {w("I complained officially too", "అధికారికంగా కూడా ఫిర్యాదు చేశాను", "ಅಧಿಕೃತವಾಗಿಯೂ ದೂರು ನೀಡಿದ್ದೇನೆ")}</strong></summary>
    <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="field"><label htmlFor={"co" + i.id}>{w("Where?", "ఎక్కడ?", "ಎಲ್ಲಿ?")}</label><select id={"co" + i.id} value={office} onChange={(e) => setOffice(e.target.value)}>{i.offices.map((o) => <option key={o.key} value={o.key}>{officeName(o, w)}</option>)}</select></div>
      <div className="field"><label htmlFor={"cn" + i.id}>{w("Complaint number (optional)", "ఫిర్యాదు నంబర్ (ఐచ్ఛికం)", "ದೂರು ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)")}</label>
        <p className="help">{w("Only you and the editors see the number. The page shows which office you told.", "నంబర్ మీకు, ఎడిటర్లకు మాత్రమే. ఏ కార్యాలయానికి చెప్పారో పేజీలో చూపిస్తాం.", "ಸಂಖ್ಯೆ ನಿಮಗೆ ಮತ್ತು ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ. ಯಾವ ಕಚೇರಿಗೆ ತಿಳಿಸಿದಿರಿ ಎಂದು ಪುಟ ತೋರಿಸುತ್ತದೆ.")}</p>
        <input id={"cn" + i.id} className="input" maxLength={60} value={number} onChange={(e) => setNumber(e.target.value)} /></div>
      {m.isSuccess && <p role="status">✓ {w("Saved", "సేవ్ అయింది", "ಉಳಿಸಲಾಗಿದೆ")}</p>}
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div><button className="btn btn-quiet" disabled={m.isPending}>{w("Save", "సేవ్ చేయండి", "ಉಳಿಸಿ")}</button></div>
    </form></details>;
}
