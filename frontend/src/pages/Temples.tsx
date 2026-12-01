import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { AdSlot } from "../components/AdSlot";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { EventRow } from "./Events";
import { VisitCard } from "./Visit";

export function Temples() {
  const { t } = useLang();
  useTitle(t("tmp.title"));
  const [params, setParams] = useSearchParams();
  const openNow = params.get("open") === "1";
  const temples = useQuery({ queryKey: ["places", { category: ["pattikonda-temples"], openNow }],
    queryFn: () => api.places({ category: ["pattikonda-temples"], limit: 100, open_now: openNow ? "true" : undefined }) });
  const events = useQuery({ queryKey: ["events", 60], queryFn: () => api.events(60) });
  const nearby = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const festivals = (events.data ?? []).filter((e) => e.kind === "festival").slice(0, 6);
  const nearTemples = (nearby.data?.items ?? []).filter((p) => p.category.slug === "temples").slice(0, 3);
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.temples")}</nav>
      <h1>{t("tmp.title")}</h1>
      <p style={{ fontSize: "1.0625rem", maxWidth: 760 }}>{t("tmp.intro")}</p>
      <label className="check"><input type="checkbox" checked={openNow} onChange={() => setParams(openNow ? {} : { open: "1" }, { replace: true })} /> <strong>{t("shops.openNow")}</strong></label>
      {temples.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {temples.data && (temples.data.items.length > 0
        ? <ul className="cards-grid grid-3" style={{ marginTop: 16 }}>{temples.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
        : <p className="panel panel-mist" style={{ marginTop: 16 }}>{t("tmp.empty")} <Link to="/contact?type=new_listing">{t("tmp.suggest")}</Link></p>)}

      <section className="section" aria-labelledby="fest-h">
        <div className="section-head"><h2 id="fest-h">{t("tmp.festivals")}</h2><Link to="/events">{t("evt.title")}</Link></div>
        {festivals.length > 0 ? <ul className="event-list" style={{ maxWidth: 820 }}>{festivals.map((e) => <EventRow key={`${e.id}-${e.starts_at}`} e={e} />)}</ul>
          : <p className="muted">{t("tmp.noFestivals")}</p>}
      </section>

      {nearTemples.length > 0 && (
        <section className="section" aria-labelledby="near-h">
          <div className="section-head"><h2 id="near-h">{t("tmp.nearby")}</h2><Link to="/visit">{t("visit.all")}</Link></div>
          <ul className="cards-grid grid-3">{nearTemples.map((p) => <li key={p.slug}><VisitCard place={p} /></li>)}</ul>
        </section>
      )}
      <p><Link to="/events/submit">{t("evs.title")}</Link></p>
      <AdSlot placement="visit" />
      <p><Link to="/contact?type=correction">{t("tmp.suggest")}</Link></p>
    </div>
  );
}
