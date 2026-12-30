import { useQuery } from "@tanstack/react-query";
import { LoadFailed } from "../components/LoadFailed";
import { PriceCardButton } from "../components/PriceCardImage";
import { ShareButton } from "../components/Share";
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, request, type MarketPrice } from "../api";
import { PriceFigure } from "../components/PriceCard";
import { useLang } from "../i18n";
import { inr, shortDate, useTitle } from "../util";
import { townPath, useOoru } from "../ooru";

import { inUnit } from "../marketUnit";

export function MarketPrices() {
  const { t, locale, pick } = useLang();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { crop: pathCrop } = useParams();
  const { town } = useOoru();
  const home = town.mandi_market ?? town.name_en;
  const market = params.get("market") ?? home;
  const markets = useQuery({ queryKey: ["markets"], queryFn: api.markets });
  const crops = useQuery({ queryKey: ["commodities", market], queryFn: () => api.commodities(market) });
  // Without a crop in the address the server says which one to open on: tomato, or another in a market without it.
  const opening = crops.data?.find((c) => c.opens)?.slug ?? "tomato";
  const crop = pathCrop ?? params.get("crop") ?? opening;
  const marketInfo = markets.data?.find((m) => m.name === market);
  const marketName = marketInfo ? pick(marketInfo.name_en, marketInfo.name_te) : market;
  const go = (next: { crop?: string; market?: string }) => {
    const m = next.market ?? market;
    const p = new URLSearchParams();
    if (m !== home) p.set("market", m);
    if (params.get("lang")) p.set("lang", params.get("lang")!);
    const qs = p.toString();
    // each crop has its own address (/market-prices/groundnut), which search engines can list
    navigate(`${next.crop ? cropPath(next.crop) : "/market-prices"}${qs ? `?${qs}` : ""}`, { replace: true });
  };
  // tomato is the main page, unless this market opens on another crop
  const cropPath = (c: string) => (c === "tomato" && opening === "tomato" ? "/market-prices" : `/market-prices/${c}`);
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
  // Everything below the title waits for all three lists, so nothing is pushed down as each arrives.
  const ready = !q.isLoading && !markets.isLoading && !crops.isLoading;
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.prices")}</nav>
      <h1>{current ? t("price.cropTitle", { c: cropName }) : t("price.pageTitle")}</h1>
      <p className="muted">{t("price.marketOf", { m: marketName })}</p>
      {ready && markets.data && markets.data.length > 1 && (
        <div className="seg" role="group" aria-label={t("price.markets")} style={{ marginBottom: 12 }}>
          {markets.data.map((m) => (
            <button key={m.name} type="button" className={`seg-btn${m.name === market ? " on" : ""}`} aria-pressed={m.name === market}
              onClick={() => go({ market: m.name })}>{pick(m.name_en, m.name_te)}</button>
          ))}
        </div>
      )}
      {ready && crops.data && crops.data.length > 1 && (
        <nav className="tabs" aria-label={t("price.crops")}>
          {crops.data.map((c) => (
            <a key={c.slug} href={`${townPath(cropPath(c.slug))}${market !== home ? `?market=${market}` : ""}`} aria-current={c.slug === crop ? "page" : undefined}
              onClick={(e) => { e.preventDefault(); go({ crop: c.slug }); }}>
              {pick(c.name_en, c.name_te)}
            </a>
          ))}
        </nav>
      )}
      {!ready && <div className="skeleton" style={{ height: 280 }} aria-hidden="true" />}
      {q.isError && !d && <LoadFailed again={() => void q.refetch()} />}
      {ready && d && !d.latest && <div className="panel panel-mist">
        <p>{t("price.none")}</p>
        <Link className="btn btn-quiet" to="/alerts#price-alerts">{t("price.alertMe")}</Link>
      </div>}
      {d?.latest && (
        <div className="price-hero">
          <div className="stat"><p className="muted small" style={{ margin: 0 }}>{t("price.mostCommon")}</p><PriceFigure latest={d.latest} previous={d.previous} big unit={d.unit} />
            <div className="btn-row" style={{ marginTop: 16 }}>
              <ShareButton small={false} text={shareText(t, cropName, marketName, d.latest, d.unit, locale).split("\n")[0]} path={`${cropPath(crop)}${location.search}`} />
              <PriceCardButton market={market === home ? undefined : market} />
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
      {ready && <WeekTable market={market} crop={crop} onPick={(c) => { go({ crop: c }); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {ready && d?.latest && <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{d.latest.source?.startsWith("Agmarknet") ? t("price.disclaimerGov", { m: marketName }) : crops.data && crops.data.length > 1 || market !== home ? t("price.disclaimerAll", { m: marketName }) : t("price.disclaimer")}</p>}
    </div>
  );
}

interface WeekItem {
  slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; average: number; last_average: number | null; change_pct: number | null;
  days: number; last_days: number; high: { price: number; date: string }; low: { price: number; date: string };
}

/** Every crop: this week's average against last week's, with the week's high and low. Only real market days. */
function WeekTable({ market, crop, onPick }: { market: string; crop: string; onPick: (c: string) => void }) {
  const { lang, pick } = useLang();
  const q = useQuery({ queryKey: ["market-prices", "week", market], queryFn: () => request<{ items: WeekItem[] }>("/market-prices/week", { params: { market } }), staleTime: 30 * 60_000 });
  const items = q.data?.items ?? [];
  if (!items.length) return null;
  const T = (en: string, te: string, kn: string) => (lang === "en" ? en : lang === "te" ? te : kn);
  const per = (u: string) => (u === "kg" ? T("/kg", "/కిలో", "/ಕೆಜಿ") : T("/qtl", "/క్వి", "/ಕ್ವಿಂ"));
  return (
    <section id="week" aria-labelledby="week-h" style={{ marginTop: 32 }}>
      <h2 id="week-h" style={{ fontSize: "1.25rem" }}>📊 {T("This week vs last week", "ఈ వారం vs గత వారం", "ಈ ವಾರ vs ಕಳೆದ ವಾರ")}</h2>
      <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
        {items.map((x) => {
          const c = x.change_pct;
          return (
            <li key={x.slug}>
              <a href={townPath(`/market-prices/${x.slug}`)} onClick={(e) => { e.preventDefault(); onPick(x.slug); }}
                aria-current={x.slug === crop ? "true" : undefined}
                className={`flex items-center gap-3 rounded-2xl border p-3 text-ink no-underline shadow-sm ${x.slug === crop ? "border-turmeric-400 bg-turmeric-50" : "border-clay bg-white"}`}>
                <span className="min-w-0 flex-1">
                  <strong className="block text-leaf-700 underline">{pick(x.name_en, x.name_te)}</strong>
                  <span className="small muted block">{inr(x.low.price)} – {inr(x.high.price)} · {x.days} {x.days === 1 ? T("market day", "మార్కెట్ రోజు", "ಮಾರುಕಟ್ಟೆ ದಿನ") : T("market days", "మార్కెట్ రోజులు", "ಮಾರುಕಟ್ಟೆ ದಿನಗಳು")}</span>
                </span>
                <span className="text-right">
                  <strong className="block whitespace-nowrap">{inr(x.average)}<span className="small font-normal">{per(x.unit)}</span></strong>
                  {c === null ? <span className="small muted">{T("not enough days", "తగినన్ని రోజులు లేవు", "ಸಾಕಷ್ಟು ದಿನಗಳಿಲ್ಲ")}</span>
                    : <span className={`whitespace-nowrap rounded-full px-2 text-sm font-bold ${c > 0 ? "bg-leaf-50 text-leaf-700" : c < 0 ? "bg-tomato-50 text-tomato-700" : "bg-sand text-ink-2"}`}>
                      {c > 0 ? "▲" : c < 0 ? "▼" : "="} {Math.abs(c)}%</span>}
                </span>
              </a>
            </li>);
        })}
      </ul>
      <p className="small muted">{T("Last 7 days against the 7 days before, from the market's own daily prices. A change is shown only when both weeks have at least two market days.",
        "గత 7 రోజులు, అంతకు ముందు 7 రోజులతో పోలిక, మార్కెట్ రోజువారీ ధరల నుండి. రెండు వారాల్లోనూ కనీసం రెండు మార్కెట్ రోజులు ఉంటేనే మార్పు చూపిస్తాం.",
        "ಕಳೆದ 7 ದಿನಗಳನ್ನು ಅದಕ್ಕೂ ಹಿಂದಿನ 7 ದಿನಗಳೊಂದಿಗೆ, ಮಾರುಕಟ್ಟೆಯ ದೈನಂದಿನ ಬೆಲೆಗಳಿಂದ. ಎರಡೂ ವಾರಗಳಲ್ಲಿ ಕನಿಷ್ಠ ಎರಡು ಮಾರುಕಟ್ಟೆ ದಿನಗಳಿದ್ದರೆ ಮಾತ್ರ ಬದಲಾವಣೆ ತೋರಿಸುತ್ತೇವೆ.")}{" "}
        <Link to="/alerts?topic=prices">{T("Get it every Sunday evening", "ప్రతి ఆదివారం సాయంత్రం పొందండి", "ಪ್ರತಿ ಭಾನುವಾರ ಸಂಜೆ ಪಡೆಯಿರಿ")}</Link></p>
    </section>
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
