import { RemindMe } from "../components/remind";
import { TownLeague } from "../components/league";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { BADGES, clearMine, type Contest, type Group, LEVELS, progress } from "../components/badges";
import { contestDevice } from "../components/contest";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { useTitle } from "../util";
import { trackShare } from "../components/shareCount";
import { shareLink } from "../components/shareLink";

/* "My badges": streaks, scores and badges from the games, kept on this phone only (no account). */

const GROUP_PATH: Record<Group, string | null> = { padham: "/play", quiz: "/quiz", contest: "/photo-contest", explore: null, issues: "/issues" };

export function Me() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const { has } = useSections();
  useTitle(say("My badges", "నా బ్యాడ్జ్‌లు", "ನನ್ನ ಬ್ಯಾಡ್ಜ್‌ಗಳು"));
  const [cleared, setCleared] = useState(0);
  const device = contestDevice();
  const c = useQuery({ queryKey: ["contest-me", device], enabled: has("/photo-contest"),
    queryFn: () => request<Contest & { enabled: boolean }>("/contest/me", { params: { device } }) });
  const contest = c.data?.enabled ? c.data : null;
  const p = useMemo(() => progress(town.slug, contest), [town.slug, contest, cleared]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = BADGES.filter((b) => GROUP_PATH[b.group] === null || has(GROUP_PATH[b.group]!));
  const earned = shown.filter((b) => b.have(p) >= b.need);
  const points = earned.reduce((a, b) => a + b.points, 0);
  const level = [...LEVELS].reverse().find((l) => points >= l.at)!;
  const next = LEVELS.find((l) => l.at > points);
  const pct = next ? Math.round(((points - level.at) / (next.at - level.at)) * 100) : 100;
  const name = (x: { en: string; te: string; kn: string }) => say(x.en, x.te, x.kn);
  const share = `${level.emoji} ${say(`I'm a ${level.en} on Mana Ooru`, `మన ఊరులో నేను ${level.te}`, `ಮನ ಊರಿನಲ್ಲಿ ನಾನು ${level.kn}`)} · ${earned.map((b) => b.emoji).join("")} (${earned.length}/${shown.length})\n${shareLink("/play", lang)}`;

  return (
    <div className="wrap me">
      <section className="me-hero">
        <span aria-hidden="true" className="me-level-emoji">{level.emoji}</span>
        <div className="me-hero-text">
          <p className="me-kicker">{say("My badges", "నా బ్యాడ్జ్‌లు", "ನನ್ನ ಬ್ಯಾಡ್ಜ್‌ಗಳು")} · {lang === "kn" ? town.name_en : pick(town.name_en, town.name_te)}</p>
          <h1>{name(level)}</h1>
          <div className="me-bar" aria-label={`${points} points`}><span style={{ width: `${pct}%` }} /></div>
          <p className="small">⚡ {points} {say("points", "పాయింట్లు", "ಅಂಕಗಳು")}{next && <> · {say(`${next.at - points} to ${next.en}`, `${next.te}కు ఇంకా ${next.at - points}`, `${next.kn}ಗೆ ಇನ್ನು ${next.at - points}`)} {next.emoji}</>}</p>
        </div>
      </section>

      <ul className="me-stats">
        {has("/play") && <><li><strong>🔥 {p.streak}</strong><span>{say("day streak", "రోజుల వరుస", "ದಿನಗಳ ಸರಣಿ")}</span></li>
          <li><strong>🏅 {p.best}</strong><span>{say("best streak", "ఉత్తమ వరుస", "ಉತ್ತಮ ಸರಣಿ")}</span></li>
          <li><strong>🧩 {p.solved}</strong><span>{say("words solved", "పూర్తి చేసిన పదాలు", "ಬಿಡಿಸಿದ ಪದಗಳು")}</span></li></>}
        {has("/quiz") && <li><strong>🧠 {p.quizAverage ?? "–"}</strong><span>{say("quiz average /5", "క్విజ్ సగటు /5", "ಕ್ವಿಜ್ ಸರಾಸರಿ /5")}</span></li>}
        <li><strong>🧭 {p.seen}</strong><span>{say("sections explored", "చూసిన విభాగాలు", "ನೋಡಿದ ವಿಭಾಗಗಳು")}</span></li>
        {contest && <li><strong>🏆 {p.wins}</strong><span>{say("contest wins", "పోటీ విజయాలు", "ಸ್ಪರ್ಧೆ ಗೆಲುವು")}</span></li>}
      </ul>

      <h2>{say(`Badges ${earned.length}/${shown.length}`, `బ్యాడ్జ్‌లు ${earned.length}/${shown.length}`, `ಬ್ಯಾಡ್ಜ್‌ಗಳು ${earned.length}/${shown.length}`)}</h2>
      <ul className="me-badges">
        {shown.map((b) => {
          const have = Math.min(b.have(p), b.need);
          const done = have >= b.need;
          const path = GROUP_PATH[b.group];
          const body = (<>
            <span aria-hidden="true" className="me-badge-emoji">{done ? b.emoji : "🔒"}</span>
            <strong>{name(b)}</strong>
            <span className="small">{say(...b.how)}</span>
            {!done && b.need > 1 && <span className="me-mini"><span style={{ width: `${(have / b.need) * 100}%` }} /></span>}
            {!done && b.need > 1 && <span className="small muted">{have}/{b.need}</span>}
            {done && <span className="me-pts">+{b.points}</span>}
          </>);
          return <li key={b.id} className={done ? "on" : ""}>{!done && path ? <Link to={path}>{body}</Link> : <div>{body}</div>}</li>;
        })}
      </ul>

      <div className="btn-row" style={{ marginTop: 20 }}>
        <button type="button" className="btn me-share" onClick={() => {
          trackShare("padham");
          if (navigator.share) navigator.share({ text: share }).catch(() => {});
          else window.open(`https://wa.me/?text=${encodeURIComponent(share)}`, "_blank", "noopener");
        }}>📤 {say("Show off", "షేర్ చేయండి", "ಹಂಚಿಕೊಳ್ಳಿ")}</button>
        {has("/play") && <Link className="btn btn-quiet" to="/play">🧩 {say("Today's word", "నేటి పదం", "ಇಂದಿನ ಪದ")}</Link>}
        {has("/quiz") && <Link className="btn btn-quiet" to="/quiz">🧠 {say("Town quiz", "ఊరి క్విజ్", "ಊರಿನ ಕ್ವಿಜ್")}</Link>}
      </div>
      <p><Link to="/invite">💌 {say("Invite neighbours", "ఇరుగుపొరుగును ఆహ్వానించండి", "ನೆರೆಹೊರೆಯವರನ್ನು ಆಹ್ವಾನಿಸಿ")} →</Link></p>
      <TownLeague />
      <RemindMe />
      <p className="small muted" style={{ marginTop: 20 }}>🔒 {say("Kept on this phone only: no account, nothing sent to us. Clearing the browser's data, or a new phone, starts again.",
        "ఇది ఈ ఫోన్‌లో మాత్రమే ఉంటుంది: ఖాతా లేదు, మాకు ఏమీ పంపబడదు. బ్రౌజర్ డేటా తొలగిస్తే లేదా కొత్త ఫోన్‌లో మళ్లీ మొదలవుతుంది.",
        "ಇದು ಈ ಫೋನ್‌ನಲ್ಲಿ ಮಾತ್ರ: ಖಾತೆ ಇಲ್ಲ, ನಮಗೆ ಏನೂ ಕಳುಹಿಸುವುದಿಲ್ಲ. ಬ್ರೌಸರ್ ಡೇಟಾ ಅಳಿಸಿದರೆ ಅಥವಾ ಹೊಸ ಫೋನ್‌ನಲ್ಲಿ ಮತ್ತೆ ಆರಂಭ.")}
        {" "}<button type="button" className="linklike" onClick={() => {
          if (confirm(say("Clear your streaks, scores and badges on this phone?", "ఈ ఫోన్‌లో మీ వరుసలు, స్కోర్లు, బ్యాడ్జ్‌లు తొలగించాలా?", "ಈ ಫೋನ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಸರಣಿ, ಸ್ಕೋರ್, ಬ್ಯಾಡ್ಜ್ ಅಳಿಸಬೇಕೇ?"))) { clearMine(town.slug); setCleared((n) => n + 1); }
        }}>{say("Clear", "తొలగించు", "ಅಳಿಸು")}</button></p>
    </div>);
}
