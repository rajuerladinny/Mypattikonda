import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { IN_APP } from "../inApp";
import { useOoru } from "../ooru";
import { useLocalities, type CityRow } from "./cityNearby";
import { localMapUrl } from "./localRetail";
import { useLowData } from "./lowData";
import { hasChosenStart, hasPosition, inCity, isAway, saveArea, useMyApartment, type Locality } from "./myApartment";
import "./city-lights.css";

/* The city as lights: every place of the city's list is a point on a dark map that moves under a fixed ring. What is inside
   the ring is counted by kind at once, on the phone; only the names of the nearest places come from the server. Choosing a
   sector or an area makes it the starting point of the lists below too (saveArea). Gurugram first; the words are English. */

const KINDS = ([
  ["food", "Food and cafés", "restaurants,bakeries,cafes-juice"], ["groceries", "Groceries", "kirana,supermarkets"],
  ["pharmacies", "Pharmacies", "pharmacies"], ["hospitals", "Hospitals, clinics", "hospitals,clinics"], ["banks", "Banks, ATMs", "banks-atms"],
  ["schools", "Schools", "schools,tuition-preschools,colleges"], ["worship", "Temples, mosques", "places-of-worship"], ["other", "Other places", ""],
] as const).filter(([k]) => !IN_APP || (k !== "pharmacies" && k !== "hospitals"));
const NAMED = KINDS.filter(([, , c]) => c).map(([, , c]) => c).join(",");
const RINGS = [500, 1000, 2000];
const km = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);
const about = (m: number) => (m < 100 ? "under 100 m" : m < 1000 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`);

type Data = { south: number; west: number; step: number; total: number; lights: Record<string, number[]>; edge: [number, number][] | null };
type Spot = { x: number; y: number }; // metres east and south of the city's centre
type Seen = { counts: number[]; area: Locality | null };

/** A round glow, drawn once and stamped for every light: far cheaper than a shadow for each. */
function lamp(rgb: string): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = 48;
  const g = c.getContext("2d")!, f = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  for (const [at, a] of [[0, 1], [0.2, 0.88], [0.3, 0.25], [1, 0]]) f.addColorStop(at, `rgba(${rgb},${a})`);
  g.fillStyle = f; g.fillRect(0, 0, 48, 48);
  return c;
}

const sectorOf = (l: Locality) => /^Sector (\d+[A-Z]?)$/.exec(l.name)?.[1];

export default function CityLights() {
  const { town } = useOoru();
  const saving = useLowData();
  const [open, setOpen] = useState(!saving);
  if (!open) return <div className="lights"><button type="button" className="lights-open" onClick={() => setOpen(true)}>Show the map of {town.name_en}</button></div>;
  return <LightsMap />;
}

function LightsMap() {
  const { town } = useOoru();
  const centre = town.centre!;
  const [home] = useMyApartment();
  const areas = useLocalities(true).data;
  const q = useQuery({ queryKey: ["city-lights"], queryFn: () => request<Data>("/city-lights"), staleTime: Infinity });
  const [ring, setRing] = useState(1000);
  const [kind, setKind] = useState(-1);
  const [seen, setSeen] = useState<Seen>({ counts: KINDS.map(() => 0), area: null });
  const [rest, setRest] = useState<Spot>({ x: 0, y: 0 }); // where the map last came to rest
  const [typed, setTyped] = useState("");
  const [missing, setMissing] = useState("");
  const [held, setHeld] = useState(false); // tapped: one finger now moves the map every way; until then up and down scroll the page

  const east = 111_320 * Math.cos((centre.lat * Math.PI) / 180), south = 110_850;
  const toSpot = (p: { lat: number; lon: number }): Spot => ({ x: (p.lon - centre.lon) * east, y: (centre.lat - p.lat) * south });
  const city = useMemo(() => {
    if (!q.data) return null;
    const d = q.data;
    const at = (lat: number, lon: number) => [(lon - centre.lon) * east, (centre.lat - lat) * south] as const;
    const xy: number[] = [], of: number[] = [];
    KINDS.forEach(([k], n) => {
      let row = 0;
      const flat = d.lights[k] ?? [];
      for (let i = 0; i < flat.length; i += 2) { row += flat[i]; xy.push(...at(d.south + row / d.step, d.west + flat[i + 1] / d.step)); of.push(n); }
    });
    return { xy: Float32Array.from(xy), of: Uint8Array.from(of), edge: (d.edge ?? []).map(([a, b]) => at(a, b)) };
  }, [q.data, centre.lat, centre.lon, east]);
  const named = useMemo(() => (areas ?? []).map((l) => ({ l, ...toSpot(l) })), [areas]); // eslint-disable-line react-hooks/exhaustive-deps -- the centre is the town's
  const sectors = useMemo(() => (areas ?? []).filter(sectorOf).sort((a, b) => parseInt(sectorOf(a)!) - parseInt(sectorOf(b)!) || a.name.localeCompare(b.name)), [areas]);

  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), dial = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, s: 0, w: 0, h: 0, t0: 0, fly: 0, frame: 0, told: 0, timer: 0 });
  const now = useRef({ city, named, ring, kind });
  now.current = { city, named, ring, kind };
  const lamps = useRef<{ gold: HTMLCanvasElement; mint: HTMLCanvasElement } | null>(null);
  const calm = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const whole = () => Math.min(view.current.w, view.current.h) / 17_000;
  const limit = (s: number) => Math.max(whole() * 0.6, Math.min(0.35, s));

  const look = () => {
    const v = view.current, { city: c, named: all, ring: r } = now.current;
    if (!c) return;
    const counts = KINDS.map(() => 0);
    for (let i = 0, n = c.of.length; i < n; i++) if (Math.hypot(c.xy[2 * i] - v.x, c.xy[2 * i + 1] - v.y) <= r) counts[c.of[i]]++;
    let area: Locality | null = null, d = 2500;
    for (const a of all) { const m = Math.hypot(a.x - v.x, a.y - v.y); if (m < d) { d = m; area = a.l; } }
    setSeen({ counts, area });
  };
  const draw = (time: number) => {
    const v = view.current, g = canvas.current?.getContext("2d"), { city: c, named: all, ring: r, kind: k } = now.current;
    v.frame = 0;
    if (!g || !c || !v.w) return;
    const lit = (lamps.current ??= { gold: lamp("255,217,119"), mint: lamp("111,220,176") });
    const age = calm ? 1e9 : time - v.t0, front = age * 9, size = Math.max(1.3, Math.min(5, v.s * 34)), cx = v.w / 2, cy = v.h / 2;
    const X = (x: number) => (x - v.x) * v.s + cx, Y = (y: number) => (y - v.y) * v.s + cy;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#04201a"; g.fillRect(0, 0, v.w, v.h);
    if (c.edge.length) {
      g.beginPath(); c.edge.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath();
      g.fillStyle = "#072b22"; g.fill(); g.strokeStyle = "#2c7560"; g.lineWidth = 1.5; g.stroke();
    }
    for (const bright of k < 0 ? [true] : [false, true]) {
      g.globalCompositeOperation = bright ? "lighter" : "source-over";
      g.fillStyle = "#1a5140";
      for (let i = 0, n = c.of.length; i < n; i++) {
        if ((k < 0 || c.of[i] === k) !== bright) continue;
        const x = c.xy[2 * i], y = c.xy[2 * i + 1], px = X(x), py = Y(y);
        if (px < -9 || py < -9 || px > v.w + 9 || py > v.h + 9) continue;
        const far = Math.hypot(x, y);
        if (far > front) continue;
        if (!bright) { g.fillRect(px, py, 1.5, 1.5); continue; }
        const near = Math.hypot(x - v.x, y - v.y) <= r || front - far < 1500, z = (near ? size * 1.35 : size) * 2.4;
        g.drawImage(near ? lit.gold : lit.mint, px - z, py - z, z * 2, z * 2);
      }
    }
    g.globalCompositeOperation = "source-over";
    g.beginPath(); g.arc(cx, cy, r * v.s, 0, 7); g.strokeStyle = "#ffd977"; g.lineWidth = 2.5; g.stroke();
    g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fillStyle = "#fff"; g.fill();
    if (v.s > 0.045) {
      g.font = '700 13px "DM Sans", system-ui, sans-serif'; g.textAlign = "center"; g.lineWidth = 4;
      const used: [number, number, number][] = [];
      for (const a of all) {
        const px = X(a.x), py = Y(a.y), w = g.measureText(a.l.name).width / 2 + 8;
        if (px < 30 || px > v.w - 30 || py < 20 || py > v.h - 70 || Math.hypot(px - cx, py - cy) < 26) continue;
        if (used.some((u) => Math.abs(u[0] - px) < u[2] + w && Math.abs(u[1] - py) < 20)) continue;
        used.push([px, py, w]);
        g.strokeStyle = "#04201a"; g.strokeText(a.l.name, px, py); g.fillStyle = "#e6f7ee"; g.fillText(a.l.name, px, py);
      }
    }
    clearTimeout(v.timer);
    if (time - v.told > 120) { v.told = time; look(); }
    v.timer = window.setTimeout(() => { look(); setRest({ x: v.x, y: v.y }); }, 160);
    if (age < 2600) ask();
  };
  const paint = useRef(draw);
  paint.current = draw;
  const ask = () => { const v = view.current; if (!v.frame) v.frame = requestAnimationFrame((t) => paint.current(t)); };
  const go = (x: number, y: number, s: number) => {
    const v = view.current, id = ++v.fly, from = { x: v.x, y: v.y, s: v.s }, began = performance.now(), long = calm ? 1 : 900;
    const step = (t: number) => {
      if (id !== view.current.fly) return;
      const part = Math.min(1, Math.max(0, (t - began) / long)), e = 1 - (1 - part) ** 3;
      v.x = from.x + (x - from.x) * e; v.y = from.y + (y - from.y) * e; v.s = from.s * (s / from.s) ** e;
      ask();
      if (part < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // The canvas follows its box; the lights come on once the city is here.
  const ready = !!city;
  useEffect(() => {
    const el = canvas.current, v = view.current;
    if (!ready || !el) return;
    const fit = () => {
      const b = el.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      v.w = b.width; v.h = b.height; el.width = v.w * dpr; el.height = v.h * dpr;
      el.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!v.s) { v.s = whole(); v.t0 = performance.now(); }
      ask();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el); fit();
    return () => { ro.disconnect(); clearTimeout(v.timer); cancelAnimationFrame(v.frame); v.frame = 0; };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps -- draws through refs
  useEffect(() => { ask(); }, [ring, kind, named]); // eslint-disable-line react-hooks/exhaustive-deps -- the same
  // The starting point of the lists (this phone, or a chosen area) is where the map goes.
  const start = hasChosenStart() && isAway(home) && hasPosition(home) && inCity(home) ? home : null;
  useEffect(() => {
    if (!ready || !start) return;
    const p = toSpot(start);
    go(p.x, p.y, limit(Math.max(0.075, Math.min(view.current.w, view.current.h) / 5200)));
  }, [ready, start?.id, start?.lat, start?.lon]); // eslint-disable-line react-hooks/exhaustive-deps -- where, not how
  useEffect(() => {
    if (!held) return;
    const away = (e: Event) => { if (!stage.current?.contains(e.target as Node)) setHeld(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [held]);

  const fingers = useRef(new Map<number, [number, number]>()), travel = useRef(0), gap = useRef(0);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size === 1) travel.current = 0;
    gap.current = 0; view.current.fly++;
  };
  const move = (e: PointerEvent) => {
    const all = fingers.current, old = all.get(e.pointerId), v = view.current;
    if (!old || !v.s) return;
    const dx = e.clientX - old[0], dy = e.clientY - old[1];
    all.set(e.pointerId, [e.clientX, e.clientY]);
    travel.current += Math.abs(dx) + Math.abs(dy);
    v.x -= dx / v.s / all.size; v.y -= dy / v.s / all.size;
    if (all.size === 2) {
      const [a, b] = [...all.values()], apart = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap.current) v.s = limit((v.s * apart) / gap.current);
      gap.current = apart; travel.current = 99;
    }
    ask();
  };
  const up = (e: PointerEvent) => {
    const v = view.current;
    if (!fingers.current.delete(e.pointerId)) return;
    gap.current = 0;
    if (fingers.current.size || travel.current > 8 || !v.s) return;
    setHeld(true);
    const b = canvas.current!.getBoundingClientRect();
    go(v.x + (e.clientX - b.left - v.w / 2) / v.s, v.y + (e.clientY - b.top - v.h / 2) / v.s, Math.max(v.s, 0.07));
  };
  const cancel = (e: PointerEvent) => { fingers.current.delete(e.pointerId); gap.current = 0; };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key], v = view.current;
    if (!by || e.target !== e.currentTarget || !v.s) return;
    e.preventDefault();
    go(v.x + (by[0] * 70) / v.s, v.y + (by[1] * 70) / v.s, v.s);
  };

  const number = start && sectors.find((l) => l.name === start.name);
  const choose = (v: string) => {
    setTyped(v);
    const want = v.trim().toUpperCase().replace(/^SECTOR\s*/, ""), hit = sectors.find((l) => sectorOf(l) === want);
    setMissing(want && !hit && !sectors.some((l) => sectorOf(l)!.startsWith(want)) ? `Sector ${want} is not in our list yet.` : "");
    if (hit) saveArea(hit);
  };
  useEffect(() => {
    const row = dial.current, on = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && on) row.scrollTo({ left: on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2, behavior: calm ? "auto" : "smooth" });
  }, [number?.name, calm]);

  // Names of the nearest places, once the map rests: rounded to about 100 m, as everywhere on the site.
  const lat = +(centre.lat - rest.y / south).toFixed(3), lon = +(centre.lon + rest.x / east).toFixed(3);
  const wanted = kind < 0 ? NAMED : KINDS[kind][2];
  const near = useQuery({
    queryKey: ["nearby-six", lat, lon, ring, wanted], enabled: ready && !!wanted, staleTime: 10 * 60_000, placeholderData: (old) => old,
    queryFn: () => request<{ places: CityRow[] }>("/nearby", { params: { lat, lon, radius: ring, category: wanted, limit: 6 } }).then((r) => r.places),
  });
  const total = seen.counts.reduce((a, b) => a + b, 0), top = Math.max(1, ...seen.counts);
  if (q.isError) return <div className="lights"><p className="lights-note">The map could not load. The list below still works. <button type="button" className="lights-open" onClick={() => void q.refetch()}>Try again</button></p></div>;
  return <div className="lights" data-testid="city-lights">
    <div ref={stage} className="lights-stage" data-held={held || undefined} tabIndex={0} role="application" aria-label={`Map of ${town.name_en}. Tap a place, or use the arrow keys, to move.`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={keys}>
      <canvas ref={canvas} />
      <p className="lights-lead">{q.data ? `${city!.of.length.toLocaleString("en-IN")} places. Tap one part of the city, or drag it.` : "Lighting up the city…"}</p>
      <div className="lights-zoom">
        <button type="button" aria-label="Closer" onClick={() => go(view.current.x, view.current.y, limit(view.current.s * 1.8))}>+</button>
        <button type="button" aria-label="Whole city" onClick={() => go(0, 0, whole())}>−</button>
      </div>
      <button type="button" className="lights-where" data-testid="lights-where" disabled={!seen.area}
        onClick={() => { if (seen.area) saveArea(seen.area); document.getElementById("around-you")?.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); }}>
        {seen.area ? <>Near {seen.area.name} <span aria-hidden="true">↓</span><span className="sr-only">: open the full list</span></> : "Away from the listed areas"}</button>
    </div>
    <div className="wrap lights-panel">
      {sectors.length > 0 && <section aria-labelledby="lights-sector">
        <h2 id="lights-sector">Which sector?</h2>
        <label>Type a number <input inputMode="text" autoComplete="off" maxLength={10} placeholder="56" value={typed} onChange={(e) => choose(e.target.value)} /></label>
        <div className="lights-row lights-dial" ref={dial}>{sectors.map((l) => <button key={l.name} type="button" aria-label={l.name} aria-pressed={number === l}
          onClick={() => { setMissing(""); setTyped(sectorOf(l)!); saveArea(l); }}>{sectorOf(l)}</button>)}</div>
        <p className="lights-missing" role="status">{missing}</p>
      </section>}
      <div className="lights-two">
        <section aria-labelledby="lights-count">
          <h2 id="lights-count">{total.toLocaleString("en-IN")} places within {km(ring)}</h2>
          <div className="lights-row" role="group" aria-label="How far">{RINGS.map((r) => <button key={r} type="button" aria-pressed={r === ring} onClick={() => setRing(r)}>{km(r)}</button>)}</div>
          <div className="lights-bars">{KINDS.map(([k, label], i) => <button key={k} type="button" aria-pressed={kind === i} onClick={() => setKind(kind === i ? -1 : i)}>
            <span>{label}</span><i style={{ width: seen.counts[i] ? `max(4px, ${(seen.counts[i] / top) * 100}%)` : 0 }} /><b>{seen.counts[i].toLocaleString("en-IN")}</b></button>)}</div>
        </section>
        <section aria-labelledby="lights-near">
          <h2 id="lights-near">{kind < 0 ? "Nearest places" : `Nearest: ${KINDS[kind][1].toLowerCase()}`}</h2>
          {!wanted ? <p className="lights-note">Shops of every other kind. See them by name in the list below.</p>
            : near.data?.length ? <ol>{near.data.map((p) => <li key={p.id}><a href={localMapUrl({ ...p, area: p.area ?? "" })} target="_blank" rel="noreferrer">{p.name}</a><span>{about(p.dist)}</span></li>)}</ol>
            : near.isFetching || !ready ? <p className="lights-note">Looking…</p> : <p className="lights-note">Nothing listed here yet. Move the map or widen the ring.</p>}
        </section>
      </div>
      <p className="lights-credit">Each light is a place from open map data: © OpenStreetMap contributors and Overture Maps. Not yet visited by Mana Ooru, so check before you go.</p>
    </div>
  </div>;
}
