import type { NewsItem } from "../api";
import { useLang } from "../i18n";
import { timeAgo } from "../util";

/** Headline list. Each title opens the publisher's own page in a new tab. */
export function Headlines({ items, compact = false }: { items: NewsItem[]; compact?: boolean }) {
  const { t, locale } = useLang();
  return (
    <ul className={`headlines${compact ? " compact" : ""}`}>
      {items.map((i) => (
        <li key={i.id} lang={i.language}>
          <h3>
            <a href={i.url} target="_blank" rel="noopener noreferrer nofollow">
              {i.title}<span className="visually-hidden"> ({t("news.opens")})</span>
            </a>
          </h3>
          <p className="src" lang="en">
            {i.source_name && <>{i.source_name} · </>}
            <time dateTime={i.published_at}>{timeAgo(i.published_at, locale)}</time>
          </p>
          {!compact && i.summary && <p className="sum">{i.summary}</p>}
        </li>
      ))}
    </ul>
  );
}
