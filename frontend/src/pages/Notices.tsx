import { useRef } from "react";
import { ReadAloud } from "../components/ReadAloud";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { NoticeItem } from "../components/NoticeList";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { AreaBar, useMyArea } from "../components/AreaBar";
import type { Notice } from "../api";

export function Notices() {
  const { t, pick } = useLang();
  useTitle(t("ntc.title"));
  const readRef = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["notices"], queryFn: api.notices, refetchInterval: 5 * 60_000 });
  const [area] = useMyArea();
  // In a city with an area chosen: that area's notices and city-wide ones; the rest folded away below.
  const mine = (n: Notice) => !area || !n.town || n.town.slug === area;
  const data = q.data && { current: q.data.current.filter(mine), upcoming: q.data.upcoming.filter(mine) };
  const others = q.data ? [...q.data.current, ...q.data.upcoming].filter((n) => !mine(n)) : [];
  const none = data && data.current.length + data.upcoming.length === 0;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("ntc.title")}</nav>
      <h1>{t("ntc.title")}</h1>
      <p style={{ margin: "0 0 12px" }}><Link className="btn btn-quiet btn-small" to="/report">📣 {pick("Report a problem", "సమస్య తెలియజేయండి")}</Link></p>
      <p className="btn-row"><Link className="btn btn-quiet" to="/alerts">🔔 {t("alerts.cta")}</Link>{q.data && !none && <ReadAloud target={readRef} intro={t("ntc.title")} />}</p>
      <AreaBar />
      <div ref={readRef}>
      {q.isLoading && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
      {none && <p className="panel panel-mist">{t("ntc.none")}</p>}
      {data && data.current.length > 0 && (
        <section aria-labelledby="now-h"><h2 id="now-h">{t("ntc.now")}</h2>
          <ul className="notice-list">{data.current.map((n) => <NoticeItem key={n.id} n={n} />)}</ul></section>
      )}
      {data && data.upcoming.length > 0 && (
        <section className="section" aria-labelledby="up-h"><h2 id="up-h">{t("ntc.upcoming")}</h2>
          <ul className="notice-list">{data.upcoming.map((n) => <NoticeItem key={n.id} n={n} />)}</ul></section>
      )}
      </div>
      {others.length > 0 && (
        <details className="section"><summary><strong>{t("ntc.otherAreas")} ({others.length})</strong></summary>
          <ul className="notice-list">{others.map((n) => <NoticeItem key={n.id} n={n} />)}</ul></details>
      )}
      <p className="small" style={{ marginTop: 24 }}>🏢 {t("ntc.societyAsk")} <Link to="/society">{t("ntc.societyJoin")}</Link></p>
    </div>
  );
}
