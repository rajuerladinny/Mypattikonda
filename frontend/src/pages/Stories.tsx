import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { api, request } from "../api";
import { ReadAloud } from "../components/ReadAloud";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { EntryCard } from "./About";
import type { Story as NewsStory } from "./LocalNews";

export function Stories() {
  const { t, pick } = useLang();
  useTitle(t("stories.title"));
  const q = useQuery({ queryKey: ["history"], queryFn: api.history });
  const readRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash && q.data) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, q.data]);
  const stories = q.data?.stories ?? [];
  // Stories sent by residents (festivals, Jatara, elders' memories), checked by an editor.
  const told = useQuery({ queryKey: ["local-news", "heritage"], queryFn: () => request<NewsStory[]>("/local-news", { params: { category: "heritage" } }) }).data ?? [];
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/about">{t("nav.about")}</Link> / {t("stories.title")}</nav>
      <p className="eyebrow">{t("stories.eyebrow")}</p>
      <h1>{t("stories.title")}</h1>
      <p style={{ fontSize: "1.125rem" }}>{t("stories.intro")}</p>
      {stories.length > 0 && <ReadAloud target={readRef} intro={t("stories.title")} />}
      {q.isLoading && <div className="skeleton" style={{ height: 320, marginTop: 24 }} aria-hidden="true" />}
      {q.isError && <p className="error-box">{t("err.load")}</p>}
      <div ref={readRef} style={{ display: "grid", gap: 24, marginTop: 24 }}>
        {stories.map((s) => <EntryCard key={s.id} e={s} single />)}
      </div>
      {told.length > 0 && (
        <section className="section" aria-labelledby="told-h">
          <h2 id="told-h">🪔 {pick("As told by residents", "ఊరి ప్రజలు చెప్పిన కథలు")}</h2>
          <p className="muted">{pick("Sent in by people of the town and checked by an editor. These are memories and local accounts, not sourced history.",
            "ఊరి ప్రజలు పంపినవి, ఎడిటర్ పరిశీలించినవి. ఇవి జ్ఞాపకాలు, స్థానిక కథనాలు; ఆధారాలతో కూడిన చరిత్ర కాదు.")}</p>
          <ul className="told-list">
            {told.map((n) => (
              <li key={n.id}><Link to={`/local-news/${n.id}`} className="panel told-card">
                <strong lang={n.lang}>{n.title}</strong>
                <span className="small" lang={n.lang}>{n.body.slice(0, 180)}{n.body.length > 180 ? "…" : ""}</span>
                <span className="small muted">{n.reporter_name ? pick(`As told by ${n.reporter_name}`, `చెప్పినవారు: ${n.reporter_name}`) : pick("As told by a resident", "ఒక ఊరి వ్యక్తి చెప్పినది")}</span>
              </Link></li>))}
          </ul>
        </section>)}
      <section className="section panel panel-mist" aria-labelledby="tell-h">
        <h2 id="tell-h" style={{ marginTop: 0 }}>{t("stories.tellTitle")}</h2>
        <p>{t("stories.tellText")}</p>
        <div className="btn-row">
          <Link className="btn" to="/local-news/post?c=heritage">{t("stories.tellCta")}</Link>
          <Link className="btn btn-quiet" to="/share-photos">{t("footer.oldPhotos")}</Link>
        </div>
      </section>
    </div>
  );
}
