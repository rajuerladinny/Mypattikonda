import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";
import { NotFound } from "./NotFound";

export function Buses() {
  const { t, pick } = useLang();
  useTitle(t("bus.title"));
  const [q, setQ] = useState("");
  const routes = useQuery({ queryKey: ["bus-routes", q], queryFn: () => api.busRoutes(q) });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.buses")}</nav>
      <h1>{t("bus.title")}</h1>
      <div className="search" style={{ marginTop: 0, maxWidth: 560 }}>
        <label htmlFor="route-q">{t("bus.where")}</label>
        <input id="route-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("bus.placeholder")} />
      </div>
      <ul className="route-list" style={{ marginTop: 24 }} aria-live="polite">
        {routes.data?.map((r) => (
          <li key={r.slug}>
            <Link to={`/buses/${r.slug}`}>
              <span>{pick(r.origin, r.origin_te)} → <strong>{pick(r.destination, r.destination_te)}</strong></span>
              <span className="small muted">{r.operator}</span>
            </Link>
          </li>
        ))}
      </ul>
      {routes.data?.length === 0 && <p className="muted">{t("bus.none")}</p>}
    </div>
  );
}

export function BusRoutePage() {
  const { slug } = useParams();
  const { t, pick, lang, locale } = useLang();
  const r = useQuery({ queryKey: ["bus-route", slug], queryFn: () => api.busRoute(slug!), retry: false });
  const dest = r.data ? pick(r.data.destination, r.data.destination_te) : "";
  const origin = r.data ? pick(r.data.origin, r.data.origin_te) : "";
  useTitle(r.data ? t("bus.to", { a: origin, b: dest }) : t("cat.buses"));
  if (r.error instanceof ApiError && r.error.status === 404) return <NotFound />;
  if (!r.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 240, marginTop: 48 }} /></div>;
  const route = r.data;
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/buses">{t("cat.buses")}</Link> / {dest}</nav>
      <h1>{t("bus.to", { a: origin, b: dest })}</h1>
      {lang === "en" && route.destination_te && <p className="te" lang="te" style={{ fontSize: "1.25rem" }}>{route.destination_te}</p>}
      <div className="panel">
        <h2 style={{ fontSize: "1.25rem" }}>{t("bus.board")}</h2>
        <p style={{ fontSize: "1.125rem" }}><strong>{route.boarding_point}</strong></p>
        {route.boarding_notes && <p>{route.boarding_notes}</p>}
        <p className="muted small" style={{ margin: 0 }}>
          {t("bus.operator")}: {route.operator}{route.last_checked && ` · ${t("bus.lastChecked", { d: formatDate(route.last_checked, locale) })}`}
        </p>
      </div>
      <div className="panel panel-mist" style={{ marginTop: 16 }}>
        {route.confirmed_departures.length > 0 ? (
          <>
            <h2 style={{ fontSize: "1.25rem" }}>{t("bus.confirmed")}</h2>
            <p>{route.confirmed_departures.join(" · ")}</p>
            <p className="small muted">{t("bus.confirmedNote")}</p>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: "1.25rem" }}>{t("bus.times")}</h2>
            <p>{t("bus.pickDate")}</p>
          </>
        )}
        {route.booking_url && (
          <a className="btn" href={route.booking_url} target="_blank" rel="noopener noreferrer">{t("bus.check", { op: route.operator })}</a>
        )}
      </div>
    </div>
  );
}
