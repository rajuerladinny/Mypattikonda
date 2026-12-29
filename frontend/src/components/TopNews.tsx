import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type NewsItem } from "../api";
import { useLang } from "../i18n";
import { timeAgo } from "../util";

/** How many trending headlines Home shows under the big story. */
const SHOW = 3;

/** Home's "Top news today": the pinned big story (if many publishers carry one) and the top trending
 *  headlines in Google News' order, in the reader's language first. Hidden while there is no news. */
export function TopNews({ className = "", townFirst = false }: { className?: string; townFirst?: boolean }) {
  const { pick, lang, locale } = useLang();
  const q = useQuery({ queryKey: ["news", "trending", "home"], queryFn: () => api.news("trending", undefined, 20),
    staleTime: 10 * 60_000, refetchInterval: 10 * 60_000 });
  const big = q.data?.big_story ?? null;
  const items = [...(townFirst ? q.data?.town_items?.slice(0, 2) ?? [] : []), ...(q.data?.items ?? [])];
  if (!big && items.length === 0) return null;

  // The reader's language first, then the rest, without repeating the big story's headlines.
  const skip = new Set((big?.items ?? []).map((i) => i.url));
  const rest = items.filter((i) => !skip.has(i.url));
  const ours = new Set(townFirst ? q.data?.town_items?.map((i) => i.id) : []);
  const order = (i: NewsItem) => (ours.has(i.id) ? 0 : i.language === lang ? 1 : 2);
  const top: NewsItem[] = rest.filter((i, n) => rest.findIndex((x) => x.id === i.id) === n).sort((a, b) => order(a) - order(b)).slice(0, SHOW);
  const all = `/news/trending${lang === "te" ? "?lang=te" : ""}`;

  const ownNews = top.some((i) => ours.has(i.id)); // the town's own headlines go above the country's big story
  const story = big && (
    <Link to="/news/trending" className="top-news-big">
      <span className="big-story-tag">🔥 {pick("Big story", "పెద్ద వార్త")}</span>
      <strong>{big.label}</strong>
      <span className="small muted">{pick(`${big.sources} publishers`, `${big.sources} పత్రికలు`)}</span>
    </Link>
  );

  return (
    <section className={className} aria-labelledby="top-news-h">
      <div className="top-news">
        <div className="top-news-head">
          <h2 id="top-news-h">📰 {pick("Top news today", "నేటి ముఖ్య వార్తలు")}</h2>
          <Link to={all} className="top-news-all">{pick("All news", "అన్ని వార్తలు")} →</Link>
        </div>
        {!ownNews && story}
        <ul className="top-news-list">
          {top.map((i) => (
            <li key={i.id} lang={i.language}>
              <a href={i.url} target="_blank" rel="noopener noreferrer nofollow">{i.title}</a>
              <span className="src" lang="en">{i.source_name && <>{i.source_name} · </>}<time dateTime={i.published_at}>{timeAgo(i.published_at, locale)}</time></span>
            </li>
          ))}
        </ul>
        {ownNews && story}
      </div>
    </section>
  );
}
