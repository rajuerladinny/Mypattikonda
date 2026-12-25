import { IN_APP } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { SERVICE_CATS } from "../components/cityText";
import { TownKinds, TownList, TownPlaces, useOnMap } from "../components/TownPlaces";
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
  const onMap = useOnMap() && !openNow; // the map list has no hours
  const kind = params.get("kind") ?? "";
  const setKind = (k: string) => setParams((p) => { const next = new URLSearchParams(p); if (k) next.set("kind", k); else next.delete("kind"); return next; }, { replace: true });
  const has = (slug: string) => places.data?.items.some((p) => p.category.slug === slug);
  // In a town with a map list, kinds with nothing yet share one line instead of a heading each.
  const onList = new Set(["hospitals", "pharmacies", "diagnostic-labs", ...SERVICE_CATS.map(([c]) => c)]);
  const missing = onMap && places.data ? cats.data?.filter((c) => !has(c.slug) && !onList.has(c.slug)) ?? [] : [];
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
      {onMap && !IN_APP && <p><Link className="btn btn-quiet" to="/doctors">🩺 {pick("Hospitals, clinics and pharmacies", "ఆసుపత్రులు, క్లినిక్‌లు, మందుల షాపులు")} →</Link></p>}
      {cats.data?.filter((c) => !onMap || has(c.slug)).map((c) => {
        const items = places.data?.items.filter((p) => p.category.slug === c.slug) ?? [];
        return (
          <section key={c.slug} className="section" aria-labelledby={`s-${c.slug}`}>
            <h2 id={`s-${c.slug}`}>{pick(c.name_en, c.name_te)}</h2>
            {items.length ? <ul className="cards-grid grid-3">{items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
              : <p className="muted">{t("svc.empty")} <Link to="/contact?type=new_listing">{t("shops.suggest")}</Link></p>}
          </section>
        );
      })}
      {onMap && places.data && <TownPlaces more={places.data.items.length > 0}>{(start) => <>
        <TownKinds kinds={SERVICE_CATS} selected={kind ? [kind] : []} onPick={setKind} />
        <TownList start={start} category={kind || SERVICE_CATS.map(([c]) => c).join(",")} own={places.data.items} noTypes />
      </>}</TownPlaces>}
      {missing.length > 0 && <p className="small muted" data-testid="services-missing">{pick("Not listed yet", "ఇంకా చేర్చనివి")}: {missing.map((c) => pick(c.name_en, c.name_te)).join(" · ")}.{" "}
        <Link to="/contact?type=new_listing">{t("shops.suggest")}</Link></p>}
      <p className="notice notice-info" style={{ marginTop: 24 }}>{t("svc.docsTip")}</p>
    </div>
  );
}
