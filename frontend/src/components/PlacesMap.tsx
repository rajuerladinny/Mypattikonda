import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import type { LatLon } from "./cityDays";
import { lamp, spots, type CityLightsData } from "./cityMap";
import { useLowData } from "./lowData";

export type Pin = { slug: string; name: string; at: LatLon };

/** Moves numbers that would cover each other apart (a finger's width), so each can be tapped; a thin line leads back to the place. */
export function spread(real: LatLon[], apart: number, w: number, h: number): LatLon[] {
  const out = real.map((p) => [...p] as LatLon), edge = apart / 2;
  for (let n = 0; n < 60; n++) {
    for (let i = 0; i < out.length; i++) for (let j = 0; j < i; j++) {
      const dx = out[i][0] - out[j][0] || 0.1, dy = out[i][1] - out[j][1], d = Math.hypot(dx, dy);
      if (d >= apart) continue;
      const m = (apart - d) / 2;
      out[i][0] += (dx / d) * m; out[i][1] += (dy / d) * m; out[j][0] -= (dx / d) * m; out[j][1] -= (dy / d) * m;
    }
    for (const p of out) { p[0] = Math.max(edge, Math.min(w - edge, p[0])); p[1] = Math.max(edge, Math.min(h - edge, p[1])); }
  }
  return out;
}

/** Numbered places over the lights of the city, and the day's road, drawn as it is driven. Without `onChoose` the numbers are only a picture
    (the list beside it has the same places). */
export function PlacesMap({ pins, line, label, current, onChoose }: { pins: Pin[]; line?: LatLon[]; label: string; current?: string; onChoose?: (slug: string) => void }) {
  const saving = useLowData();
  const [open, setOpen] = useState(!saving);
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const q = useQuery({ queryKey: ["city-lights"], queryFn: () => request<CityLightsData>("/city-lights"), staleTime: Infinity, enabled: open });

  useEffect(() => {
    if (!open) return;
    const see = new ResizeObserver(([e]) => setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    see.observe(box.current!);
    return () => see.disconnect();
  }, [open]);

  const view = useMemo(() => {
    if (!size?.[0] || !pins.length) return null;
    const [w, h] = size, all = [...pins.map((p) => p.at), ...(line ?? [])], lat = all.map((p) => p[0]), lon = all.map((p) => p[1]);
    const [s, n, a, b] = [Math.min(...lat), Math.max(...lat), Math.min(...lon), Math.max(...lon)], pad = 52;
    const f = Math.cos((((s + n) / 2) * Math.PI) / 180), k = Math.min((h - 2 * pad) / Math.max(n - s, 0.01), (w - 2 * pad) / (Math.max(b - a, 0.01) * f));
    const at = (y: number, x: number): LatLon => [(x - (a + b) / 2) * f * k + w / 2, ((s + n) / 2 - y) * k + h / 2];
    const real = pins.map((p) => at(...p.at));
    return { w, h, k, at, real, shown: spread(real, 46, w, h) };
  }, [size, pins, line]);

  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d");
    if (!el || !g || !view) return;
    const { w, h, at } = view, dpr = Math.min(devicePixelRatio || 1, 2);
    el.width = w * dpr; el.height = h * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#04201a"; g.fillRect(0, 0, w, h);
    if (q.data) {
      const mint = lamp("80,190,150"), z = Math.min(3.4, 1.5 + view.k / 2500), { xy } = spots(q.data, at);
      g.globalCompositeOperation = "lighter"; g.globalAlpha = view.k > 5000 ? 0.5 : 0.8; // close up the lights are larger: softer, so the road stands out
      for (let i = 0; i < xy.length; i += 2) if (xy[i] > -4 && xy[i + 1] > -4 && xy[i] < w + 4 && xy[i + 1] < h + 4) g.drawImage(mint, xy[i] - z, xy[i + 1] - z, z * 2, z * 2);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    }
    g.strokeStyle = "#ffd977"; g.lineWidth = 1.5;
    view.real.forEach((p, i) => { g.beginPath(); g.moveTo(...p); g.lineTo(...view.shown[i]); g.stroke(); });
    if (!line) return;
    const back = g.getImageData(0, 0, el.width, el.height), road = line.map((p) => at(...p));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const done = calm ? 1 : Math.min(1, Math.max(0, now - start) / 2200), n = Math.max(2, Math.ceil(done * road.length));
      g.putImageData(back, 0, 0); g.lineJoin = g.lineCap = "round";
      for (const [colour, wide] of [["#ffd97733", 11], ["#ffd977", 3.5]] as const) {
        g.strokeStyle = colour; g.lineWidth = wide; g.beginPath();
        road.slice(0, n).forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
        g.stroke();
      }
      if (done < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [view, q.data, line]);

  if (!open) return <div className="wrap night-show"><button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>Show the map</button></div>;
  return <div className="night-map" ref={box} data-testid="places-map" role={onChoose ? "group" : "img"} aria-label={label}>
    <canvas ref={canvas} aria-hidden="true" />
    {view && pins.map((p, i) => {
      const style = { left: view.shown[i][0], top: view.shown[i][1] };
      return onChoose
        ? <button key={p.slug} type="button" className="night-pin" style={style} aria-label={`${i + 1}. ${p.name}`} aria-pressed={p.slug === current} onClick={() => onChoose(p.slug)}><b>{i + 1}</b></button>
        : <span key={p.slug} className="night-pin" style={style} aria-hidden="true"><b>{i + 1}</b></span>;
    })}
  </div>;
}
