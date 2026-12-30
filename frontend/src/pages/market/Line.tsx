import { useState, type PointerEvent } from "react";
import { inr, shortDate } from "../../util";
import type { Day } from "./data";

const W = 600, H = 130, X = 8, TOP = 12, LOW = 14;

/** One crop's price on each market day, spaced by date. Touch or hover for a day's price; the table below has them all. */
export function Line({ days, label, locale }: { days: Day[]; label: string; locale: string }) {
  const [at, setAt] = useState<number | null>(null);
  const t = days.map((d) => Date.parse(d.date)), prices = days.map((d) => d.price);
  const min = Math.min(...prices), span = Math.max(...prices) - min;
  const x = (i: number) => X + ((t[i] - t[0]) / (t[t.length - 1] - t[0])) * (W - 2 * X);
  const y = (i: number) => span ? TOP + (1 - (prices[i] - min) / span) * (H - TOP - LOW) : H / 2;
  const find = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - box.left) / box.width) * W;
    setAt(days.reduce((best, _, i) => Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best, 0));
  };
  const end = days.length - 1, dot = at ?? end;
  return <div className="price-line">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)}>
      {at !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={H} />}
      <polyline points={days.map((_, i) => `${x(i).toFixed(1)},${y(i).toFixed(1)}`).join(" ")} />
      <circle cx={x(dot)} cy={y(dot)} r={8} />
    </svg>
    {at !== null && <span className="price-tip" style={{ left: `${Math.min(84, Math.max(16, (x(at) / W) * 100))}%` }}><b>{inr(days[at].price)}</b> {shortDate(days[at].date, locale)}</span>}
    <p aria-hidden="true"><span>{shortDate(days[0].date, locale)}</span><span>{shortDate(days[end].date, locale)}</span></p>
  </div>;
}
