import { IN_APP, forApp } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, type NewsSection } from "../api";
import { AdSlot } from "../components/AdSlot";
import { Headlines } from "../components/Headlines";
import { useLang, type Key } from "../i18n";
import { timeAgo, useTitle } from "../util";
import { NotFound } from "./NotFound";
import { HealthAlert } from "../components/HealthAlert";
import { newsName } from "../components/newsName";
import { useOoru } from "../ooru";

export const NEWS_SECTIONS = forApp<{ id: NewsSection; key: Key }>([
  { id: "cricket", key: "news.cricket" },
  { id: "cinema", key: "news.cinema" },
  { id: "tech", key: "news.tech" },
  { id: "jobs", key: "news.jobs" },
  { id: "agri", key: "news.agri" },
  { id: "health", key: "news.health" },
  { id: "trending", key: "news.trending" },
]);

export function News() {
  const { t, locale, pick, lang: uiLang } = useLang();
  const { section = "cricket" } = useParams();
  const [params] = useSearchParams();
  const lang = params.get("lang") === "en" || params.get("lang") === "te" ? params.get("lang")! : undefined;
  const current = NEWS_SECTIONS.find((s) => s.id === section);
  const q = useQuery({
    queryKey: ["news", section, lang],
    queryFn: () => api.news(section as NewsSection, lang),
    enabled: !!current,
    refetchInterval: 10 * 60_000,
  });
  const { town } = useOoru();
  const name = (s: { id: NewsSection; key: Key }) => newsName(s.id, t(s.key), town.second_lang, uiLang);
  const heading = current ? name(current) : t("news.title");
  useTitle(current ? `${heading} · ${t("news.title")}` : heading);
  if (!current) return <NotFound />;

  const langLink = (l?: string) => `/news/${section}${l ? `?lang=${l}` : ""}`;
  const wide = !!town.district && town.district !== "NTR" && !town.name_en.includes(town.district) && !town.district.includes(town.name_en);
  // The town first in general news; below the headlines in cinema, jobs and the rest.
  const ours = !!q.data?.town_items?.length && (
      <section className="big-story town-news" aria-labelledby="town-news-h" data-testid="town-news">
        <h2 id="town-news-h">📍 {pick(wide ? `${town.name_en} and ${town.district} district in the news` : `${town.name_en} in the news`,
            wide ? `వార్తల్లో ${town.name_te}, ${town.district_te ?? town.district} జిల్లా` : `వార్తల్లో ${town.name_te}`)}</h2>
        <Headlines items={q.data.town_items} compact />
      </section>
    );
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("news.title")}</nav>
      <h1>{t("news.title")}: {heading}</h1>
      {section !== "health" && !IN_APP && <HealthAlert className="mb-4" />}
      <nav className="tabs" aria-label={t("news.sections")}>
        {NEWS_SECTIONS.map((s) => (
          <Link key={s.id} to={`/news/${s.id}${lang ? `?lang=${lang}` : ""}`}
            aria-current={s.id === section ? "page" : undefined}>{name(s)}</Link>
        ))}
      </nav>
      <div className="result-bar">
        <div className="seg" role="group" aria-label={t("news.language")}>
          <Link to={langLink()} aria-current={!lang}>{t("news.all")}</Link>
          <Link to={langLink("en")} aria-current={lang === "en"} lang="en">English</Link>
          {/* Headlines come in English and Telugu; Kannada towns' feeds are English for now. */}
          {town.second_lang !== "kn" && town.second_lang !== "hi" && <Link to={langLink("te")} aria-current={lang === "te"} lang="te">తెలుగు</Link>}
        </div>
        {q.data?.updated_at && <p className="small muted" style={{ margin: 0 }}>{t("news.updated", { t: timeAgo(q.data.updated_at, locale) })}</p>}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 320 }} aria-hidden="true" />}
      {q.isError && <p className="error-box">{t("err.load")}</p>}
      {section === "trending" && ours}
      {q.data?.big_story && (
        <section className="big-story" aria-labelledby="big-story-h">
          <p className="big-story-tag">🔥 {pick("Big story", "పెద్ద వార్త")}</p>
          <h2 id="big-story-h">{q.data.big_story.label}</h2>
          <p className="small muted" style={{ margin: "0 0 8px" }}>{pick(`In the news from ${q.data.big_story.sources} publishers in the last two days.`,
            `గత రెండు రోజుల్లో ${q.data.big_story.sources} పత్రికల్లో వార్తల్లో ఉంది.`)}</p>
          <Headlines items={q.data.big_story.items} compact />
        </section>
      )}
      {q.data && (q.data.items.length > 0 ? <Headlines items={q.data.items} /> : <p className="panel panel-mist">{t("news.empty")}</p>)}
      {section !== "trending" && ours}
      <AdSlot placement="news" />
      <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{t("news.note")}</p>
    </div>
  );
}
