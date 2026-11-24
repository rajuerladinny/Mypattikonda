import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import { ReadAloud } from "../components/ReadAloud";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { EntryCard } from "./About";

export function Stories() {
  const { t } = useLang();
  useTitle(t("stories.title"));
  const q = useQuery({ queryKey: ["history"], queryFn: api.history });
  const readRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash && q.data) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, q.data]);
  const stories = q.data?.stories ?? [];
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
      <section className="section panel panel-mist" aria-labelledby="tell-h">
        <h2 id="tell-h" style={{ marginTop: 0 }}>{t("stories.tellTitle")}</h2>
        <p>{t("stories.tellText")}</p>
        <div className="btn-row">
          <Link className="btn" to="/contact?type=other">{t("stories.tellCta")}</Link>
          <Link className="btn btn-quiet" to="/share-photos">{t("footer.oldPhotos")}</Link>
        </div>
      </section>
    </div>
  );
}
