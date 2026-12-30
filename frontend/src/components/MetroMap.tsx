import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { request } from "../api";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { about, KINDS, km, lamp, spots, type CityLightsData } from "./cityMap";
import type { CityRow } from "./cityNearby";
import { localMapUrl } from "./localRetail";
import { useLowData } from "./lowData";
import { inCity, metresBetween } from "./myApartment";
import type { MetroData, Station } from "./metroMaps";
import "./city-lights.css";
import "./metro-map.css";

/* What is around each metro station: the lines glow on the city of lights, and a tapped station lights up and counts the
   places near it. The stations come from data/metro/<town>.json (checked against a second source); no fares or train times,
   which the operator's own site has. The phone's location stays on the phone: it only picks the nearest station. */

const RINGS = [300, 500, 1000];
const NAMED = KINDS.filter(([, , c]) => c).map(([, , c]) => c).join(",");

export default function MetroMap({ data }: { data: MetroData }) {
  const { town } = useOoru();
  const saving = useLowData();
  const [params, setParams] = useSearchParams();
  const { stations, lines } = data;
  const byId = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const current = byId.get(params.get("station") ?? "") ?? null;
  const linesOf = (s: Station) => lines.filter((l) => l.stops.includes(s.id));
  const [lineKey, setLineKey] = useState(() => (current && linesOf(current)[0].key) || lines[0].key);
  const [ring, setRing] = useState(500);
  const [kind, setKind] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [mapOpen, setMapOpen] = useState(!saving);
  const title = `What's around each ${town.name_en} metro station`;
  useTitle(current ? `Near ${current.name} metro station, ${town.name_en}` : title);

  const q = useQuery({ queryKey: ["city-lights"], queryFn: () => request<CityLightsData>("/city-lights"), staleTime: Infinity, enabled: mapOpen || !!current });
  const mid = useMemo(() => {
    const lat = stations.map((s) => s.lat), lon = stations.map((s) => s.lon);
    return { lat: (Math.min(...lat) + Math.max(...lat)) / 2, lon: (Math.min(...lon) + Math.max(...lon)) / 2 };
  }, [stations]);
  const at = useMemo(() => {
    const east = 111_320 * Math.cos((mid.lat * Math.PI) / 180);
    return (lat: number, lon: number) => [(lon - mid.lon) * east, (mid.lat - lat) * 110_850] as const;
  }, [mid]);
  const city = useMemo(() => (q.data ? spots(q.data, at) : null), [q.data, at]);

  const choose = (s: Station | null) => {
    const next = new URLSearchParams(params);
    if (s) next.set("station", s.id); else next.delete("station");
    setParams(next, { replace: true, preventScrollReset: true });
    if (s && !linesOf(s).some((l) => l.key === lineKey)) setLineKey(linesOf(s)[0].key);
  };
  const nearestTo = (p: { lat: number; lon: number }) => {
    if (!inCity(p)) { setSaid(`You seem to be outside ${town.name_en}. Choose a station below.`); return; }
    const best = stations.map((s) => ({ s, m: metresBetween(p, s) })).sort((a, b) => a.m - b.m)[0];
    choose(best.s);
    setSaid(`${best.s.name} is your nearest station: ${about(best.m)} away in a straight line.`);
  };
  const locate = (quiet = false) => {
    if (!navigator.geolocation) { setSaid("This phone can't share its location. Choose a station below."); return; }
    if (!quiet) { setBusy(true); setSaid(""); }
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); latest.current({ lat: p.coords.latitude, lon: p.coords.longitude }, quiet); },
      () => { setBusy(false); if (!quiet) setSaid("Couldn't get your location. Choose a station below."); },
      { enableHighAccuracy: !quiet, timeout: 15_000, maximumAge: quiet ? 300_000 : 0 });
  };
  // A phone that already shares its location needs no tap; a station chosen meanwhile, or in the address, wins.
  const latest = useRef<(p: { lat: number; lon: number }, quiet: boolean) => void>(() => {});
  latest.current = (p, quiet) => { if (!quiet || (!current && inCity(p))) nearestTo(p); };
  useEffect(() => {
    if (current || !navigator.permissions?.query) return;
    let gone = false;
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then((s) => { if (!gone && s.state === "granted") locate(true); }).catch(() => { /* older browser */ });
    return () => { gone = true; latest.current = () => {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on opening the page

  const counts = useMemo(() => {
    const n = KINDS.map(() => 0);
    if (!city || !current) return n;
    const [x, y] = at(current.lat, current.lon);
    for (let i = 0; i < city.of.length; i++) if (Math.hypot(city.xy[2 * i] - x, city.xy[2 * i + 1] - y) <= ring) n[city.of[i]]++;
    return n;
  }, [city, current, ring, at]);
  const wanted = kind < 0 ? NAMED : KINDS[kind][2];
  const near = useQuery({
    queryKey: ["nearby-six", current?.lat, current?.lon, ring, wanted], enabled: !!current && !!wanted, staleTime: 10 * 60_000,
    queryFn: () => request<{ places: CityRow[] }>("/nearby", { params: { lat: current!.lat, lon: current!.lon, radius: ring, category: wanted, limit: 6 } }).then((r) => r.places.filter((p) => p.dist <= ring)), // the server widens a small radius
  });

  const line = lines.find((l) => l.key === lineKey)!;
  const strip = useRef<HTMLDivElement>(null);
  const calm = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    const row = strip.current, on = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && on) row.scrollTo({ left: on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2, behavior: calm ? "auto" : "smooth" });
  }, [current?.id, lineKey, calm]);

  const total = counts.reduce((a, b) => a + b, 0), top = Math.max(1, ...counts);
  const others = current ? linesOf(current) : [];
  return <div className="lights metro" data-testid="metro-map">
    <div className="wrap metro-head">
      <h1>{title}</h1>
      <p>{stations.length} stations in {town.name_en}. Tap one to see what is within walking distance.</p>
      <button type="button" className="metro-find" onClick={() => locate()} disabled={busy}><span aria-hidden="true">📍</span> {busy ? "Finding your location…" : "Find my nearest station"}</button>
      <p className="metro-said" role="status">{said}</p>
    </div>
    {mapOpen ? <Picture data={data} city={city} at={at} current={current} ring={ring} kind={kind} calm={calm} onChoose={choose} />
      : <div className="wrap"><button type="button" className="lights-open" onClick={() => setMapOpen(true)}>Show the map</button></div>}
    <div className="metro-strip"><div className="wrap">
      <div className="lights-row" role="group" aria-label="Line">{lines.map((l) => <button key={l.key} type="button" aria-pressed={l === line} onClick={() => setLineKey(l.key)}>{l.name}</button>)}</div>
      <div className="metro-stops" role="group" aria-label={`Stations of the ${line.name}`} ref={strip} style={{ ["--line" as string]: line.colour }}>
        {line.stops.map((id) => byId.get(id)!).map((s) => <button key={s.id} type="button" aria-pressed={s === current} onClick={() => choose(s)}>
          <i aria-hidden="true" />{s.name}{linesOf(s).length > 1 && <small>change here</small>}</button>)}
      </div>
      {line.note && <p className="lights-note metro-loop">{line.note}</p>}
    </div></div>
    <div className="wrap lights-panel">
      {!current ? <p className="lights-note">Choose a station on the map or on the line above.</p> : <>
        <div>
          <h2 className="metro-name">{current.name} {current.name_local && <span lang="hi">{current.name_local}</span>}</h2>
          <p className="metro-chips">{others.map((l) => <span key={l.key} style={{ background: l.colour }}>{l.name}</span>)}</p>
          {others.length > 1 && <p>Change here between the {others.map((l) => l.name).join(" and the ")}.</p>}
        </div>
        <div className="lights-two">
          <section aria-labelledby="metro-count">
            <h2 id="metro-count" aria-live="polite">{city ? `${total.toLocaleString("en-IN")} places within ${km(ring)}` : q.isError ? "The counts could not load" : "Counting…"}</h2>
            <div className="lights-row" role="group" aria-label="How far">{RINGS.map((r) => <button key={r} type="button" aria-pressed={r === ring} onClick={() => setRing(r)}>{km(r)}</button>)}</div>
            {q.isError ? <button type="button" className="lights-open" onClick={() => void q.refetch()}>Try again</button>
              : <div className="lights-bars">{KINDS.map(([k, label], i) => <button key={k} type="button" aria-pressed={kind === i} onClick={() => setKind(kind === i ? -1 : i)}>
                <span>{label}</span><i style={{ width: counts[i] ? `max(4px, ${(counts[i] / top) * 100}%)` : 0 }} /><b>{city ? counts[i].toLocaleString("en-IN") : ""}</b></button>)}</div>}
            {city && counts.includes(0) && <p className="lights-credit">0 means that the open map shows none there, not that there are none.</p>}
          </section>
          <section aria-labelledby="metro-near">
            <h2 id="metro-near">{kind < 0 ? "Nearest to the station" : `Nearest: ${KINDS[kind][1].toLowerCase()}`}</h2>
            {!wanted ? <p className="lights-note">Shops and places of every other kind. Search for one by name at the top of the page.</p>
              : near.data?.length ? <ol>{near.data.map((p) => <li key={p.id}><a href={localMapUrl({ ...p, area: p.area ?? "" })} target="_blank" rel="noreferrer">{p.name}</a><span>{about(p.dist)}</span></li>)}</ol>
              : near.isError ? <p className="lights-note">The list could not load. <button type="button" className="lights-open" onClick={() => void near.refetch()}>Try again</button></p>
              : near.isFetching ? <p className="lights-note">Looking…</p> : <p className="lights-note">Nothing listed here within {km(ring)}. Try a wider distance.</p>}
          </section>
        </div></>}
      <p>For fares, first and last trains and service changes, see <a href={data.official} target="_blank" rel="noreferrer">{data.official_name}'s own site</a>.</p>
      <p className="lights-credit">Distances are in a straight line, so the walk is longer. The lines are drawn from station to station. Stations and places are from open map data: © OpenStreetMap contributors and Overture Maps. The places are not yet visited by Mana Ooru, so check before you go.</p>
    </div>
  </div>;
}

type At = (lat: number, lon: number) => readonly [number, number];

/** The drawing: tap a station to choose it. The same choice is on the buttons below, so it is only a picture for screen readers. */
function Picture({ data, city, at, current, ring, kind, calm, onChoose }: {
  data: MetroData; city: ReturnType<typeof spots> | null; at: At; current: Station | null; ring: number; kind: number; calm: boolean; onChoose: (s: Station | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 0, y: 0, s: 0, w: 0, h: 0, fly: 0 });
  const lamps = useRef<{ gold: HTMLCanvasElement; mint: HTMLCanvasElement } | null>(null);
  const dots = useMemo(() => new Map(data.stations.map((s) => { const [x, y] = at(s.lat, s.lon); return [s.id, { s, x, y }]; })), [data, at]);
  const goal = () => {
    const v = view.current, on = current && dots.get(current.id)!;
    if (on) return { x: on.x, y: on.y, s: Math.min(v.w, v.h) / Math.max(2600, ring * 3) };
    const all = [...dots.values()], wide = Math.max(...all.map((d) => Math.abs(d.x))) * 2, tall = Math.max(...all.map((d) => Math.abs(d.y))) * 2;
    return { x: 0, y: 0, s: Math.min((v.h - 70) / tall, (v.w - 270) / wide) };
  };

  const draw = () => {
    const v = view.current, g = canvas.current?.getContext("2d");
    if (!g || !v.w || !v.s) return;
    const lit = (lamps.current ??= { gold: lamp("255,217,119"), mint: lamp("80,170,135") });
    const X = (x: number) => (x - v.x) * v.s + v.w / 2, Y = (y: number) => (y - v.y) * v.s + v.h / 2, on = current && dots.get(current.id)!;
    g.globalCompositeOperation = "source-over"; g.fillStyle = "#04201a"; g.fillRect(0, 0, v.w, v.h);
    if (city) {
      g.globalCompositeOperation = "lighter";
      const size = Math.max(1.2, Math.min(4, v.s * 30));
      for (let i = 0; i < city.of.length; i++) {
        const x = city.xy[2 * i], y = city.xy[2 * i + 1], px = X(x), py = Y(y);
        if (px < -9 || py < -9 || px > v.w + 9 || py > v.h + 9) continue;
        const gold = on && (kind < 0 || city.of[i] === kind) && Math.hypot(x - on.x, y - on.y) <= ring, z = size * (gold ? 3 : 1.9);
        g.drawImage(gold ? lit.gold : lit.mint, px - z, py - z, z * 2, z * 2);
      }
      g.globalCompositeOperation = "source-over";
    }
    g.lineJoin = "round"; g.lineCap = "round";
    for (const l of [...data.lines].reverse()) {
      g.strokeStyle = l.colour;
      for (const [wide, clear] of [[16, 0.16], [9, 0.3], [4.5, 1]]) {
        g.globalAlpha = clear; g.lineWidth = wide; g.beginPath();
        l.stops.forEach((id, i) => { const d = dots.get(id)!; if (i) g.lineTo(X(d.x), Y(d.y)); else g.moveTo(X(d.x), Y(d.y)); });
        if (l.joins) { const [a, b] = l.joins.map((id) => dots.get(id)!); g.moveTo(X(a.x), Y(a.y)); g.lineTo(X(b.x), Y(b.y)); }
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    if (on) { g.beginPath(); g.arc(X(on.x), Y(on.y), ring * v.s, 0, 7); g.strokeStyle = "#ffd977"; g.lineWidth = 2.5; g.stroke(); }
    const all = [...dots.values()].sort((a, b) => Number(b === on) - Number(a === on));
    for (const d of all) {
      g.beginPath(); g.arc(X(d.x), Y(d.y), d === on ? 9 : 6.5, 0, 7);
      g.fillStyle = d === on ? "#fff" : "#04201a"; g.fill(); g.strokeStyle = d === on ? "#ffd977" : "#fff"; g.lineWidth = d === on ? 4 : 2.5; g.stroke();
    }
    // Names: beside, above or below the dot, wherever they cover no other dot or name.
    g.font = '700 13px "DM Sans", system-ui, sans-serif'; g.textAlign = "left";
    const used: [number, number, number][] = [];
    for (const d of all) {
      const px = X(d.x), py = Y(d.y), w = g.measureText(d.s.name).width;
      if (px < 0 || px > v.w || py < 0 || py > v.h) continue;
      const spot = ([[px + 15, py + 4], [px - 15 - w, py + 4], [px - w / 2, py + 28], [px - w / 2, py - 16]] as const).find(([x, y]) =>
        x > 4 && x + w < v.w - 4 && y > 14 && y < v.h - 6 && !(x < 150 && y > v.h - 72)
        && !all.some((o) => o !== d && Math.abs(Y(o.y) - y + 4) < 15 && X(o.x) > x - 10 && X(o.x) < x + w + 10)
        && !used.some((u) => x < u[1] + 5 && x + w > u[0] - 5 && Math.abs(u[2] - y) < 16));
      if (!spot) continue;
      used.push([spot[0], spot[0] + w, spot[1]]);
      g.strokeStyle = "#04201a"; g.lineWidth = 4; g.strokeText(d.s.name, ...spot); g.fillStyle = d === on ? "#ffd977" : "#f2fbf6"; g.fillText(d.s.name, ...spot);
    }
  };
  const paint = useRef(draw);
  paint.current = draw;
  const aim = useRef(goal);
  aim.current = goal;

  useEffect(() => {
    const el = canvas.current!, v = view.current;
    const fit = () => {
      const b = el.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      if (!b.width) return;
      v.w = b.width; v.h = b.height; el.width = v.w * dpr; el.height = v.h * dpr;
      el.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
      v.fly++; Object.assign(v, aim.current()); paint.current();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    void document.fonts?.ready.then(() => paint.current());
    return () => { ro.disconnect(); v.fly++; };
  }, []);
  useEffect(() => {
    const v = view.current, id = ++v.fly, from = { x: v.x, y: v.y, s: v.s }, to = aim.current(), began = performance.now(), long = calm ? 1 : 700;
    if (!v.s) return;
    const step = (t: number) => {
      if (id !== v.fly) return;
      const part = Math.min(1, Math.max(0, (t - began) / long)), e = 1 - (1 - part) ** 3;
      v.x = from.x + (to.x - from.x) * e; v.y = from.y + (to.y - from.y) * e; v.s = from.s * (to.s / from.s) ** e;
      paint.current();
      if (part < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [current?.id, ring, calm]);
  useEffect(() => { paint.current(); }, [city, kind]);

  const tap = (e: MouseEvent) => {
    const v = view.current, b = canvas.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: Station | null = null, d = 36;
    for (const o of dots.values()) { const m = Math.hypot((o.x - v.x) * v.s + v.w / 2 - x, (o.y - v.y) * v.s + v.h / 2 - y); if (m < d) { d = m; best = o.s; } }
    if (best) onChoose(best);
  };
  return <div className="metro-stage">
    <canvas ref={canvas} role="img" aria-label="Map of the metro lines. Every station is also a button below." onClick={tap} data-testid="metro-canvas" />
    <p className="metro-key" aria-hidden="true">{data.lines.map((l) => <span key={l.key}><i style={{ background: l.colour }} />{l.name}</span>)}</p>
    {current && <button type="button" className="metro-whole" onClick={() => onChoose(null)}>All stations</button>}
  </div>;
}
