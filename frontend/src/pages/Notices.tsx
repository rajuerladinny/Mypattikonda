import { CityFeed } from "../components/CityFeed";
import { sources } from "../components/cityGuide";
import { useOoru } from "../ooru";
import { useRef } from "react";
import { ReadAloud } from "../components/ReadAloud";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { NoticeItem } from "../components/NoticeList";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { AreaBar, useMyArea } from "../components/AreaBar";
import type { Notice } from "../api";

export function Notices() {
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  const [params] = useSearchParams();
  const city = town.slug === "bengaluru";
  const kn = lang === "kn";
  const title = city ? (kn ? "ಪ್ರದೇಶದ ಸೂಚನೆಗಳು" : "Area notices") : t("ntc.title");
  const kinds = [["road", "Traffic", "ಸಂಚಾರ", "Traffic Police"], ["power", "Power", "ವಿದ್ಯುತ್", "BESCOM"],
    ["water", "Water", "ನೀರು", "BWSSB"]] as const;
  const selected = city ? kinds.find(([key]) => key === params.get("kind")) : undefined;
  const matches = (n: Notice) => !selected || n.kind === selected[0];
  useTitle(title);
  const readRef = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["notices"], queryFn: api.notices, refetchInterval: 5 * 60_000 });
  const [area] = useMyArea();
  // In a city with an area chosen: that area's notices and city-wide ones; the rest folded away below.
  const mine = (n: Notice) => !area || !n.town || n.town.slug === area;
  const data = q.data && { current: q.data.current.filter(matches).filter(mine), upcoming: q.data.upcoming.filter(matches).filter(mine) };
  const others = q.data ? [...q.data.current, ...q.data.upcoming].filter((n) => matches(n) && !mine(n)) : [];
  const none = data && data.current.length + data.upcoming.length === 0;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {title}</nav>
      <h1>{title}</h1>
      <p style={{ margin: "0 0 12px" }}><Link className="btn btn-quiet btn-small" to="/report">📣 {pick("Report a problem", "సమస్య తెలియజేయండి")}</Link> <Link className="btn btn-quiet btn-small" to="/updates">{t("nav.updates")} →</Link></p>
      <p className="btn-row"><Link className="btn btn-quiet" to="/alerts">🔔 {t("alerts.cta")}</Link>{q.data && !none && <ReadAloud target={readRef} intro={title} />}</p>
      <AreaBar share="/notices" />
      {city && <section className="panel panel-mist mb-4">
        <nav className="btn-row" aria-label={kn ? "ಸೂಚನೆಗಳ ವಿಧ" : "Notice type"}>
          <Link className={`btn btn-small ${selected ? "btn-secondary" : ""}`} to="/notices" aria-current={!selected ? "page" : undefined}>{kn ? "ಎಲ್ಲಾ" : "All"}</Link>
          {kinds.map(([key, en, ka]) => <Link key={key} to={`?kind=${key}`} aria-current={selected?.[0] === key ? "page" : undefined}
            className={`btn btn-small ${selected?.[0] === key ? "" : "btn-secondary"}`}>{kn ? ka : en}</Link>)}
        </nav>
        <p className="small">{kn ? "ಇತ್ತೀಚಿನ ಮಾಹಿತಿಗಾಗಿ ಅಧಿಕೃತ ತಾಣಗಳು" : "Check the provider for the latest status"}</p>
        <div className="btn-row">{(selected ? [selected] : kinds).map(([key,,, provider]) =>
          <a key={key} href={sources[key]}>{provider} ↗</a>)}</div>
      </section>}
      {city && (!selected || selected[0] === "road") && <CityFeed stop="traffic" />}
      {q.isError && <p role="alert">{kn ? "ಸೂಚನೆಗಳು ಲಭ್ಯವಿಲ್ಲ" : "Could not load notices."}</p>}
      <div ref={readRef}>
      {q.isLoading && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
      {none && <p className="panel panel-mist">{city ? (kn ? "ಪ್ರಸ್ತುತ ಸ್ಥಳೀಯ ಸೂಚನೆಗಳಿಲ್ಲ." : "No additional community notices for this area.") : t("ntc.none")}</p>}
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
