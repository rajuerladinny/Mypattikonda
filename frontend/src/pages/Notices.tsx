import { useRef } from "react";
import { ReadAloud } from "../components/ReadAloud";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { NoticeItem } from "../components/NoticeList";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function Notices() {
  const { t } = useLang();
  useTitle(t("ntc.title"));
  const readRef = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["notices"], queryFn: api.notices, refetchInterval: 5 * 60_000 });
  const none = q.data && q.data.current.length + q.data.upcoming.length === 0;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("ntc.title")}</nav>
      <h1>{t("ntc.title")}</h1>
      <p className="btn-row"><Link className="btn btn-quiet" to="/alerts">🔔 {t("alerts.cta")}</Link>{q.data && !none && <ReadAloud target={readRef} intro={t("ntc.title")} />}</p>
      <div ref={readRef}>
      {q.isLoading && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
      {none && <p className="panel panel-mist">{t("ntc.none")}</p>}
      {q.data && q.data.current.length > 0 && (
        <section aria-labelledby="now-h"><h2 id="now-h">{t("ntc.now")}</h2>
          <ul className="notice-list">{q.data.current.map((n) => <NoticeItem key={n.id} n={n} />)}</ul></section>
      )}
      {q.data && q.data.upcoming.length > 0 && (
        <section className="section" aria-labelledby="up-h"><h2 id="up-h">{t("ntc.upcoming")}</h2>
          <ul className="notice-list">{q.data.upcoming.map((n) => <NoticeItem key={n.id} n={n} />)}</ul></section>
      )}
      </div>
    </div>
  );
}
