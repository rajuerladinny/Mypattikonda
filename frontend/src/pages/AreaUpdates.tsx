import { appCut } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, request } from "../api";
import { AreaBar, areaName, useAreas, useMyArea } from "../components/AreaBar";
import { OutageAnswers, type Outage } from "../components/OutageAnswers";
import { ReportButton, ShareButton } from "../components/Share";
import { TownChip, type TownRef } from "../components/TownSelect";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { currentPush, isIOS, onPermissionChange, pushSupported, savePush, stopPush } from "../push";
import { formatShow, timeAgo, useTitle } from "../util";
import "./area-updates.css";

/* One feed of what is happening around you: outages, road changes, notices, clinic tokens, events and
   residents' posts. Every item says where it came from and when it expires; expired ones drop out while the
   page is open, too. */

const GROUPS = ["outage", "road", "notice", "clinic", "event", "post"] as const;
type Group = (typeof GROUPS)[number];
interface Item {
  id: string; group: Group; kind: string; area: TownRef | null; title_en: string; title_te: string | null;
  body_en: string | null; body_te: string | null; place: string | null; at: string; expires_at: string; expiry_given: boolean;
  upcoming: boolean; source_kind: "editor" | "resident" | "association" | "clinic" | "post"; source: string | null; url: string;
  token: { now: number | null; state: string; at: string | null } | null; report_id: number | null; outage?: Outage | null;
}
interface Feed { updated_at: string; items: Item[] }

const ICON: Record<string, string> = { power: "⚡", water: "💧", road: "🚧", health: "🩺", general: "📢", token: "🎫", lost: "🔎", found: "🔎", notice: "📌" };

function useT() {
  const { lang } = useLang();
  return (en: string, te: string, kn: string) => (lang === "kn" ? kn : lang === "te" ? te : en);
}

export function AreaUpdates() {
  const t = useT();
  const { t: tk } = useLang();
  const { town } = useOoru();
  const [params, setParams] = useSearchParams();
  const areas = useAreas();
  const [chosen] = useMyArea();
  // An area remembered on this phone that the city no longer lists means the whole city.
  const area = !areas.length || areas.some((a) => a.slug === chosen) ? chosen : "";
  const title = tk("nav.updates");
  useTitle(title);
  const q = useQuery({
    queryKey: ["area-updates", town.slug, area], refetchInterval: 60_000, refetchOnWindowFocus: true,
    queryFn: () => request<Feed>("/area-updates", { params: { area: area || undefined } }),
  });
  const [now, tick] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => tick(Date.now()), 20_000); return () => clearInterval(timer); }, []);

  const live = (q.data?.items ?? []).filter((i) => new Date(i.expires_at).getTime() > now);
  const label: Record<Group, string> = {
    outage: t("Outages", "కోతలు", "ವ್ಯತ್ಯಯಗಳು"), road: t("Roads", "రోడ్లు", "ರಸ್ತೆಗಳು"), notice: t("Notices", "ప్రకటనలు", "ಪ್ರಕಟಣೆಗಳು"),
    clinic: t("Clinics", "క్లినిక్‌లు", "ಕ್ಲಿನಿಕ್‌ಗಳು"), event: t("Events", "కార్యక్రమాలు", "ಕಾರ್ಯಕ್ರಮಗಳು"), post: t("Posts", "పోస్టులు", "ಪೋಸ್ಟ್‌ಗಳು"),
  };
  const show = GROUPS.find((g) => g === params.get("show"));
  const shown = live.filter((i) => !show || i.group === show);
  const chips = GROUPS.filter((g) => g === show || live.some((i) => i.group === g));
  const started = (i: Item) => !i.upcoming || new Date(i.at).getTime() <= now;
  const parts = [
    { id: "now", name: t("Now", "ఇప్పుడు", "ಈಗ"), items: shown.filter(started) },
    { id: "next", name: t("In the next 7 days", "రాబోయే 7 రోజుల్లో", "ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ"), items: shown.filter((i) => !started(i)) },
  ];
  return (
    <div className="wrap au" data-testid="area-updates">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{tk("nav.home")}</Link> / {title}</nav>
      <h1>{title}</h1>
      <p className="lead">{t(appCut("Outages, road changes, clinic tokens, events and residents' posts, each with its source and end time.", " clinic tokens,"),
        appCut("కోతలు, రోడ్డు మార్పులు, క్లినిక్ టోకెన్లు, కార్యక్రమాలు, ప్రజల పోస్టులు: ఆధారం, ముగిసే సమయంతో.", " క్లినిక్ టోకెన్లు,"),
        appCut("ವ್ಯತ್ಯಯಗಳು, ರಸ್ತೆ ಬದಲಾವಣೆ, ಕ್ಲಿನಿಕ್ ಟೋಕನ್, ಕಾರ್ಯಕ್ರಮ ಮತ್ತು ನಿವಾಸಿಗಳ ಪೋಸ್ಟ್‌ಗಳು: ಮೂಲ ಮತ್ತು ಮುಕ್ತಾಯ ಸಮಯದೊಂದಿಗೆ.", " ಕ್ಲಿನಿಕ್ ಟೋಕನ್,"))}</p>
      <AreaBar share="/updates" />
      <AreaAlerts area={area} />
      {chips.length > 0 && (
        <div className="au-chips" role="group" aria-label={t("Show", "చూపించు", "ತೋರಿಸಿ")}>
          {[undefined, ...chips].map((g) => (
            <button key={g ?? "all"} type="button" aria-pressed={show === g}
              onClick={() => setParams((p) => { const next = new URLSearchParams(p); if (g) next.set("show", g); else next.delete("show"); return next; }, { replace: true, preventScrollReset: true })}>
              {g ? label[g] : t("All", "అన్నీ", "ಎಲ್ಲಾ")} <span>{g ? live.filter((i) => i.group === g).length : live.length}</span></button>))}
        </div>)}
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.isError && <p className="error-box" role="alert">{q.data
        ? t("Couldn't refresh. The list below may be out of date.", "రిఫ్రెష్ కాలేదు. కింది జాబితా పాతది కావచ్చు.", "ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಕೆಳಗಿನ ಪಟ್ಟಿ ಹಳೆಯದಾಗಿರಬಹುದು.")
        : t("Couldn't load updates. Check your connection.", "సమాచారం లోడ్ కాలేదు. ఇంటర్నెట్ చూడండి.", "ಮಾಹಿತಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ.")}</p>}
      {q.data && shown.length === 0 && <p className="panel panel-mist" data-testid="au-empty">{t(
        "Nothing posted here right now. That doesn't mean there is no outage: check with the provider, or tell us what you see.",
        "ప్రస్తుతం ఇక్కడ సమాచారం లేదు. అంటే కోత లేదని కాదు: సంబంధిత సంస్థను అడగండి, లేదా మీరు చూసినది మాకు చెప్పండి.",
        "ಸದ್ಯ ಇಲ್ಲಿ ಯಾವುದೇ ಮಾಹಿತಿ ಇಲ್ಲ. ವ್ಯತ್ಯಯ ಇಲ್ಲ ಎಂದರ್ಥವಲ್ಲ: ಸೇವಾ ಸಂಸ್ಥೆಯನ್ನು ಕೇಳಿ ಅಥವಾ ನೀವು ಕಂಡದ್ದನ್ನು ತಿಳಿಸಿ.")}</p>}
      {parts.map((p) => p.items.length > 0 && (
        <section key={p.id} aria-labelledby={`au-${p.id}`}><h2 id={`au-${p.id}`}>{p.name}</h2>
          <ul className="au-list">{p.items.map((i) => <Row key={i.id} i={i} group={label[i.group]} started={started(i)} asOf={q.data!.updated_at} />)}</ul></section>))}
      <p className="btn-row au-foot"><Link className="btn btn-secondary" to="/report">📣 {t("Report a problem", "సమస్య తెలియజేయండి", "ಸಮಸ್ಯೆ ತಿಳಿಸಿ")}</Link>
        <Link className="btn btn-quiet" to="/issues">🛠️ {tk("nav.issues")}</Link>
        <Link className="btn btn-quiet" to="/notices">{tk("ntc.all")}</Link></p>
    </div>
  );
}

function Row({ i, group, started, asOf }: { i: Item; group: string; started: boolean; asOf: string }) {
  const t = useT();
  const { pick, locale } = useLang();
  const icon = ICON[i.kind] ?? "🎉";
  const token = i.token && (i.token.state === "paused"
    ? t(`Token ${i.token.now} · doctor away`, `టోకెన్ ${i.token.now} · డాక్టర్ బయటికి వెళ్లారు`, `ಟೋಕನ್ ${i.token.now} · ವೈದ್ಯರು ಹೊರಗಿದ್ದಾರೆ`)
    : t(`Token ${i.token.now} now`, `ఇప్పుడు టోకెన్ ${i.token.now}`, `ಈಗ ಟೋಕನ್ ${i.token.now}`));
  const title = pick(i.title_en, i.title_te);
  const body = pick(i.body_en ?? "", i.body_te);
  const end = formatShow(i.expires_at, locale);
  const begins = formatShow(i.at, locale);
  const when = i.group === "clinic" ? t(`Updated ${timeAgo(i.at, locale)} · today only`, `${timeAgo(i.at, locale)} నవీకరించారు · ఈరోజుకు మాత్రమే`, `${timeAgo(i.at, locale)} ನವೀಕರಿಸಲಾಗಿದೆ · ಇಂದಿಗೆ ಮಾತ್ರ`)
    : (started ? "" : t(`Starts ${begins} · `, `ప్రారంభం ${begins} · `, `ಆರಂಭ ${begins} · `))
      + (i.expiry_given ? t(`Ends ${end}`, `ముగింపు ${end}`, `ಮುಕ್ತಾಯ ${end}`)
        : t(`No end time given; leaves this list ${end}`, `ముగింపు సమయం ఇవ్వలేదు; ${end} న ఈ జాబితా నుండి వెళుతుంది`, `ಮುಕ್ತಾಯ ಸಮಯ ನೀಡಿಲ್ಲ; ${end} ಕ್ಕೆ ಈ ಪಟ್ಟಿಯಿಂದ ಹೋಗುತ್ತದೆ`));
  return (
    <li className={`au-item au-${i.group}`} data-testid="au-item">
      <span className="au-icon" aria-hidden="true">{icon}</span>
      <div>
        <p className="au-kind">{group} {i.area && <TownChip town={i.area} />}</p>
        <strong className="au-title"><Link to={i.url}>{title}</Link></strong>
        {token && <p className="au-token">{token}</p>}
        {i.place && <p className="small">📍 {i.place}</p>}
        {body && <p className="au-body">{body}</p>}
        {!i.outage?.back_at && <p className="small">🕒 {when}</p>}
        <p className="small muted">{t("Source", "ఆధారం", "ಮೂಲ")}: <Source i={i} /></p>
        {i.outage && i.report_id !== null && <OutageAnswers id={i.report_id} kind={i.kind} outage={i.outage} asOf={asOf} />}
        <div className="post-actions"><ShareButton text={[`${icon} ${title}`, token, i.place, when].filter(Boolean).join("\n")} path={i.url} />
          {i.report_id !== null && <ReportButton kind="notice" id={i.report_id} />}</div>
      </div>
    </li>
  );
}

function Source({ i }: { i: Item }) {
  const t = useT();
  if (i.source_kind === "association") return <>{i.source} ({t("residents' association", "నివాసితుల సంఘం", "ನಿವಾಸಿಗಳ ಸಂಘ")})</>;
  if (i.source_kind === "resident") return <>{t("a resident's report, published by an editor", "నివాసి తెలిపినది, ఎడిటర్ ప్రచురించారు", "ನಿವಾಸಿಯ ವರದಿ, ಸಂಪಾದಕರು ಪ್ರಕಟಿಸಿದ್ದಾರೆ")}</>;
  if (i.source_kind === "clinic") return <>{t("the clinic", "క్లినిక్", "ಕ್ಲಿನಿಕ್")}</>;
  if (i.source_kind === "post") return <>{t("a resident's post on the community board", "కమ్యూనిటీ బోర్డులో నివాసి పోస్టు", "ಸಮುದಾಯ ಫಲಕದಲ್ಲಿ ನಿವಾಸಿಯ ಪೋಸ್ಟ್")}</>;
  if (!i.source) return <>{t("Mana Ooru editors", "మన ఊరు ఎడిటర్లు", "ನಮ್ಮ ಊರು ಸಂಪಾದಕರು")}</>;
  if (/^https?:\/\/\S+$/.test(i.source)) {
    try { return <a href={i.source} target="_blank" rel="noopener noreferrer">{new URL(i.source).hostname} ↗</a>; } catch { /* not an address after all */ }
  }
  return <>{i.source}</>;
}

type Alerts = "loading" | "hidden" | "iphone" | "denied" | "off" | "error" | { topics: string[]; area: string };

/** Notice alerts for the chosen area: turn on, move to another area, or stop, without leaving the page.
 *  Other alerts this phone asked for (prices, weather…) are kept when only these are stopped. */
function AreaAlerts({ area }: { area: string }) {
  const t = useT();
  const { lang } = useLang();
  const areas = useAreas();
  const cfg = useQuery({ queryKey: ["push-config"], queryFn: api.pushConfig, staleTime: Infinity });
  const [state, setState] = useState<Alerts>("loading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => onPermissionChange(() => setAgain((n) => n + 1)), []);
  useEffect(() => {
    let gone = false;
    (async () => {
      if (!pushSupported()) return isIOS() ? "iphone" as const : "hidden" as const;
      if (Notification.permission === "denied") return "denied" as const;
      const sub = await currentPush();
      if (!sub) return "off" as const;
      const st = await api.pushStatus(sub.endpoint);
      return st.subscribed ? { topics: st.topics, area: st.area ?? "" } : "off" as const;
    })().catch(() => "error" as const).then((s) => { if (!gone) setState(s); });
    return () => { gone = true; };
  }, [again]);
  if (state === "loading" || state === "hidden" || !cfg.data) return null;

  const city = areas.length > 0;
  const name = (slug: string) => { const a = areas.find((x) => x.slug === slug); return a ? areaName(a, lang) : ""; };
  const saved = typeof state === "object" ? state : null;
  const on = !!saved?.topics.includes("notices");
  const act = async (fn: () => Promise<Alerts>) => {
    setBusy(true); setFailed(false);
    try { setState(await fn()); } catch { setFailed(true); } finally { setBusy(false); }
  };
  const start = () => act(async () => {
    const topics = [...new Set([...(saved?.topics ?? []), "notices"])];
    const r = await savePush(cfg.data!, topics, lang, area);
    return typeof r === "string" ? (r === "denied" ? "denied" : saved ?? "off") : { topics, area };
  });
  const stop = () => act(async () => {
    const rest = saved!.topics.filter((x) => x !== "notices");
    if (!rest.length) { await stopPush(); return "off"; }
    const r = await savePush(cfg.data!, rest, lang, saved!.area);
    return r === "denied" ? "denied" : { topics: rest, area: saved!.area };
  });
  const cityOnly = city && !(on ? saved!.area : area);
  return (
    <section className="au-alerts" aria-label={t("Phone alerts", "ఫోన్ అలర్ట్‌లు", "ಫೋನ್ ಎಚ್ಚರಿಕೆಗಳು")} data-testid="au-alerts">
      <p role="status">🔔 <strong>{on
        ? saved!.area ? t(`Notice alerts are on for ${name(saved!.area)}`, `${name(saved!.area)} ప్రకటనల అలర్ట్‌లు ఆన్‌లో ఉన్నాయి`, `${name(saved!.area)} ಪ್ರಕಟಣೆ ಎಚ್ಚರಿಕೆಗಳು ಆನ್ ಆಗಿವೆ`)
          : t("Notice alerts are on", "ప్రకటనల అలర్ట్‌లు ఆన్‌లో ఉన్నాయి", "ಪ್ರಕಟಣೆ ಎಚ್ಚರಿಕೆಗಳು ಆನ್ ಆಗಿವೆ")
        : t("Get power, water and road notices on this phone", "కరెంట్, నీరు, రోడ్డు ప్రకటనలు ఈ ఫోన్‌కు పొందండి", "ವಿದ್ಯುತ್, ನೀರು, ರಸ್ತೆ ಪ್ರಕಟಣೆಗಳನ್ನು ಈ ಫೋನ್‌ಗೆ ಪಡೆಯಿರಿ")}</strong></p>
      {cityOnly && <p className="small">{t("With no area chosen you get city-wide notices only. Choose your area above to get its own.",
        "ప్రాంతం ఎంచుకోకపోతే నగరమంతటికీ సంబంధించిన ప్రకటనలే వస్తాయి. మీ ప్రాంతానివి కావాలంటే పైన ఎంచుకోండి.",
        "ಪ್ರದೇಶ ಆಯ್ಕೆ ಮಾಡದಿದ್ದರೆ ನಗರವ್ಯಾಪಿ ಪ್ರಕಟಣೆಗಳು ಮಾತ್ರ ಬರುತ್ತವೆ. ನಿಮ್ಮ ಪ್ರದೇಶದವು ಬೇಕಿದ್ದರೆ ಮೇಲೆ ಆಯ್ಕೆಮಾಡಿ.")}</p>}
      {state === "iphone" ? <p className="small">{t("On iPhone, first add this site to your Home Screen, then open it from there.", "ఐఫోన్‌లో ముందుగా ఈ సైట్‌ను హోమ్ స్క్రీన్‌కు జోడించి, అక్కడి నుండి తెరవండి.", "ಐಫೋನ್‌ನಲ್ಲಿ ಮೊದಲು ಈ ಸೈಟ್ ಅನ್ನು ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ಗೆ ಸೇರಿಸಿ, ಅಲ್ಲಿಂದ ತೆರೆಯಿರಿ.")}</p>
        : state === "denied" ? <p className="small">{t("Notifications are blocked for this site. Allow them in your browser's site settings.", "ఈ సైట్‌కు నోటిఫికేషన్లు బ్లాక్ అయ్యాయి. బ్రౌజర్ సైట్ సెట్టింగ్‌లలో అనుమతించండి.", "ಈ ಸೈಟ್‌ಗೆ ಅಧಿಸೂಚನೆಗಳನ್ನು ತಡೆಯಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೈಟ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅನುಮತಿಸಿ.")}</p>
        : state === "error" ? <p className="small">{t("Couldn't check whether alerts are on.", "అలర్ట్‌లు ఆన్‌లో ఉన్నాయో లేదో తెలియలేదు.", "ಎಚ್ಚರಿಕೆಗಳು ಆನ್ ಆಗಿವೆಯೇ ಎಂದು ತಿಳಿಯಲಿಲ್ಲ.")} <Link to="/alerts">{t("Alert settings", "అలర్ట్ సెట్టింగ్‌లు", "ಎಚ್ಚರಿಕೆ ಸೆಟ್ಟಿಂಗ್")}</Link></p>
        : <div className="btn-row">
          {!on && <button type="button" className="btn btn-small" disabled={busy} onClick={start}>{area && city
            ? t(`Turn on for ${name(area)}`, `${name(area)} కోసం ఆన్ చేయండి`, `${name(area)}\u200cಗೆ ಆನ್ ಮಾಡಿ`) : t("Turn on", "ఆన్ చేయండి", "ಆನ್ ಮಾಡಿ")}</button>}
          {on && city && area !== saved!.area && <button type="button" className="btn btn-small" disabled={busy} onClick={start}>{area
            ? t(`Switch to ${name(area)}`, `${name(area)}కి మార్చండి`, `${name(area)}\u200cಗೆ ಬದಲಿಸಿ`) : t("Switch to city-wide only", "నగరమంతటికీ మాత్రమే మార్చండి", "ನಗರವ್ಯಾಪಿಗೆ ಮಾತ್ರ ಬದಲಿಸಿ")}</button>}
          {on && <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={stop}>{t("Stop these alerts", "ఈ అలర్ట్‌లు ఆపండి", "ಈ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನಿಲ್ಲಿಸಿ")}</button>}
          <Link className="btn btn-quiet btn-small" to="/alerts">{t("More alerts", "మరిన్ని అలర్ట్‌లు", "ಇನ್ನಷ್ಟು ಎಚ್ಚರಿಕೆಗಳು")}</Link>
        </div>}
      {failed && <p className="error-box" role="alert">{t("That didn't work. Check your connection and try again.", "పని చేయలేదు. ఇంటర్నెట్ చూసి మళ్లీ ప్రయత్నించండి.", "ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    </section>
  );
}
