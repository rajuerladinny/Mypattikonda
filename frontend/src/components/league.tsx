import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { trackShare } from "./shareCount";
import { shareLink } from "./shareLink";

/* The weekly town goal ("beat last week") and, once two or more towns are ranked, the town league.
   All numbers are anonymous finishes counted by the server; no names anywhere. */

interface Row { slug: string; name_en: string; name_te: string; plays: number; median_seconds: number | null; quiz_average: number | null }
interface League {
  enabled: boolean; week?: string; min_plays?: number; here?: string; plays?: number; last_plays?: number;
  league?: { towns: Record<string, Row>; most_played: string[]; sharpest: string[]; last_week: { most_played: { en: string; te: string }; sharpest: { en: string; te: string } | null } | null } | null;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const MEDAL = ["🥇", "🥈", "🥉"];

export function TownLeague({ dark = false }: { dark?: boolean }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["league"], queryFn: () => request<League>("/games/league"), staleTime: 60_000 });
  const [board, setBoard] = useState<"most" | "sharp">("most");
  const d = q.data;
  if (!d?.enabled) return null;
  const plays = d.plays ?? 0, last = d.last_plays ?? 0, min = d.min_plays ?? 5;
  const tname = lang === "kn" ? town.name_en : pick(town.name_en, town.name_te);
  const nm = (x: { en: string; te: string } | Row) => ("en" in x ? (lang === "en" ? x.en : x.te) : (lang === "en" ? x.name_en : x.name_te));
  const lg = d.league;
  const order = lg ? (board === "most" ? lg.most_played : lg.sharpest) : [];
  const share = `🏆 ${say(`Help ${town.name_en} climb the town league!`, `ఊరి లీగ్‌లో ${town.name_te} పైకి రావాలి!`, `ಊರಿನ ಲೀಗ್‌ನಲ್ಲಿ ${town.name_en} ಮೇಲೆ ಬರಲಿ!`)} 🧩 ${shareLink("/play", lang)}`;
  // No goal and no league until there's something real to show
  if (!lg && last < min && plays < min) return null;

  return (
    <section className={`lg ${dark ? "lg-dark" : ""}`} aria-labelledby="lg-h">
      <h2 id="lg-h">🎯 {say(`${tname} this week`, `ఈ వారం ${tname}`, `ಈ ವಾರ ${tname}`)}</h2>
      {last >= min ? (
        <>
          <p className="lg-goal">{plays > last
            ? say(`🎉 We beat last week! ${plays} plays against ${last}.`, `🎉 గత వారాన్ని దాటేశాం! ${last}కి బదులు ${plays} ఆటలు.`, `🎉 ಕಳೆದ ವಾರ ಮೀರಿಸಿದೆವು! ${last} ಬದಲು ${plays} ಆಟ.`)
            : say(`Beat last week: ${plays} of ${last} plays`, `గత వారాన్ని దాటాలి: ${last}లో ${plays} ఆటలు`, `ಕಳೆದ ವಾರ ಮೀರಿಸಿ: ${last}ರಲ್ಲಿ ${plays} ಆಟ`)}</p>
          <div className="lg-bar" role="progressbar" aria-valuemin={0} aria-valuemax={last} aria-valuenow={Math.min(plays, last)}>
            <span style={{ width: `${Math.min(100, Math.round((plays / last) * 100))}%` }} /></div>
        </>
      ) : <p className="lg-goal">👥 {say(`${plays} plays so far this week`, `ఈ వారం ఇప్పటివరకు ${plays} ఆటలు`, `ಈ ವಾರ ಇಲ್ಲಿಯವರೆಗೆ ${plays} ಆಟ`)}</p>}

      {lg && (
        <>
          <div className="lg-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={board === "most"} onClick={() => setBoard("most")}>👥 {say("Most played", "ఎక్కువ ఆడినవి", "ಹೆಚ್ಚು ಆಡಿದ")}</button>
            {lg.sharpest.length > 1 && <button type="button" role="tab" aria-selected={board === "sharp"} onClick={() => setBoard("sharp")}>⚡ {say("Sharpest", "చురుకైనవి", "ಚುರುಕಾದ")}</button>}
          </div>
          <ol className="lg-table">
            {order.map((slug, i) => {
              const r = lg.towns[slug];
              return (
                <li key={slug} className={slug === d.here ? "me" : ""}>
                  <span className="lg-rank">{MEDAL[i] ?? i + 1}</span>
                  <span className="lg-town">{nm(r)}</span>
                  <strong>{board === "most" ? `${r.plays}` : clock(r.median_seconds!)}</strong>
                </li>);
            })}
          </ol>
          <p className="small muted lg-last">{board === "most"
            ? say(`Games finished this week (towns with ${min}+ are ranked)`, `ఈ వారం పూర్తైన ఆటలు (${min}+ ఉన్న ఊళ్లకే ర్యాంకు)`, `ಈ ವಾರ ಮುಗಿದ ಆಟಗಳು (${min}+ ಇರುವ ಊರುಗಳಿಗೆ ಮಾತ್ರ ಶ್ರೇಣಿ)`)
            : say("Middle time to solve the daily word this week", "ఈ వారం రోజువారీ పదానికి మధ్యస్థ సమయం", "ಈ ವಾರ ದಿನದ ಪದಕ್ಕೆ ಮಧ್ಯಮ ಸಮಯ")}</p>
          {lg.last_week && <p className="small lg-last">🏆 {say("Last week", "గత వారం", "ಕಳೆದ ವಾರ")}: {nm(lg.last_week.most_played)}
            {lg.last_week.sharpest && <> · ⚡ {nm(lg.last_week.sharpest)}</>}</p>}
        </>)}
      <button type="button" className="lg-share" onClick={() => {
        trackShare("league");
        if (navigator.share) navigator.share({ text: share }).catch(() => {});
        else window.open(`https://wa.me/?text=${encodeURIComponent(share)}`, "_blank", "noopener");
      }}>📤 {say("Bring more players", "ఇంకా మందిని పిలవండి", "ಇನ್ನಷ್ಟು ಆಟಗಾರರನ್ನು ಕರೆಯಿರಿ")}</button>
    </section>);
}
