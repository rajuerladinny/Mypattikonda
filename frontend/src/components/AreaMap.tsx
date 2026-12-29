import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import type { Answer } from "./AreaAnswers";
import { makeTr } from "./cityText";
import { about } from "./distText";
import "./area-map.css";

export type Neighbour = { slug: string; name: string; name_local: string | null; dist?: number; lat?: number; lon?: number; kinds?: string[] };
type Spot = { x: number; y: number; w: number };
type Pin = Spot & { area: Neighbour; dotX: number; dotY: number };

const HIGH = 340, PIN = 36, ICON: Record<string, string> = { hospitals: "🏥", pharmacies: "💊", schools: "🏫", "banks-atms": "🏧", kirana: "🛒" };

const covers = (a: Spot, b: Spot) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 3 && Math.abs(a.y - b.y) < PIN + 3;
const inside = (width: number, p: Spot): Spot => ({ w: p.w, x: Math.min(width - p.w / 2 - 4, Math.max(p.w / 2 + 4, p.x)), y: Math.min(HIGH - PIN / 2 - 4, Math.max(PIN / 2 + 4, p.y)) });

/** Each name at the free spot closest to its area, round and round: never one on another. Null for a name without room. */
function seated(width: number, here: Spot, wanted: Spot[], order: number[]): (Spot | null)[] {
  const taken = [here], spots: (Spot | null)[] = wanted.map(() => null);
  for (const i of order) spots[i] = seat(wanted[i]);
  return spots;

  function seat(p: Spot): Spot | null {
    for (let away = 0; away <= width; away += 6) {
      for (let turn = 0; turn < 16; turn++) {
        const spot = inside(width, { w: p.w, x: p.x + away * Math.cos(turn * Math.PI / 8), y: p.y + away * Math.sin(turn * Math.PI / 8) });
        if (!taken.some((o) => covers(spot, o))) { taken.push(spot); return spot; }
      }
    }
    return null;
  }
}

/** The order decides who gets the good spots: of many, the one that leaves every name closest to its area. */
function arranged(width: number, here: Spot, wanted: Spot[]): (Spot | null)[] {
  let best: (Spot | null)[] = [], least = Infinity;
  const order = wanted.map((_, i) => i);
  for (let n = 0, seed = 7; n < 60; n++) {
    const spots = seated(width, here, wanted, order);
    const off = spots.reduce((sum, p, i) => sum + (p ? ((p.x - wanted[i].x) ** 2 + (p.y - wanted[i].y) ** 2) ** 1.5 : 1e9), 0);
    if (off < least) [best, least] = [spots, off];
    for (let i = order.length - 1; i > 0; i--) { // another order, the same ones every time
      seed = (seed * 48271) % 2147483647;
      const j = seed % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  return best;
}

/** How wide a name's button is, in the letters the page really uses (Telugu and Kannada letters differ a lot). */
function measurer(box: HTMLElement | null): (text: string) => number {
  const pen = document.createElement("canvas").getContext("2d");
  if (!pen || !box) return (text) => text.length * 8 + 27;
  pen.font = `700 13px ${getComputedStyle(box).fontFamily}`;
  return (text) => pen.measureText(text).width + 29;
}

/** Where the names go. The dots stay at the true place. */
function layout(width: number, lat: number, lon: number, areas: Neighbour[], label: (a: Neighbour) => string, name: string, wide: (text: string) => number): { pins: Pin[]; scale: number } {
  const found = areas.filter((a) => a.lat !== undefined && a.lon !== undefined)
    .map((a) => ({ area: a, east: (a.lon! - lon) * 111320 * Math.cos(lat * Math.PI / 180), north: (a.lat! - lat) * 110574 }));
  const fit = (size: number, by: (f: (typeof found)[number]) => number) => (size / 2 - 26) / Math.max(1, ...found.map((f) => Math.abs(by(f))));
  const scale = Math.min(fit(width, (f) => f.east), fit(HIGH, (f) => f.north));
  const here = { x: width / 2, y: HIGH / 2, w: wide(name) };
  const dots = found.map((f) => ({ x: width / 2 + f.east * scale, y: HIGH / 2 - f.north * scale, w: wide(label(f.area)) }));
  const spots = arranged(width, here, dots);
  return { scale, pins: found.flatMap(({ area }, i) => spots[i] ? [{ area, ...spots[i], dotX: dots[i].x, dotY: dots[i].y }] : []) };
}

/** The areas around this one, where they are. A tap shows what is close there; the plain links stay below the map. */
export function AreaMap({ lat, lon, name, areas, lang }: { lat: number; lon: number; name: string; areas: Neighbour[]; lang: string }) {
  const t = makeTr(lang);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [letters, setLetters] = useState(0);
  const [slug, setSlug] = useState<string | null>(null);
  useLayoutEffect(() => {
    const measure = () => setWidth(box.current?.clientWidth ?? 0);
    measure();
    void document.fonts?.ready.then(() => setLetters((n) => n + 1)); // the names are measured again in the final letters
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const label = (a: Neighbour) => (lang !== "en" && a.name_local ? a.name_local : a.name);
  const { pins, scale } = useMemo(() => layout(width || 340, lat, lon, areas, label, name, measurer(box.current)), [letters, width, lat, lon, areas, lang, name]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = areas.find((a) => a.slug === slug);
  const q = useQuery({ queryKey: ["near", slug], queryFn: () => request<{ answers?: Answer[] }>(`/near/${slug}`), enabled: !!slug, staleTime: 10 * 60_000 });
  if (pins.length < 3) return null; // too few for a map to say more than the links
  const w = width || 340;
  const rings = [500, 1000, 2000, 5000].filter((r) => r * scale > 45 && r * scale < w * .7).slice(0, 2);
  return <div className="area-map" data-testid="area-map">
    <p>{t("Tap an area to see what is close there.", "ಅಲ್ಲಿ ಹತ್ತಿರ ಏನಿದೆ ಎಂದು ನೋಡಲು ಪ್ರದೇಶವನ್ನು ಒತ್ತಿ.", "అక్కడ దగ్గరలో ఏముందో చూడటానికి ప్రాంతాన్ని నొక్కండి.")}</p>
    <div className="area-map-box" ref={box} role="group" aria-label={t(`Areas around ${name}`, `${name} ಸುತ್ತಲಿನ ಪ್ರದೇಶಗಳು`, `${name} చుట్టూ ఉన్న ప్రాంతాలు`)}>
      <svg width={w} height={HIGH} aria-hidden="true">
        {rings.map((r) => <g key={r}><circle cx={w / 2} cy={HIGH / 2} r={r * scale} />
          {!pins.some((p) => covers(p, { x: w / 2, y: HIGH / 2 + r * scale + 9, w: 34 })) && <text x={w / 2} y={HIGH / 2 + r * scale + 13}>{about(r, lang).replace("≈ ", "").replace(".0", "")}</text>}</g>)}
        {pins.map((p) => <g key={p.area.slug}><line x1={p.dotX} y1={p.dotY} x2={p.x} y2={p.y} /><circle className="dot" cx={p.dotX} cy={p.dotY} r="4" /></g>)}
      </svg>
      <span className="area-pin is-here" style={{ left: w / 2, top: HIGH / 2 }}>{name}</span>
      {pins.map((p) => <button key={p.area.slug} type="button" className="area-pin" style={{ left: p.x, top: p.y }} aria-pressed={slug === p.area.slug}
        onClick={() => setSlug(slug === p.area.slug ? null : p.area.slug)}>{label(p.area)}</button>)}
    </div>
    <div aria-live="polite">{chosen && <div className="area-card" data-testid="area-card">
      <h3>{label(chosen)}{chosen.dist !== undefined && <small>{about(chosen.dist, lang)}</small>}</h3>
      {q.isLoading ? <div className="skeleton" style={{ height: 90 }} aria-hidden="true" />
        : <ul>{q.data?.answers?.slice(0, 3).map((a) => <li key={a.category}><span><i aria-hidden="true">{ICON[a.category] ?? "📍"}</i> {a.name}</span><small>{about(a.dist, lang)}</small></li>)}</ul>}
      <Link className="btn" to={`/near/${chosen.slug}`}>{t(`Open ${label(chosen)}`, `${label(chosen)} ತೆರೆಯಿರಿ`, `${label(chosen)} తెరవండి`)} →</Link>
    </div>}</div>
  </div>;
}
