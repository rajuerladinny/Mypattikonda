import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { timeAgo } from "../util";

/** "Pattikonda live": one stream of notices, prices, exams, events, board posts and cricket/cinema
 *  headlines. Refreshes every minute; new items glow briefly. Urgent items stay pinned on top. */

export interface LiveItem {
  id: string; kind: Kind; at: string; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null;
  url: string | null; external: boolean; source: string | null; pinned: boolean; upcoming: boolean; tag: string | null; lang: string | null;
}
type Kind = "notice" | "weather" | "price" | "exam" | "event" | "board" | "job" | "wish" | "condolence" | "localnews" | "sport" | "bus" | "cricket" | "cinema";
type Filter = "all" | "town" | "cricket" | "cinema";

const LOOK: Record<Kind, { icon: string; en: string; te: string }> = {
  notice: { icon: "📢", en: "Notice", te: "ప్రకటన" },
  weather: { icon: "🌧️", en: "Weather", te: "వాతావరణం" },
  price: { icon: "🍅", en: "Market", te: "మార్కెట్" },
  exam: { icon: "📝", en: "Exams", te: "పరీక్షలు" },
  event: { icon: "🎉", en: "Event", te: "కార్యక్రమం" },
  board: { icon: "📌", en: "Board", te: "బోర్డు" },
  job: { icon: "💼", en: "Job", te: "ఉద్యోగం" },
  wish: { icon: "🎂", en: "Wishes", te: "శుభాకాంక్షలు" },
  condolence: { icon: "🙏", en: "Condolence", te: "శ్రద్ధాంజలి" },
  localnews: { icon: "📰", en: "Local news", te: "ఊరి వార్త" },
  sport: { icon: "🏆", en: "Tournament", te: "టోర్నమెంట్" },
  bus: { icon: "🚌", en: "Bus", te: "బస్సు" },
  cricket: { icon: "🏏", en: "Cricket", te: "క్రికెట్" },
  cinema: { icon: "🎬", en: "Cinema", te: "సినిమా" },
};
const NOTICE_ICON: Record<string, string> = { power: "⚡", water: "💧", road: "🚧", health: "🩺" };

const FILTERS: { k: Filter; en: string; te: string }[] = [
  { k: "all", en: "All", te: "అన్నీ" },
  { k: "town", en: "Town", te: "ఊరు" },
  { k: "cricket", en: "Cricket", te: "క్రికెట్" },
  { k: "cinema", en: "Cinema", te: "సినిమా" },
];
const SEEN_KEY = "ptk-live-seen";

export function LiveFeed() {
  const { pick, locale } = useLang();
  const [filter, setFilter] = useState<Filter>("all");
  const [showAll, setShowAll] = useState(false);
  const q = useQuery({
    queryKey: ["live"], queryFn: () => request<{ updated_at: string; items: LiveItem[] }>("/live"),
    refetchInterval: 60_000, refetchOnWindowFocus: true,
  });
  // Items that arrived since the visitor last looked get a short highlight.
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!q.data) return;
    const ids = q.data.items.map((i) => i.id);
    if (seen.current === null) {
      let prev: string[] = [];
      try { prev = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"); } catch { /* none */ }
      seen.current = new Set(prev);
    }
    const newOnes = seen.current.size ? ids.filter((id) => !seen.current!.has(id)) : [];
    setFresh(new Set(newOnes));
    ids.forEach((id) => seen.current!.add(id));
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(0, 80))); } catch { /* private mode */ }
    const t = setTimeout(() => setFresh(new Set()), 6000);
    return () => clearTimeout(t);
  }, [q.data]);
  // Re-render every 30 s so "5 min ago" stays right.
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);

  const all = q.data?.items ?? [];
  const isNews = (i: LiveItem) => i.kind === "cricket" || i.kind === "cinema";
  // "All" keeps town news in front: only the 3 newest cricket and 3 newest cinema headlines join it.
  const topNews = new Set([...all.filter((i) => i.kind === "cricket").slice(0, 3), ...all.filter((i) => i.kind === "cinema").slice(0, 3)].map((i) => i.id));
  const items = all.filter((i) =>
    filter === "all" ? !isNews(i) || topNews.has(i.id) : filter === "town" ? !isNews(i) : i.kind === filter);
  const shown = showAll ? items : items.slice(0, 8);

  return (
    <section className="live panel" aria-labelledby="live-h">
      <div className="live-head">
        <h2 id="live-h"><span className="live-dot" aria-hidden="true" /> {pick("Pattikonda live", "పత్తికొండ లైవ్")}</h2>
        {q.data && <span className="small muted" aria-live="polite">{pick("Updated", "నవీకరణ")} {timeAgo(q.data.updated_at, locale)}</span>}
      </div>
      <div className="seg live-filters" role="group" aria-label={pick("Show", "చూపించు")}>
        {FILTERS.map((f) => (
          <button key={f.k} type="button" aria-pressed={filter === f.k} onClick={() => { setFilter(f.k); setShowAll(false); }}>{pick(f.en, f.te)}</button>
        ))}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 260, marginTop: 12 }} aria-hidden="true" />}
      {q.isError && <p className="muted">{pick("The live feed couldn't load. It will try again in a minute.", "లైవ్ ఫీడ్ లోడ్ కాలేదు. ఒక నిమిషంలో మళ్లీ ప్రయత్నిస్తుంది.")}</p>}
      {q.data && items.length === 0 && <p className="muted" style={{ marginTop: 12 }}>{pick("All quiet right now.", "ప్రస్తుతం కొత్తగా ఏమీ లేదు.")}</p>}
      <ol className="live-list">
        {shown.map((i) => <LiveRow key={i.id} i={i} fresh={fresh.has(i.id)} />)}
      </ol>
      {items.length > shown.length && (
        <button type="button" className="btn btn-quiet live-more" onClick={() => setShowAll(true)}>{pick(`Show ${items.length - shown.length} more`, `మరో ${items.length - shown.length} చూపించు`)}</button>
      )}
      {(filter === "cricket" || filter === "cinema") && (
        <p className="small muted" style={{ margin: "8px 0 0" }}>{pick("Headlines link to the original publisher.", "శీర్షికలు అసలు ప్రచురణకర్తకు లింక్ అవుతాయి.")} <Link to={`/news/${filter}`}>{pick("More", "మరిన్ని")} →</Link></p>
      )}
    </section>
  );
}

function LiveRow({ i, fresh }: { i: LiveItem; fresh: boolean }) {
  const { pick, locale } = useLang();
  const look = LOOK[i.kind] ?? LOOK.notice;
  const icon = (i.kind === "notice" && i.tag && NOTICE_ICON[i.tag]) || (i.kind === "bus" && i.tag === "cancelled" ? "⛔" : "") || (i.kind === "sport" && i.tag === "live" ? "🔴" : "") || look.icon;
  const title = pick(i.title_en, i.title_te);
  const body = pick(i.body_en ?? "", i.body_te);
  const when = i.upcoming ? pick("Coming up", "త్వరలో") : timeAgo(i.at, locale);
  const inner = (
    <>
      <span className={`live-icon k-${i.kind}`} aria-hidden="true">{icon}</span>
      <span className="live-text">
        <span className="live-meta">
          {i.pinned && <span className="live-pin">{pick("Now", "ఇప్పుడు")}</span>}
          <span>{pick(look.en, look.te)}</span><span aria-hidden="true">·</span><time dateTime={i.at}>{when}</time>
          {i.source && <><span aria-hidden="true">·</span><span>{i.source}</span></>}
        </span>
        <span className="live-title" lang={i.lang === "te" ? "te" : undefined}>{title}</span>
        {body && <span className="live-body">{body}</span>}
      </span>
      {i.external && <span className="live-out" aria-hidden="true">↗</span>}
    </>
  );
  const cls = `live-row${i.pinned ? " is-pinned" : ""}${fresh ? " is-fresh" : ""}`;
  return (
    <li>
      {i.url && i.external ? <a className={cls} href={i.url} target="_blank" rel="noopener noreferrer">{inner}</a>
        : i.url ? <Link className={cls} to={i.url}>{inner}</Link> : <div className={cls}>{inner}</div>}
    </li>
  );
}
