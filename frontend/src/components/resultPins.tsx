import L from "leaflet";
import { useEffect } from "react";
import { shopKey } from "./localRetail";
import { metresBetween } from "./myApartment";

/* Pins for the results map. The list hands over the very rows it shows (ReportRows), so the map and the list always
   agree under the same filters. Pins that would overlap at the current zoom are drawn as one group with a count. */

export type ResultRow = { id: string; name: string; type: string; area?: string | null; lat?: number; lon?: number; pos?: string | null; band?: number };
export type ResultPin = { id: string; name: string; kind: string; lat: number; lon: number; rough: boolean; area?: string | null };

/** Rendered by a list with the rows it shows after every filter. Clears them when the list goes away. */
export function ReportRows({ rows, onRows }: { rows: readonly ResultRow[]; onRows: (rows: readonly ResultRow[]) => void }) {
  const key = rows.map((r) => `${r.id}@${r.lat},${r.lon}`).join("|");
  useEffect(() => { onRows(rows); }, [key, onRows]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onRows([]), [onRows]);
  return null;
}

const placed = (r: ResultRow): r is ResultRow & { lat: number; lon: number } => typeof r.lat === "number" && typeof r.lon === "number";

/** The two lists as one: a shop in both (same reference, or same name within 150 m) counts once. */
export function mergeRows(main: readonly ResultRow[], more: readonly ResultRow[]): ResultRow[] {
  const ids = new Set(main.map((r) => r.id));
  const byName = new Map<string, ResultRow[]>();
  for (const r of main) byName.set(shopKey(r.name), [...(byName.get(shopKey(r.name)) ?? []), r]);
  return [...main, ...more.filter((r) => !ids.has(r.id) && placed(r)
    && !byName.get(shopKey(r.name))?.some((m) => placed(m) && metresBetween(m, r) < 150))];
}

/** Rows with a position, one pin per place; a place without one stays in the list only. */
export function toPins(rows: readonly ResultRow[]): ResultPin[] {
  const pins = new Map<string, ResultPin>();
  for (const r of rows) {
    if (!placed(r) || pins.has(r.id)) continue;
    pins.set(r.id, { id: r.id, name: r.name, kind: r.type, lat: r.lat, lon: r.lon, rough: r.pos === "estimate", area: r.area });
  }
  return [...pins.values()];
}

export type PinGroup = { key: string; pins: ResultPin[]; lat: number; lon: number };

/** Groups pins falling in the same square of the map. The squares belong to the world at that zoom, not to the
    screen, so groups stay put while the map is dragged. */
export function groupPins(pins: readonly ResultPin[], zoom: number, cell = zoom >= 18 ? 34 : 62): PinGroup[] {
  const cells = new Map<string, ResultPin[]>();
  for (const p of pins) {
    const { x, y } = L.CRS.EPSG3857.latLngToPoint(L.latLng(p.lat, p.lon), zoom);
    const key = Math.floor(x / cell) + ":" + Math.floor(y / cell);
    const inside = cells.get(key);
    if (inside) inside.push(p); else cells.set(key, [p]);
  }
  return [...cells].map(([key, inside]) => ({
    key: `${zoom}/${key}/${inside.map((p) => p.id).join(",")}`, pins: inside,
    lat: inside.reduce((n, p) => n + p.lat, 0) / inside.length, lon: inside.reduce((n, p) => n + p.lon, 0) / inside.length,
  }));
}

type Draw = {
  icon: (kind: string) => string; // the category's drawing, as SVG
  popup: (pin: ResultPin) => HTMLElement;
  groupLabel: (n: number) => string;
  groupPopup: (pins: ResultPin[]) => HTMLElement;
};

/** The place whose popup is open on a map. Kept while pins are redrawn (a zoom, or places arriving late), so the popup comes back. */
const openPin = new WeakMap<L.Map, string>();

/** Keeps the pins of the visible part of the map up to date. Returns a function that removes them. */
export function drawPins(map: L.Map, pins: readonly ResultPin[], draw: Draw): () => void {
  const layer = L.layerGroup().addTo(map);
  const shown = new Map<string, L.Marker>();
  let redrawing = false; // a popup closing now was closed by us, not by the visitor
  const refresh = () => {
    const view = map.getBounds().pad(0.4);
    const want = new Map(groupPins(pins, map.getZoom()).filter((g) => view.contains([g.lat, g.lon])).map((g) => [g.key, g]));
    // Only what changed is redrawn, so an open popup survives a small move of the map.
    redrawing = true;
    for (const [key, marker] of shown) if (!want.has(key)) { layer.removeLayer(marker); shown.delete(key); }
    redrawing = false;
    let reopen: L.Marker | undefined;
    for (const [key, group] of want) {
      if (shown.has(key)) continue;
      const one = group.pins.length === 1 ? group.pins[0] : null;
      const label = one ? one.name : draw.groupLabel(group.pins.length);
      const size = one ? 34 : group.pins.length < 10 ? 38 : group.pins.length < 100 ? 44 : 52;
      const face = document.createElement("span");
      if (one) face.innerHTML = draw.icon(one.kind); else face.textContent = String(group.pins.length);
      const marker = L.marker([group.lat, group.lon], {
        icon: L.divIcon({ className: one ? "map-pin" + (one.rough ? " is-rough" : "") : "map-group", html: face, iconSize: [size, size] }),
        title: label, riseOnHover: true,
      });
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", label));
      if (one) {
        marker.bindPopup(() => draw.popup(one), { maxWidth: 230, autoPanPaddingTopLeft: [58, 12] }); // clear of the zoom buttons
        marker.on("popupopen", () => openPin.set(map, one.id));
        marker.on("popupclose", (e) => {
          if (redrawing) e.popup.getElement()?.remove(); // at once: a fading copy would sit on top of the new one
          else if (openPin.get(map) === one.id) openPin.delete(map);
        });
        if (openPin.get(map) === one.id && map.getBounds().contains([one.lat, one.lon])) reopen = marker;
      }
      else marker.on("click", () => {
        const box = L.latLngBounds(group.pins.map((p) => [p.lat, p.lon] as [number, number]));
        const zoom = Math.min(map.getMaxZoom(), Math.max(map.getZoom() + 1, map.getBoundsZoom(box, false, L.point(40, 40))));
        if (map.getZoom() < map.getMaxZoom()) map.setView(box.getCenter(), zoom);
        else L.popup({ maxWidth: 260 }).setLatLng(marker.getLatLng()).setContent(draw.groupPopup(group.pins)).openOn(map); // several at one spot
      });
      layer.addLayer(marker);
      shown.set(key, marker);
    }
    if (reopen) reopen.openPopup();
  };
  refresh();
  map.on("moveend", refresh);
  return () => { redrawing = true; map.off("moveend", refresh); layer.remove(); };
}
