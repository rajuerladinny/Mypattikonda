import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { siteUrl } from "../ooru";
import { trackShare } from "./shareCount";
import { useLang } from "../i18n";
import { timeAgo } from "../util";

/** "Pattikonda live": one stream of notices, prices, exams, events, board posts and cricket/cinema
 *  headlines. Refreshes every minute; new items glow briefly. Urgent items stay pinned on top. */

export interface LiveItem {
  id: string; kind: Kind; at: string; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null;
  url: string | null; external: boolean; source: string | null; pinned: boolean; upcoming: boolean; tag: string | null; lang: string | null;
}
type Kind = "notice" | "weather" | "price" | "exam" | "event" | "board" | "job" | "wish" | "condolence" | "localnews" | "sport" | "bus" | "offer" | "missing" | "question" | "poll" | "cricket" | "cinema" | "tirumala" | "welcome";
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
  offer: { icon: "🏷️", en: "Offer", te: "ఆఫర్" },
  missing: { icon: "🔎", en: "Missing", te: "తప్పిపోయారు" },
  question: { icon: "🙋", en: "Answered", te: "జవాబు వచ్చింది" },
  poll: { icon: "🗳️", en: "Poll", te: "అభిప్రాయ సేకరణ" },
  cricket: { icon: "🏏", en: "Cricket", te: "క్రికెట్" },
  cinema: { icon: "🎬", en: "Cinema", te: "సినిమా" },
  tirumala: { icon: "🛕", en: "Tirumala", te: "తిరుమల" },
  welcome: { icon: "👋", en: "Mana Ooru", te: "మన ఊరు" },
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
    <section className="live rounded-3xl border border-clay bg-white p-5 shadow-card sm:p-6" aria-labelledby="live-h">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="live-h" className="m-0 flex items-center gap-2.5 text-[1.5rem]"><span className="live-dot" aria-hidden="true" /> {pick("{town} live", "{townTe} లైవ్")}</h2>
        {q.data && <span className="text-sm text-ink-2" aria-live="polite">{pick("Updated", "నవీకరణ")} {timeAgo(q.data.updated_at, locale)}</span>}
      </div>
      <div className="mt-4 mb-2 flex flex-wrap gap-2" role="group" aria-label={pick("Show", "చూపించు")}>
        {FILTERS.map((f) => (
          <button key={f.k} type="button" aria-pressed={filter === f.k} onClick={() => { setFilter(f.k); setShowAll(false); }}
            className={`min-h-10 cursor-pointer rounded-full border px-4 font-semibold transition ${filter === f.k
              ? "border-leaf-700 bg-leaf-700 text-white shadow-sm" : "border-clay bg-cream text-ink hover:border-leaf-200 hover:bg-leaf-50"}`}>{pick(f.en, f.te)}</button>
        ))}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 260, marginTop: 12 }} aria-hidden="true" />}
      {q.isError && <p className="muted">{pick("The live feed couldn't load. It will try again in a minute.", "లైవ్ ఫీడ్ లోడ్ కాలేదు. ఒక నిమిషంలో మళ్లీ ప్రయత్నిస్తుంది.")}</p>}
      {q.data && items.length === 0 && <p className="muted" style={{ marginTop: 12 }}>{pick("All quiet right now.", "ప్రస్తుతం కొత్తగా ఏమీ లేదు.")}</p>}
      <ol className="m-0 mt-2 grid list-none gap-1 p-0">
        {shown.map((i) => <LiveRow key={i.id} i={i} fresh={fresh.has(i.id)} />)}
      </ol>
      {items.length > shown.length && (
        <button type="button" onClick={() => setShowAll(true)}
          className="mt-3 min-h-11 w-full cursor-pointer rounded-full border border-clay bg-cream font-semibold text-leaf-700 transition hover:bg-leaf-50">
          {pick(`Show ${items.length - shown.length} more`, `మరో ${items.length - shown.length} చూపించు`)} ↓</button>
      )}
      {(filter === "all" || filter === "town") && (
        <p className="small" style={{ margin: "10px 0 0" }}><Link to="/report">📣 {pick("Power cut, no water, road blocked? Report it", "కరెంట్ పోయిందా, నీళ్లు రాలేదా, రోడ్డు మూసేశారా? తెలియజేయండి")} →</Link></p>
      )}
      {(filter === "cricket" || filter === "cinema") && (
        <p className="small muted" style={{ margin: "8px 0 0" }}>{pick("Headlines link to the original publisher.", "శీర్షికలు అసలు ప్రచురణకర్తకు లింక్ అవుతాయి.")} <Link to={`/news/${filter}`}>{pick("More", "మరిన్ని")} →</Link></p>
      )}
    </section>
  );
}

/** Icon tile colour for each kind of item. */
const TINT: Partial<Record<Kind, string>> = {
  notice: "bg-turmeric-100", weather: "bg-sky-100", price: "bg-tomato-100", exam: "bg-violet-100", event: "bg-pink-100",
  board: "bg-leaf-100", job: "bg-leaf-100", wish: "bg-pink-100", condolence: "bg-stone-200", localnews: "bg-turmeric-50",
  sport: "bg-leaf-50", bus: "bg-tomato-50", offer: "bg-turmeric-100", missing: "bg-tomato-100", question: "bg-leaf-50", poll: "bg-sand", cricket: "bg-leaf-50", cinema: "bg-stone-100",
  tirumala: "bg-turmeric-100", welcome: "bg-leaf-100",
};

function LiveRow({ i, fresh }: { i: LiveItem; fresh: boolean }) {
  const { pick, locale } = useLang();
  const look = LOOK[i.kind] ?? LOOK.notice;
  const icon = (i.kind === "notice" && i.tag && NOTICE_ICON[i.tag]) || (i.kind === "bus" && i.tag === "cancelled" ? "⛔" : "") || (i.kind === "sport" && i.tag === "live" ? "🔴" : "") || look.icon;
  const title = pick(i.title_en, i.title_te);
  const body = pick(i.body_en ?? "", i.body_te);
  const when = i.upcoming ? pick("Coming up", "త్వరలో") : timeAgo(i.at, locale);
  const inner = (
    <>
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl text-xl ${TINT[i.kind] ?? "bg-sand"}`} aria-hidden="true">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-ink-2">
          {i.pinned && <span className="rounded-full bg-tomato-600 px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-white">{pick("Now", "ఇప్పుడు")}</span>}
          <span>{pick(look.en, look.te)}</span>{i.kind !== "welcome" && <><span aria-hidden="true">·</span><time dateTime={i.at}>{when}</time></>}
          {i.source && <><span aria-hidden="true">·</span><span>{i.source}</span></>}
          {i.kind === "offer" && <span className="rounded-full bg-turmeric-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-turmeric-800">{pick("Sponsored", "ప్రకటన")}</span>}
        </span>
        <span className="font-bold leading-snug [overflow-wrap:anywhere]" lang={i.lang === "te" ? "te" : undefined}>{title}</span>
        {body && <span className="text-[0.9375rem] leading-snug text-ink-2 [overflow-wrap:anywhere]">{body}</span>}
      </span>
      {i.external && <span className="shrink-0 text-ink-2" aria-hidden="true">↗</span>}
    </>
  );
  const cls = `flex items-start gap-3 rounded-2xl p-3 text-ink no-underline transition ${i.url ? "hover:bg-sand" : ""} ${
    i.pinned ? "bg-turmeric-50 ring-1 ring-turmeric-200" : ""}${fresh ? " is-fresh" : ""}`;
  // Town items get their own WhatsApp button: the title, the details and a link back to the page.
  const shareable = !i.external && i.kind !== "welcome";
  const waText = [`${look.icon} ${title}`, body, siteUrl(i.url ?? "/")].filter(Boolean).join("\n");
  return (
    <li className="flex items-start gap-1">
      <span className="min-w-0 flex-1">
        {i.url && i.external ? <a className={cls} href={i.url} target="_blank" rel="noopener noreferrer">{inner}</a>
          : i.url ? <Link className={cls} to={i.url}>{inner}</Link> : <div className={cls}>{inner}</div>}
      </span>
      {shareable && (
        <a href={`https://wa.me/?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("live")}
          className="mt-3 grid size-10 shrink-0 place-items-center rounded-full text-[#1a8f4c] no-underline transition hover:bg-leaf-50"
          aria-label={`${pick("Share on WhatsApp", "వాట్సాప్‌లో షేర్ చేయండి")}: ${title}`} title={pick("Share on WhatsApp", "వాట్సాప్‌లో షేర్ చేయండి")}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.8 14.03c-.24.68-1.42 1.3-1.95 1.34-.5.05-.97.23-3.26-.68-2.75-1.08-4.49-3.9-4.62-4.08-.13-.18-1.1-1.47-1.1-2.8 0-1.34.7-2 .95-2.27.25-.27.54-.34.72-.34h.52c.17 0 .4-.06.62.48.24.56.8 1.94.87 2.08.07.14.12.3.02.48-.09.18-.14.3-.27.46-.14.16-.29.36-.41.48-.14.14-.28.29-.12.56.16.27.71 1.17 1.52 1.9 1.05.93 1.93 1.22 2.2 1.36.27.14.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.23.61-.14.25.09 1.6.75 1.87.89.27.14.45.2.52.32.07.11.07.66-.17 1.33Z"/></svg>
        </a>
      )}
    </li>
  );
}
