import { useQuery } from "@tanstack/react-query";
import { Suspense, lazy, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../../api";
import { AdSlot } from "../../components/AdSlot";
import { directionsUrl } from "../../components/directions";
import { LoadFailed, unlessMissing } from "../../components/LoadFailed";
import { Picture } from "../../components/Picture";
import { ReadAloud } from "../../components/ReadAloud";
import { trackTap } from "../../components/shareCount";
import { thisPageLink } from "../../components/shareLink";
import { TempleTop } from "../../components/TempleTop";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useTitle } from "../../util";
import { NotFound } from "../NotFound";
import { DistanceLabel, roundKm } from "../Visit";
import { kmBetween } from "./km";

const RoadDistances = lazy(() => import("../distance/List"));

/** A place's page in a town with the night look (Gurugram). Other towns: PlacePage.tsx. */
export default function LightsPlace() {
  const readRef = useRef<HTMLDivElement>(null);
  const { slug } = useParams();
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["place", slug], queryFn: () => api.place(slug!), retry: unlessMissing });
  const others = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips });
  const p = q.data;
  useTitle(p ? pick(p.name_en, p.name_te) : t("nav.visit"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!p) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  const tr = p.travel ?? {};
  const name = pick(p.name_en, p.name_te);
  const other = lang === "te" ? p.name_en : p.name_te;
  const highlights = lang === "te" && tr.highlights_te?.length ? tr.highlights_te : tr.highlights_en ?? [];
  const tips = lang === "te" && tr.tips_te?.length ? tr.tips_te : tr.tips_en ?? [];
  const rituals = lang === "te" && tr.rituals_te?.length ? tr.rituals_te : tr.rituals_en ?? [];
  const dir = directionsUrl(p, town, p.travel);
  const here = p.latitude != null && p.longitude != null ? { lat: p.latitude, lng: p.longitude } : null;
  const nearby = (others.data?.items ?? []).filter((o) => o.slug !== p.slug && o.latitude != null && here)
    .map((o) => ({ o, km: kmBetween(here!, { lat: o.latitude!, lng: o.longitude! }) })).sort((a, b) => a.km - b.km).slice(0, 3);
  const inTrips = (trips.data ?? []).filter((x) => x.stops.some((s) => s.place.slug === p.slug));
  const share = [name, tr.deity_en && pick(tr.deity_en, tr.deity_te), dir && `${t("visit.directions")}: ${dir}`,
    thisPageLink(lang)].filter(Boolean).join("\n");
  const main = p.photos[0];
  const summary = p.summary && pick(p.summary, p.summary_te);

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/visit">{t("nav.visit")}</Link> / {name}</nav>
      <header className="place-head">
        <p className="eyebrow">{pick(p.category.name_en, p.category.name_te)}</p>
        <h1 lang={lang === "te" && p.name_te ? "te" : undefined}>{name}</h1>
        {other && other !== name && <p className="te" lang={lang === "te" ? "en" : "te"}>{other}</p>}
        {summary && <p style={{ fontSize: "1.125rem", maxWidth: 760, margin: 0 }}>{summary}</p>}
        <div style={{ marginTop: 12 }}><ReadAloud target={readRef} intro={[name, summary]} /></div>
      </header>
      <TempleTop place={p} route={dir} />

      <div className="place-layout">
        <div ref={readRef}>
          {main && (
            <figure style={{ margin: "0 0 24px" }} data-noread>
              <div className="gallery-main"><Picture photo={main} priority sizes="(min-width: 1024px) 760px, 100vw" /></div>
              <figcaption className="credit" style={{ marginTop: 8 }}>{main.caption && <>{main.caption} · </>}{t("place.photo")}: {main.credit} {main.source_url && <>· <a href={main.source_url} target="_blank" rel="noopener noreferrer">{t("place.photoSource")}</a></>}</figcaption>
            </figure>
          )}
          {p.description && <p style={{ fontSize: "1.0625rem" }}>{p.description}</p>}
          {highlights.length > 0 && (
            <section aria-labelledby="hl-h"><h2 id="hl-h">{t("visit.highlights")}</h2><ul className="visit-list">{highlights.map((h) => <li key={h}>{h}</li>)}</ul></section>
          )}
          {rituals.length > 0 && (
            <section aria-labelledby="rt-h" style={{ marginTop: 24 }}><h2 id="rt-h">{t("tmp.rituals")}</h2><ul className="visit-list">{rituals.map((x) => <li key={x}>{x}</li>)}</ul></section>
          )}
          {tr.festivals && tr.festivals.length > 0 && (
            <section aria-labelledby="fe-h" style={{ marginTop: 24 }}>
              <h2 id="fe-h">{t("visit.festivals")}</h2>
              <ul className="visit-list">{tr.festivals.map((f) => <li key={f.name_en}><strong>{pick(f.name_en, f.name_te)}</strong>{f.when && <span className="muted"> · {f.when}</span>}</li>)}</ul>
              <Link to="/events" className="small">{t("visit.events")}</Link>
            </section>
          )}
          {tips.length > 0 && (
            <section aria-labelledby="tip-h" style={{ marginTop: 24 }}>
              <h2 id="tip-h">{t("visit.tips")}</h2><ul className="visit-list">{tips.map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          )}
          {nearby.length > 0 && (
            <section aria-labelledby="nb-h" className="section" data-noread>
              <h2 id="nb-h">{t("visit.nearby")}</h2>
              <ul className="route-list">{nearby.map(({ o, km }) => (
                <li key={o.slug}><Link to={`/visit/${o.slug}`}><span><strong>{pick(o.name_en, o.name_te)}</strong></span><span className="small muted">{t("visit.fromHere", { k: roundKm(km) })}</span></Link></li>
              ))}</ul>
            </section>
          )}
          <Suspense fallback={null}><RoadDistances places={[p.slug]} /></Suspense>
          {inTrips.length > 0 && (
            <section aria-labelledby="it-h" className="section" data-noread>
              <h2 id="it-h">{t("visit.inTrip")}</h2>
              <ul className="route-list">{inTrips.map((x) => <li key={x.slug}><Link to={`/visit/trips/${x.slug}`}><span>{pick(x.title_en, x.title_te)}</span><span className="small muted">{x.days === 1 ? t("visit.days", { n: 1 }) : t("visit.daysN", { n: x.days })}</span></Link></li>)}</ul>
            </section>
          )}
        </div>
        <aside className="visit" aria-labelledby="pv-h">
          <h2 id="pv-h" style={{ fontSize: "1.25rem" }}>{t("place.visit")}</h2>
          <dl>
            {tr.deity_en && <div><dt>{t("visit.deity")}</dt><dd>{pick(tr.deity_en, tr.deity_te)}</dd></div>}
            {tr.district && <div><dt>{t("visit.district")}</dt><dd>{t("visit.state", { d: tr.district, s: tr.state ?? "" })}</dd></div>}
            <div><dt>{t("visit.directions")}</dt><dd>{p.town_km == null && !p.road_km && !tr.road_km ? t("visit.noLocation") : <DistanceLabel place={p} long />}</dd></div>
          </dl>
          <div className="btn-row">
            <Link className="btn btn-secondary" to="/buses">{t("visit.buses")}</Link>
          </div>
          <Link className="btn btn-secondary add-trip" style={{ width: "100%", marginTop: 12 }} to={`/trips/my?add=${p.slug}`} onClick={() => trackTap("place-add-trip")}>🧳 {lang === "kn" ? "ನನ್ನ ಪ್ರವಾಸಕ್ಕೆ ಸೇರಿಸಿ" : pick("Add to my trip", "నా యాత్రకు చేర్చండి")}</Link>
          {tr.official_url && <p style={{ marginTop: 12 }}><a href={tr.official_url} target="_blank" rel="noopener noreferrer">{p.category.slug === "temples" ? t("visit.official") : lang === "kn" ? "ಅಧಿಕೃತ ಜಾಲತಾಣ" : pick("Official website", "అధికారిక వెబ్‌సైట్")}</a></p>}
          <div style={{ marginTop: 16 }}>
            <a className="btn btn-quiet" style={{ width: "100%" }} href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer">{t("visit.share")}</a>
          </div>
        </aside>
      </div>

      <AdSlot placement="visit" />
      <section className="section small" aria-labelledby="src-h" style={{ maxWidth: 760 }}>
        <h2 id="src-h" style={{ fontSize: "1rem" }}>{t("visit.sources")}</h2>
        <ul>{(tr.sources ?? []).map((s) => <li key={s.title}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</li>)}</ul>
        <p className="muted">{t("visit.notChecked")} <Link to={`/contact?type=correction&place=${p.slug}`}>{t("footer.report")}</Link></p>
      </section>
    </div>
  );
}
