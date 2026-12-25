import { appCut } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { trackShare } from "./shareCount";
import { useLang } from "../i18n";
import { timeAgo } from "../util";
import { shareLink } from "./shareLink";

/** "Pattikonda live": one stream of notices, prices, exams, events, board posts and cricket/cinema
 *  headlines. Refreshes every minute; new items glow briefly. Urgent items stay pinned on top. */

export interface LiveItem {
  id: string; kind: Kind; at: string; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null;
  url: string | null; external: boolean; source: string | null; pinned: boolean; upcoming: boolean; tag: string | null; lang: string | null;
}
type Kind = "notice" | "weather" | "price" | "exam" | "event" | "board" | "job" | "wish" | "condolence" | "localnews" | "sport" | "bus" | "offer" | "missing" | "question" | "poll" | "cricket" | "cinema" | "tech" | "jobs" | "tirumala" | "welcome" | "instagram";
type Filter = "all" | "town" | "cricket" | "cinema" | "tech" | "jobs";
const NEWS_KINDS = ["cricket", "cinema", "tech", "jobs"] as const;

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
  tech: { icon: "🤖", en: "Tech & AI", te: "టెక్ & ఏఐ" },
  jobs: { icon: "💼", en: "Jobs", te: "ఉద్యోగాలు" },
  tirumala: { icon: "🛕", en: "Tirumala", te: "తిరుమల" },
  welcome: { icon: "👋", en: "Mana Ooru", te: "మన ఊరు" },
  instagram: { icon: "📸", en: "Instagram", te: "ఇన్‌స్టాగ్రామ్" },
};
const NOTICE_ICON: Record<string, string> = { power: "⚡", water: "💧", road: "🚧", health: "🩺" };

const FILTERS: { k: Filter; en: string; te: string }[] = [
  { k: "all", en: "All", te: "అన్నీ" },
  { k: "town", en: "Town", te: "ఊరు" },
  { k: "cricket", en: "Cricket", te: "క్రికెట్" },
  { k: "cinema", en: "Cinema", te: "సినిమా" },
  { k: "tech", en: "Tech & AI", te: "టెక్ & ఏఐ" },
  { k: "jobs", en: "Jobs", te: "ఉద్యోగాలు" },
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
  const isNews = (i: LiveItem) => (NEWS_KINDS as readonly string[]).includes(i.kind);
  // "All" keeps town news in front: only the newest few headlines of each news tab join it.
  const topNews = new Set(NEWS_KINDS.flatMap((k) => all.filter((i) => i.kind === k).slice(0, k === "cricket" || k === "cinema" ? 3 : 2)).map((i) => i.id));
  // A news tab shows only when it has headlines, so no tab opens onto an empty list.
  const filters = FILTERS.filter((f) => !(NEWS_KINDS as readonly string[]).includes(f.k) || all.some((i) => i.kind === f.k));
  const items = all.filter((i) =>
    filter === "all" ? !isNews(i) || topNews.has(i.id) : filter === "town" ? !isNews(i) : i.kind === filter);
  const shown = showAll ? items : items.slice(0, 8);

  return (
    <section data-tour="live" className="live rounded-3xl border border-clay bg-white p-5 shadow-card sm:p-6" aria-labelledby="live-h">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="live-h" className="m-0 flex items-center gap-2.5 text-[1.5rem]"><span className="live-dot" aria-hidden="true" /> {pick("{town} live", "{townTe} లైవ్")}</h2>
        {q.data && <span className="text-sm text-ink-2" aria-live="polite">{pick("Updated", "నవీకరణ")} {timeAgo(q.data.updated_at, locale)}</span>}
      </div>
      <div className="mt-4 mb-2 flex flex-wrap gap-2" role="group" aria-label={pick("Show", "చూపించు")}>
        {filters.map((f) => (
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
      {(NEWS_KINDS as readonly string[]).includes(filter) && (
        <p className="small muted" style={{ margin: "8px 0 0" }}>{pick("Headlines link to the original publisher.", "శీర్షికలు అసలు ప్రచురణకర్తకు లింక్ అవుతాయి.")} <Link to={filter === "tech" ? "/tech" : `/news/${filter}`}>{filter === "tech" ? pick("Free AI courses and tools", "ఉచిత ఏఐ కోర్సులు, టూల్స్") : pick("More", "మరిన్ని")} →</Link></p>
      )}
    </section>
  );
}

/** Icon tile colour for each kind of item. */
const TINT: Partial<Record<Kind, string>> = {
  notice: "bg-turmeric-100", weather: "bg-sky-100", price: "bg-tomato-100", exam: "bg-violet-100", event: "bg-pink-100",
  board: "bg-leaf-100", job: "bg-leaf-100", wish: "bg-pink-100", condolence: "bg-stone-200", localnews: "bg-turmeric-50",
  sport: "bg-leaf-50", bus: "bg-tomato-50", offer: "bg-turmeric-100", missing: "bg-tomato-100", question: "bg-leaf-50", poll: "bg-sand", cricket: "bg-leaf-50", cinema: "bg-stone-100", tech: "bg-sky-100", jobs: "bg-turmeric-50",
  tirumala: "bg-turmeric-100", welcome: "bg-leaf-100", instagram: "bg-tomato-50",
};

function LiveRow({ i, fresh }: { i: LiveItem; fresh: boolean }) {
  const { pick, locale, lang } = useLang();  const look = LOOK[i.kind] ?? LOOK.notice;
  const icon = (i.kind === "notice" && i.tag && NOTICE_ICON[i.tag]) || (i.kind === "bus" && i.tag === "cancelled" ? "⛔" : "") || (i.kind === "sport" && i.tag === "live" ? "🔴" : "") || look.icon;
  const title = pick(i.title_en, i.title_te);
  const body = i.id === "welcome" ? appCut(pick(i.body_en ?? "", i.body_te), " doctors and", " డాక్టర్లు,") : pick(i.body_en ?? "", i.body_te);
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
  const waText = [`${look.icon} ${title}`, body, shareLink(i.url ?? "/", lang)].filter(Boolean).join("\n");
  return (
    <li className="flex items-start gap-1">
      <span className="min-w-0 flex-1">
        {i.url && i.external ? <a className={cls} href={i.url} target="_blank" rel="noopener noreferrer">{inner}</a>
          : i.url ? <Link className={cls} to={i.url}>{inner}</Link> : <div className={cls}>{inner}</div>}
      </span>
      {shareable && <ItemShare text={waText} url={shareLink(i.url ?? "/", lang)} title={title} />}
    </li>
  );
}

/** One feed item's share menu: WhatsApp, Facebook and Instagram. Instagram has no "share a link"
 *  address, so on phones it opens the phone's own share sheet (Instagram Stories and Direct are there);
 *  elsewhere it copies the text and link to paste into a story or message. */
function ItemShare({ text, url, title }: { text: string; url: string; title: string }) {
  const { pick } = useLang();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const done = () => { trackShare("live"); setOpen(false); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); trackShare("live"); setCopied(true); setTimeout(() => { setCopied(false); setOpen(false); }, 2000); } catch { /* old browser */ }
  };
  return (
    <div className="relative mt-2.5 shrink-0" ref={ref}>
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}
        aria-label={`${pick("Share", "షేర్ చేయండి")}: ${title}`} title={pick("Share", "షేర్ చేయండి")}
        className="grid size-10 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-leaf-700 transition hover:bg-leaf-50">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
      </button>
      {open && (
        <div className="share-menu" role="menu" style={{ left: "auto", right: 0 }}>
          <a role="menuitem" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={done}>
            <span className="share-ico" aria-hidden="true" style={{ background: "#25d366", color: "#fff" }}>✆</span> WhatsApp</a>
          <a role="menuitem" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" onClick={done}>
            <span className="share-ico fb" aria-hidden="true">f</span> Facebook</a>
          {canShare ? (
            <button role="menuitem" type="button" onClick={() => { done(); navigator.share({ text, url }).catch(() => undefined); }}>
              <span className="share-ico ig" aria-hidden="true">◎</span> {pick("Instagram & more apps", "ఇన్‌స్టాగ్రామ్, ఇతర యాప్‌లు")}</button>
          ) : (
            <button role="menuitem" type="button" onClick={copy}>
              <span className="share-ico ig" aria-hidden="true">◎</span> {copied ? pick("Copied ✓ Paste it in Instagram", "కాపీ అయింది ✓ ఇన్‌స్టాగ్రామ్‌లో పేస్ట్ చేయండి") : pick("Instagram: copy text", "ఇన్‌స్టాగ్రామ్: టెక్స్ట్ కాపీ")}</button>
          )}
        </div>
      )}
    </div>
  );
}
