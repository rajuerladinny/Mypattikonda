import { useState } from "react";
import type { T3 } from "../../components/useT3";
import { DAYS, minutes, runs, takes, type Place, type Train } from "./data";
import { useTrainWords } from "./words";

const TABS: [string, T3][] = [["today", ["Today", "ఈరోజు", "ಇಂದು"]], ["tomorrow", ["Tomorrow", "రేపు", "ನಾಳೆ"]], ["any", ["Any day", "ఏ రోజైనా", "ಯಾವ ದಿನವಾದರೂ"]]];

/** One train in a list: when it leaves, its name, where it goes and the days it runs. */
export function Row({ train: t, places, to, tag, look, week }: { train: Train; places: Place[]; to?: string; tag?: string; look?: "gone" | "next"; week?: boolean }) {
  const { say, clock, days, trainName, heading } = useTrainWords();
  return <li className={look}>
    <strong>{clock(minutes((t.departs ?? t.arrives)!))}</strong>
    <span><b>{trainName(t)} · {t.number}</b>
      <small>{!t.departs ? say([`From ${t.origin}, ends here`, `${t.origin} నుంచి, ఇక్కడ ముగుస్తుంది`, `${t.origin} ಇಂದ, ಇಲ್ಲಿ ಕೊನೆ`])
        : heading(t, places, to)}</small>
      {week && t.days.length ? <span className="train-week">{DAYS.map((d, i) => <i key={i} className={runs(t, i) ? "on" : undefined}>{runs(t, i) ? say(d) : <s>{say(d)}</s>}</i>)}</span> : <small>{days(t)}</small>}
      {t.note && <small>{t.note}</small>}</span>
    {(tag || t.platform) && <em className={look === "gone" ? undefined : "up"}>{tag ?? say([`PF ${t.platform}`, `ప్లా. ${t.platform}`, `ಪ್ಲಾ. ${t.platform}`])}</em>}
  </li>;
}

/** Every train of a station, or those to one place: today, tomorrow or on any day. */
export function Board({ trains, places, to, now }: { trains: Train[]; places: Place[]; to?: string; now: { minute: number; day: number } }) {
  const { say, clock, long, trainName } = useTrainWords();
  const [tab, setTab] = useState("today"), [find, setFind] = useState("");
  const at = (t: Train) => minutes((t.departs ?? t.arrives)!);
  const word = find.trim().toLowerCase();
  const all = trains.filter((t) => (!to || t.goes.some((g) => g.to === to))
    && (!word || [t.number, t.name, t.name_te ?? "", t.origin, t.destination, ...t.goes.map((g) => g.place)].some((x) => x.toLowerCase().includes(word))))
    .sort((a, b) => at(a) - at(b));
  const on = (d: number) => all.filter((t) => runs(t, d));
  const today = on(now.day), next = today.find((t) => t.departs && at(t) >= now.minute);
  const list = tab === "any" ? all : tab === "tomorrow" ? on(now.day + 1) : to ? [...today, ...all.filter((t) => !runs(t, now.day))] : today;
  const timed = all.filter((t) => t.departs);
  const quick = to ? timed.map((t) => ({ t, m: takes(t, t.goes.find((g) => g.to === to)) })).filter((x) => x.m !== null).sort((a, b) => a.m! - b.m!)[0] : undefined;
  return <>
    <div className="crop-chips" role="group" aria-label={say(["Which day", "ఏ రోజు", "ಯಾವ ದಿನ"])}>{TABS.map(([k, w]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{say(w)}</button>)}</div>
    {!to && trains.length > 8 && <input type="search" className="market-find train-find" value={find} onChange={(e) => setFind(e.target.value)}
      placeholder={say(["Place or train number", "ఊరు లేదా రైలు నంబర్", "ಊರು ಅಥವಾ ರೈಲು ಸಂಖ್ಯೆ"])} aria-label={say(["Place or train number", "ఊరు లేదా రైలు నంబర్", "ಊರು ಅಥವಾ ರೈಲು ಸಂಖ್ಯೆ"])} />}
    <ul className="train-list" data-testid="train-list">{list.map((t) => {
      const out = tab === "today" && !runs(t, now.day), left = tab === "today" && !out && at(t) < now.minute;
      return <Row key={t.id} train={t} places={places} to={to} week={tab === "any"} look={out || left ? "gone" : tab === "today" && t === next ? "next" : undefined}
        tag={out ? say(["not today", "ఈరోజు లేదు", "ಇಂದು ಇಲ್ಲ"]) : left ? (t.departs ? say(["left", "వెళ్లిపోయింది", "ಹೊರಟಿದೆ"]) : say(["came", "వచ్చేసింది", "ಬಂದಿದೆ"])) : tab === "today" && t === next ? say(["next", "తదుపరి", "ಮುಂದಿನದು"]) : undefined} />;
    })}</ul>
    {!list.length && <p role="status">{word ? say(["No train matches.", "సరిపోలే రైలు లేదు.", "ಹೊಂದುವ ರೈಲು ಇಲ್ಲ."]) : say(["No train on this day.", "ఈ రోజు రైలు లేదు.", "ಈ ದಿನ ರೈಲು ಇಲ್ಲ."])}</p>}
    {to && timed.length > 1 && <section className="page-part page-dark" aria-labelledby="tknow-h"><h2 id="tknow-h">{say(["Good to know", "తెలుసుకోండి", "ತಿಳಿದಿರಲಿ"])}</h2>
      <dl className="market-facts">
        {quick && <div><dt>⚡ {say(["Quickest", "త్వరగా చేరేది", "ಬೇಗ ತಲುಪುವುದು"])}</dt><dd>{trainName(quick.t)} · {long(quick.m!)}</dd></div>}
        <div><dt>🌅 {say(["First of the day", "రోజులో మొదటిది", "ದಿನದ ಮೊದಲನೆಯದು"])}</dt><dd>{clock(at(timed[0]))}</dd></div>
        <div><dt>🌙 {say(["Last of the day", "రోజులో చివరిది", "ದಿನದ ಕೊನೆಯದು"])}</dt><dd>{clock(at(timed[timed.length - 1]))}</dd></div>
      </dl></section>}
  </>;
}
