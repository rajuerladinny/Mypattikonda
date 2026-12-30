import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type MarketPrice } from "../api";
import { useLang } from "../i18n";
import { inr, shortDate, todayIST } from "../util";

/** Home-page headline: today's modal tomato price with range and change. Not a chart. */
export function PriceCard() {
  const { t } = useLang();
  const q = useQuery({ queryKey: ["market-prices", 7], queryFn: () => api.marketPrices(7) });
  const latest = q.data?.latest;
  if (q.isLoading) return <div className="skeleton" style={{ height: 120 }} aria-hidden="true" />;
  if (!latest) return null;
  return (
    <div className="stat price-card">
      <div>
        <h2 style={{ fontSize: "1.25rem", margin: 0 }}>{t("price.title")}</h2>
        <p className="muted small" style={{ margin: 0 }}>{t("price.market")}</p>
      </div>
      <PriceFigure latest={latest} previous={q.data?.previous ?? null} />
      <Link className="btn btn-secondary" to="/market-prices">{t("price.seeAll")}</Link>
    </div>
  );
}

export function PriceFigure({ latest, previous, big = false, unit = "kg" }: { latest: MarketPrice; previous: MarketPrice | null; big?: boolean; unit?: "kg" | "quintal" }) {
  const { t, locale } = useLang();
  const value = latest.modal_rupees ?? (latest.min_rupees + latest.max_rupees) / 2;
  const prevValue = previous ? previous.modal_rupees ?? (previous.min_rupees + previous.max_rupees) / 2 : null;
  const diff = prevValue === null ? null : Math.round((value - prevValue) * 100) / 100;
  const prevDate = previous ? shortDate(previous.price_date, locale) : "";
  const stale = latest.price_date !== todayIST();
  return (
    <div>
      <p className={big ? "big" : "big"} style={big ? undefined : { margin: "4px 0" }}>
        {inr(value)} <small>{t(unit === "kg" ? "price.perKg" : "price.perQuintal")}</small>
      </p>
      <p style={{ margin: 0 }}>{t("price.range", { min: inr(latest.min_rupees), max: inr(latest.max_rupees) })}</p>
      {diff !== null && (
        <p className="delta small" style={{ margin: "4px 0 0" }}>
          <span aria-hidden="true">{diff > 0 ? "▲" : diff < 0 ? "▼" : "■"}</span>
          {diff > 0 ? t("price.up", { d: inr(diff), date: prevDate }) : diff < 0 ? t("price.down", { d: inr(-diff), date: prevDate }) : t("price.same", { date: prevDate })}
        </p>
      )}
      <p className="small muted" style={{ margin: "4px 0 0" }}>
        {stale && <>{t("price.stale")} </>}
        {t("price.updated", { date: shortDate(latest.price_date, locale) })}
        {latest.source && <> · {t("price.source")} {latest.source}</>}
      </p>
    </div>
  );
}
