import { useQuery } from "@tanstack/react-query";
import { PriceCardButton } from "../components/PriceCardImage";
import { ShareButton } from "../components/Share";
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type MarketPrice } from "../api";
import { PriceFigure } from "../components/PriceCard";
import { useLang } from "../i18n";
import { inr, shortDate, useTitle } from "../util";
import { townPath, useOoru } from "../ooru";

/** Prices arrive per kg; field crops are shown per quintal, as farmers quote them. */
function inUnit(r: MarketPrice, unit: "kg" | "quintal"): MarketPrice {
  const k = unit === "quintal" ? 100 : 1;
  return { ...r, min_rupees: r.min_rupees * k, max_rupees: r.max_rupees * k, modal_rupees: r.modal_rupees != null ? r.modal_rupees * k : null };
}

export function MarketPrices() {
  const { t, locale, pick } = useLang();
  const [params, setParams] = useSearchParams();
  const crop = params.get("crop") ?? "tomato";
  const { town } = useOoru();
  const home = town.mandi_market ?? town.name_en;
  const market = params.get("market") ?? home;
  const markets = useQuery({ queryKey: ["markets"], queryFn: api.markets });
  const crops = useQuery({ queryKey: ["commodities", market], queryFn: () => api.commodities(market) });
  const marketInfo = markets.data?.find((m) => m.name === market);
  const marketName = marketInfo ? pick(marketInfo.name_en, marketInfo.name_te) : market;
  const go = (next: { crop?: string; market?: string }) => {
    const c = next.crop ?? crop, m = next.market ?? market;
    const p: Record<string, string> = {};
    if (c !== "tomato") p.crop = c;
    if (m !== home) p.market = m;
    if (params.get("lang")) p.lang = params.get("lang")!;
    setParams(p, { replace: true });
  };
  const current = crops.data?.find((c) => c.slug === crop);
  const cropName = current ? pick(current.name_en, current.name_te) : t("price.title");
  useTitle(current ? t("price.cropTitle", { c: cropName }) : t("price.pageTitle"));
  const q = useQuery({ queryKey: ["market-prices", 30, crop, market], queryFn: () => api.marketPrices(30, crop, market) });
  const raw = q.data;
  const d = raw && {
    ...raw,
    latest: raw.latest && inUnit(raw.latest, raw.unit),
    previous: raw.previous && inUnit(raw.previous, raw.unit),
    history: raw.history.map((r) => inUnit(r, raw.unit)),
  };
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.prices")}</nav>
      <h1>{current ? t("price.cropTitle", { c: cropName }) : t("price.pageTitle")}</h1>
      <p className="muted">{t("price.marketOf", { m: marketName })}</p>
      {markets.data && markets.data.length > 1 && (
        <div className="seg" role="group" aria-label={t("price.markets")} style={{ marginBottom: 12 }}>
          {markets.data.map((m) => (
            <button key={m.name} type="button" className={`seg-btn${m.name === market ? " on" : ""}`} aria-pressed={m.name === market}
              onClick={() => go({ market: m.name, crop: "tomato" })}>{pick(m.name_en, m.name_te)}</button>
          ))}
        </div>
      )}
      {crops.data && crops.data.length > 1 && (
        <nav className="tabs" aria-label={t("price.crops")}>
          {crops.data.map((c) => (
            <a key={c.slug} href={`${townPath("/market-prices")}?crop=${c.slug}${market !== home ? `&market=${market}` : ""}`} aria-current={c.slug === crop ? "page" : undefined}
              onClick={(e) => { e.preventDefault(); go({ crop: c.slug }); }}>
              {pick(c.name_en, c.name_te)}
            </a>
          ))}
        </nav>
      )}
      {q.isLoading && <div className="skeleton" style={{ height: 280 }} aria-hidden="true" />}
      {d && !d.latest && <p className="panel panel-mist">{t("price.none")}</p>}
      {d?.latest && (
        <div className="price-hero">
          <div className="stat"><p className="muted small" style={{ margin: 0 }}>{t("price.mostCommon")}</p><PriceFigure latest={d.latest} previous={d.previous} big unit={d.unit} />
            <div className="btn-row" style={{ marginTop: 16 }}>
              <ShareButton small={false} text={shareText(t, cropName, marketName, d.latest, d.unit, locale).split("\n")[0]} path={`/market-prices${location.search}`} />
              <PriceCardButton market={market} />
              <Link className="btn btn-quiet" to="/alerts#price-alerts">🔔 {t("price.alertMe")}</Link>
            </div>
          </div>
          {d.history.length > 1 && (
            <div>
              <h2 style={{ fontSize: "1.125rem" }}>{t("price.trend")}</h2>
              <PriceChart rows={d.history} />
            </div>
          )}
        </div>
      )}
      {d && d.history.length > 0 && (
        <details style={{ marginTop: 24 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 44, display: "flex", alignItems: "center" }}>{t("price.table")}</summary>
          <div className="table-scroll">
            <table className="admin-table">
              <thead><tr><th>{t("price.date")}</th><th>{t("price.min")}</th><th>{t("price.modal")}</th><th>{t("price.max")}</th><th>{t("price.source")}</th></tr></thead>
              <tbody>
                {[...d.history].reverse().map((r) => (
                  <tr key={r.price_date}><td>{shortDate(r.price_date, locale)}</td><td>{inr(r.min_rupees)}</td><td>{r.modal_rupees !== null ? inr(r.modal_rupees) : "—"}</td><td>{inr(r.max_rupees)}</td><td className="small">{r.source ?? "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{crops.data && crops.data.length > 1 || market !== home ? t("price.disclaimerAll", { m: marketName }) : t("price.disclaimer")}</p>
    </div>
  );
}

/** "Tomato price at Pattikonda market, 25 Nov: ₹16/kg (₹12–₹20). https://…" */
function shareText(t: ReturnType<typeof useLang>["t"], crop: string, market: string, r: MarketPrice, unit: "kg" | "quintal", locale: string): string {
  const main = inr(r.modal_rupees ?? r.min_rupees);
  const per = unit === "kg" ? t("price.perKgShort") : t("price.perQuintalShort");
  const url = typeof window !== "undefined" ? window.location.href : "";
  return t("price.shareText", { c: crop, m: market, d: shortDate(r.price_date, locale), p: `${main}${per}`, r: `${inr(r.min_rupees)}–${inr(r.max_rupees)}` }) + "\n" + url;
}

const W = 640, H = 240, PAD = { l: 44, r: 12, t: 12, b: 28 };

/** One series (most common price) as a 2px line over a light min–max band; crosshair tooltip on hover/touch. */
function PriceChart({ rows }: { rows: MarketPrice[] }) {
  const { t, locale } = useLang();
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const geo = useMemo(() => {
    const max = Math.max(...rows.map((r) => r.max_rupees));
    const top = Math.max(5, Math.ceil(max / 5) * 5);
    const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / Math.max(1, rows.length - 1);
    const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
    const mid = (r: MarketPrice) => r.modal_rupees ?? (r.min_rupees + r.max_rupees) / 2;
    const line = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(mid(r)).toFixed(1)}`).join("");
    const band = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.max_rupees).toFixed(1)}`).join("")
      + [...rows].reverse().map((r, j) => `L${x(rows.length - 1 - j).toFixed(1)},${y(r.min_rupees).toFixed(1)}`).join("") + "Z";
    const ticks = [0, top / 2, top];
    return { x, y, line, band, ticks, mid };
  }, [rows]);

  const onMove = (e: PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (rows.length - 1));
    setHover(Math.max(0, Math.min(rows.length - 1, i)));
  };
  const h = hover !== null ? rows[hover] : null;
  const last = rows.length - 1;

  return (
    <div className="chart-wrap">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("price.chartLabel")}
        onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} style={{ touchAction: "pan-y" }}>
        {geo.ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={geo.y(v)} y2={geo.y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.l - 8} y={geo.y(v) + 4} textAnchor="end" fontSize="12" fill="var(--ink-2)">₹{v}</text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} fontSize="12" fill="var(--ink-2)">{shortDate(rows[0].price_date, locale)}</text>
        <text x={W - PAD.r} y={H - 6} fontSize="12" fill="var(--ink-2)" textAnchor="end">{shortDate(rows[last].price_date, locale)}</text>
        <path d={geo.band} fill="#C23B22" opacity={0.12} />
        <path d={geo.line} fill="none" stroke="#C23B22" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={geo.x(last)} cy={geo.y(geo.mid(rows[last]))} r={4.5} fill="#C23B22" stroke="var(--paper)" strokeWidth={2} />
        {h && hover !== null && (
          <g>
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={geo.x(hover)} cy={geo.y(geo.mid(h))} r={5} fill="#C23B22" stroke="var(--paper)" strokeWidth={2} />
          </g>
        )}
        <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="transparent" />
      </svg>
      {h && hover !== null && (
        <div className="chart-tip" style={{ left: `${(geo.x(hover) / W) * 100}%`, top: `${(geo.y(geo.mid(h)) / H) * 100}%` }}>
          <strong>{shortDate(h.price_date, locale)}</strong><br />
          {t("price.modal")}: {inr(geo.mid(h))}<br />
          {inr(h.min_rupees)} – {inr(h.max_rupees)}
        </div>
      )}
    </div>
  );
}
