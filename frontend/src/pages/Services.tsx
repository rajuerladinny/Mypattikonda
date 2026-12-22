import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { AreaBar, useMyArea } from "../components/AreaBar";

export function Services() {
  const { t, pick } = useLang();
  useTitle(t("svc.title"));
  const [params, setParams] = useSearchParams();
  const openNow = params.get("open") === "1";
  const cats = useQuery({ queryKey: ["categories", "services"], queryFn: () => api.categories("services") });
  const [area] = useMyArea();
  const places = useQuery({ queryKey: ["places", { group: "services", openNow, area }],
    queryFn: () => api.places({ group: "services", limit: 100, open_now: openNow ? "true" : undefined, area: area || undefined }) });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("svc.title")}</nav>
      <h1>{t("svc.title")}</h1>
      <p style={{ maxWidth: 720 }}>{t("svc.intro")}</p>
      <AreaBar share="/services" />
      <div className="btn-row" style={{ alignItems: "center" }}>
        <label className="check"><input type="checkbox" checked={openNow} onChange={() => setParams((p) => { const next = new URLSearchParams(p); if (openNow) next.delete("open"); else next.set("open", "1"); return next; }, { replace: true })} /> <strong>{t("shops.openNow")}</strong></label>
        <Link className="btn btn-secondary" to="/emergency">{t("emg.button")}</Link>
        <Link className="btn btn-quiet" to="/map">{t("cat.map")}</Link>
      </div>
      {cats.data?.map((c) => {
        const items = places.data?.items.filter((p) => p.category.slug === c.slug) ?? [];
        return (
          <section key={c.slug} className="section" aria-labelledby={`s-${c.slug}`}>
            <h2 id={`s-${c.slug}`}>{pick(c.name_en, c.name_te)}</h2>
            {items.length ? <ul className="cards-grid grid-3">{items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
              : <p className="muted">{t("svc.empty")} <Link to="/contact?type=new_listing">{t("shops.suggest")}</Link></p>}
          </section>
        );
      })}
      <p className="notice notice-info" style={{ marginTop: 24 }}>{t("svc.docsTip")}</p>
    </div>
  );
}
