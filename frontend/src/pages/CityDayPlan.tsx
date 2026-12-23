import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { PlaceCard } from "../api";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import "./cityDayPlan.css";

const limit = 6;

function read(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((s): s is string => typeof s === "string") : [];
  } catch { return []; }
}

export function CityDayPlan({ places }: { places: PlaceCard[] }) {
  const { town } = useOoru();
  const { pick, lang } = useLang();
  const [params] = useSearchParams();
  const incoming = params.get("stops");
  const shared = incoming !== null;
  const key = "mana:day:v1:" + town.slug;
  const [saved, setSaved] = useState(() => read(key));
  const [temporary, setTemporary] = useState(false);
  const bySlug = new Map(places.map(p => [p.slug, p]));
  // Never resolve an arbitrary shared slug outside this town's visible guide.
  const requested = incoming === null ? saved : incoming.slice(0, 1500).split(",");
  const ids = [...new Set(requested)].filter(s => bySlug.has(s)).slice(0, limit);
  const stops = ids.map(s => bySlug.get(s)!);
  const name = (p: PlaceCard) => pick(p.name_en, p.name_te);
  const title = pick(town.name_en, town.name_te) + " · " + pick("Day plan", "ఒక రోజు పర్యటన");
  const text = [title, ...stops.map((p, i) => (i + 1) + ". " + name(p))].join("\n");
  function save(next: string[]) {
    setSaved(next);
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setTemporary(false);
    } catch { setTemporary(true); }
  }
  function move(i: number, step: number) {
    const next = [...ids];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    save(next);
  }
  return <section className="city-day" aria-labelledby="city-day-title">
    <header>
      <h2 id="city-day-title">{shared ? pick("Shared day plan", "షేర్ చేసిన పర్యటన") : pick("Plan your day", "మీ రోజు ప్లాన్ చేయండి")}</h2>
      <span aria-live="polite">{ids.length} / {limit}</span>
    </header>
    {shared ? <Link to={"/visit?lang=" + lang}>{pick("Back to my plan", "నా ప్లాన్‌కి తిరిగి వెళ్ళు")}</Link>
      : <p>{temporary ? pick("Storage unavailable. Changes may be lost.", "మార్పులు సేవ్ కాలేదు.")
        : pick("Choose up to six stops. Saved on this device.", "ఆరు ప్రదేశాల వరకు ఎంచుకోండి. ఈ పరికరంలో సేవ్ అవుతుంది.")}</p>}
    {requested.some(s => !bySlug.has(s)) && <p role="status">{pick("Some stops are unavailable in this guide.", "కొన్ని ప్రదేశాలు ఈ గైడ్‌లో లేవు.")}</p>}
    <ol>
      {stops.map((p, i) => <li key={p.slug}>
        <Link to={"/visit/" + p.slug}>{name(p)}</Link>
        {!shared && <div>
          <button disabled={!i} aria-label={pick("Move up", "పైకి") + " · " + name(p)} onClick={() => move(i, -1)}>↑</button>
          <button disabled={i === ids.length - 1} aria-label={pick("Move down", "కిందకి") + " · " + name(p)} onClick={() => move(i, 1)}>↓</button>
          <button aria-label={pick("Remove", "తొలగించు") + " · " + name(p)} onClick={() => save(ids.filter(s => s !== p.slug))}>×</button>
        </div>}
      </li>)}
    </ol>
    {!shared && ids.length < Math.min(limit, places.length) && <select value="" aria-label={pick("Add a stop", "ప్రదేశం జోడించండి")}
      onChange={e => save([...ids, e.target.value])}>
      <option value="" disabled>{pick("+ Add a stop", "+ ప్రదేశం జోడించండి")}</option>
      {places.filter(p => !ids.includes(p.slug)).map(p => <option key={p.slug} value={p.slug}>{name(p)}</option>)}
    </select>}
    {ids.length > 0 && <ShareButton card="trip" path={"/visit?" + new URLSearchParams({stops: ids.join(",")})} text={text} />}
  </section>;
}
