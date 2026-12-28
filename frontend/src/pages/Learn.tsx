import { useRef } from "react";
import { ReadAloud } from "../components/ReadAloud";
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { AdSlot } from "../components/AdSlot";
import { useOoru } from "../ooru";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";

export function Learn() {
  const { t, pick } = useLang();
  useTitle(t("learn.title"));
  const q = useQuery({ queryKey: ["articles"], queryFn: api.articles });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("learn.title")}</nav>
      <h1>{t("learn.title")}</h1>
      <p style={{ fontSize: "1.125rem", maxWidth: 720 }}>{t("learn.intro")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      <ul className="cards-grid grid-3" style={{ marginTop: 24 }}>
        {q.data?.map((a) => (
          <li key={a.slug}>
            <article className="card">
              <div className="card-body" style={{ gap: 8 }}>
                {a.topic && <span className="topic">{a.topic}</span>}
                <h2 style={{ fontSize: "1.1875rem", margin: 0 }}><Link to={`/learn/${a.slug}`} className="card-link">{pick(a.title_en, a.title_te)}</Link></h2>
                <p className="muted" style={{ margin: 0 }}>{pick(a.summary_en, a.summary_te)}</p>
                <p className="small muted" style={{ margin: "auto 0 0", paddingTop: 8 }}>{t("learn.minutes", { n: a.reading_minutes })}</p>
              </div>
            </article>
          </li>
        ))}
      </ul>
      <AdSlot placement="learn" />
      <p style={{ marginTop: 32 }}><Link to="/contact?type=other">{t("learn.suggest")}</Link></p>
    </div>
  );
}

export function LearnArticle() {
  const { slug } = useParams();
  const { t, lang, setLang, locale } = useLang();
  const { town } = useOoru();
  const readRef = useRef<HTMLElement>(null);
  const q = useQuery({ queryKey: ["article", slug], queryFn: () => api.article(slug!), retry: unlessMissing });
  const a = q.data;
  const useTe = lang === "te" && !!a?.body_te;
  useTitle(a ? (useTe ? a.title_te ?? a.title_en : a.title_en) : t("learn.title"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!a) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  const hasOther = town.second_lang !== "hi" && (lang === "te" || !!a.body_te);
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/learn">{t("learn.title")}</Link></nav>
      <article className="article" lang={useTe ? "te" : "en"} ref={readRef}>
        {a.topic && <span className="topic" lang="en">{a.topic}</span>}
        <h1>{useTe ? a.title_te : a.title_en}</h1>
        <p className="small muted" data-noread>
          {t("learn.minutes", { n: a.reading_minutes })}{a.published_at && <> · {formatDate(a.published_at.slice(0, 10), locale)}</>}
          {hasOther && <> · <button type="button" className="linklike" onClick={() => setLang(lang === "en" ? "te" : "en")} lang={lang === "te" ? "en" : "te"}>{t("learn.otherLang")}</button></>}
        </p>
        <ReadAloud target={readRef} />
        <Body text={useTe ? a.body_te! : a.body_en} />
        {a.sources.length > 0 && (
          <section data-noread>
            <h2>{t("learn.sources")}</h2>
            <ul>{a.sources.map((s) => <li key={s.title}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</li>)}</ul>
          </section>
        )}
      </article>
      <p style={{ marginTop: 32 }}><Link to="/learn">← {t("learn.all")}</Link></p>
    </div>
  );
}

/** Renders the article format: blank-line paragraphs, "## " headings and "- " list items. */
function Body({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const out: ReactNode[] = [];
  blocks.forEach((block, i) => {
    const lines = block.split("\n");
    if (lines[0].startsWith("## ")) {
      out.push(<h2 key={`h${i}`}>{lines[0].slice(3)}</h2>);
      lines.shift();
    }
    const items = lines.filter((l) => l.startsWith("- "));
    const prose = lines.filter((l) => !l.startsWith("- ")).join(" ").trim();
    if (prose) out.push(<p key={`p${i}`}>{prose}</p>);
    if (items.length) out.push(<ul key={`u${i}`}>{items.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>);
  });
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}
