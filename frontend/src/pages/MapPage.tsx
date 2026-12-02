import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Group, type PlaceCard as Place } from "../api";
import { OpenBadge } from "../components/OpenBadge";
import { useLang, type Key } from "../i18n";
import { placePath, useTitle } from "../util";
import { useOoru } from "../ooru";

const GROUP_COLOR: Record<Group, string> = { shops: "#174AC6", services: "#C23B22", education: "#3C7A4A", movies: "#7A1F4B", landmarks: "#B07A12", visit: "#E0782B" };
const FILTERS: { id: Group | ""; key: Key }[] = [
  { id: "", key: "map.all" }, { id: "shops", key: "cat.shops" }, { id: "services", key: "cat.services" },
  { id: "education", key: "cat.education" }, { id: "movies", key: "cat.movies" }, { id: "visit", key: "nav.visit" },
];

type Geo = { state: "idle" | "locating" | "ok" | "denied"; lat?: number; lng?: number };

export function MapPage() {
  const { t, pick } = useLang();
  const { town } = useOoru();
  useTitle(t("map.title"));
  const [params, setParams] = useSearchParams();
  const group = (params.get("group") ?? "") as Group | "";
  const [geo, setGeo] = useState<Geo>({ state: "idle" });
  const near = geo.state === "ok" ? { near_lat: geo.lat, near_lng: geo.lng } : {};
  const q = useQuery({
    queryKey: ["places", { mapped: true, group, ...near }],
    queryFn: () => api.places({ mapped: "true", group: group || undefined, limit: 100, ...near }),
  });
  const items = q.data?.items ?? [];

  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meMarker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!mapEl.current || map.current) return;
    map.current = L.map(mapEl.current, { scrollWheelZoom: false }).setView([town.latitude ?? 15.4, town.longitude ?? 77.52], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, lg = layer.current;
    if (!m || !lg) return;
    lg.clearLayers();
    const bounds: L.LatLngExpression[] = [];
    items.forEach((p) => {
      if (p.latitude == null || p.longitude == null) return;
      const pos: L.LatLngExpression = [p.latitude, p.longitude];
      bounds.push(pos);
      const marker = L.circleMarker(pos, { radius: 9, color: "#fff", weight: 2, fillColor: GROUP_COLOR[p.category.group], fillOpacity: 1 });
      const a = document.createElement("a");
      a.href = placePath(p);
      a.textContent = pick(p.name_en, p.name_te);
      const wrap = document.createElement("div");
      wrap.append(a, document.createElement("br"), pick(p.category.name_en, p.category.name_te));
      marker.bindPopup(wrap).bindTooltip(pick(p.name_en, p.name_te));
      lg.addLayer(marker);
    });
    if (geo.state === "ok" && geo.lat != null && geo.lng != null) bounds.push([geo.lat, geo.lng]);
    if (bounds.length > 1) m.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 17 });
    else if (bounds.length === 1) m.setView(bounds[0], 16);
  }, [items, geo, pick]);

  const locate = () => {
    if (!navigator.geolocation) { setGeo({ state: "denied" }); return; }
    setGeo({ state: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setGeo({ state: "ok", lat: latitude, lng: longitude });
        if (map.current) {
          meMarker.current?.remove();
          meMarker.current = L.circleMarker([latitude, longitude], { radius: 8, color: "#174AC6", weight: 3, fillColor: "#fff", fillOpacity: 1 })
            .bindTooltip(t("map.nearMe")).addTo(map.current);
        }
      },
      () => setGeo({ state: "denied" }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("map.title")}</nav>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{t("map.title")}</h1>
        <button type="button" className="btn" onClick={locate} disabled={geo.state === "locating"}>📍 {t("map.nearMe")}</button>
      </div>
      <div className="seg" role="group" aria-label={t("shops.filters")} style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <Link key={f.id || "all"} to={f.id ? `/map?group=${f.id}` : "/map"} aria-current={group === f.id}
            onClick={(e) => { e.preventDefault(); setParams(f.id ? { group: f.id } : {}, { replace: true }); }}>{t(f.key)}</Link>
        ))}
      </div>
      <p className="small muted" aria-live="polite" style={{ margin: "0 0 8px" }}>
        {geo.state === "locating" ? t("map.locating") : geo.state === "denied" ? t("map.denied") : geo.state === "ok" ? t("map.privacy") : t("map.notOnMap")}
      </p>
      <div className="map-layout">
        <div ref={mapEl} className="map-box" role="region" aria-label={t("map.title")} />
        <ol className="map-list" aria-label={t("map.all")}>
          {items.map((p) => <MapListItem key={p.slug} p={p} />)}
        </ol>
      </div>
    </div>
  );
}

function MapListItem({ p }: { p: Place }) {
  const { t, pick } = useLang();
  const d = p.distance_km;
  return (
    <li>
      <span className="map-dot" style={{ background: GROUP_COLOR[p.category.group] }} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        <Link to={placePath(p)}><strong>{pick(p.name_en, p.name_te)}</strong></Link>
        <div className="small muted">{pick(p.category.name_en, p.category.name_te)}{p.landmark && ` · ${p.landmark}`}</div>
        <OpenBadge status={p.open_status} compact />
      </div>
      {d != null && <span className="map-dist">{d < 1 ? t("map.m", { d: Math.round(d * 1000) }) : t("map.km", { d: d.toFixed(1) })}</span>}
    </li>
  );
}
