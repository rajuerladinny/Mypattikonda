import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";

/* How complete a Kodigehalli list is, said plainly above it: how many places are listed, how many have a position
   checked to within 50 m, how many wait for neighbours to confirm, and how many residents confirmed this month.
   The bar shows exact / rough / no position. Counts come from /api/area-coverage; offline, nothing is shown. */

type Cat = { exact: number; estimate: number; none: number; listed: number; waiting: number; confirmed_30d: number };
type Coverage = { area: string; categories: Record<string, Cat>; exact_within_m: number };

const SHOP_KINDS = new Set(["kirana", "bakeries", "fruit-veg-flowers", "pharmacies", "restaurants", "cafes-juice", "salons",
  "auto-repair", "stationery-gifts", "gyms-yoga"]);

export const useCoverage = (area = "kodigehalli") =>
  useQuery({ queryKey: ["area-coverage", area], queryFn: () => request<Coverage>("/area-coverage", { params: { area } }),
    staleTime: 10 * 60_000, retry: false });

const helpLink = (category: string) =>
  SHOP_KINDS.has(category) ? `/help-check?category=${encodeURIComponent(category)}#add-shop`
    : category === "apartments" ? "/help-check#add-apartment" : "/help-check";

export function CoverageStrip({ category, kn }: { category: string; kn: boolean }) {
  const q = useCoverage();
  const c = q.data?.categories[category];
  if (!c || !c.listed) return null;
  const t = (en: string, k: string) => (kn ? k : en);
  const pct = (n: number) => `${(100 * n) / c.listed}%`;
  const within = q.data?.exact_within_m ?? 50;
  return <div className="coverage-strip" data-testid="coverage-strip">
    <div className="coverage-bar" role="img" aria-label={t(`${c.exact} of ${c.listed} placed within ${within} m`, `${c.listed}ರಲ್ಲಿ ${c.exact} ${within} ಮೀ.ಒಳಗೆ ಗುರುತಿಸಲಾಗಿದೆ`)}>
      <span className="cov-exact" style={{ width: pct(c.exact) }} />
      <span className="cov-rough" style={{ width: pct(c.estimate) }} />
    </div>
    <p>
      <strong>{t(`${c.listed} listed`, `${c.listed} ಪಟ್ಟಿಯಲ್ಲಿ`)}</strong>
      {" · "}{t(`${c.exact} placed within ${within} m`, `${c.exact} ${within} ಮೀ.ಒಳಗೆ ಗುರುತು`)}
      {c.estimate > 0 && <>{" · "}{t(`${c.estimate} roughly`, `${c.estimate} ಅಂದಾಜು`)}</>}
      {c.none > 0 && <>{" · "}{t(`${c.none} not yet`, `${c.none} ಇನ್ನೂ ಇಲ್ಲ`)}</>}
      {c.waiting > 0 && <>{" · "}{t(`${c.waiting} waiting for neighbours`, `${c.waiting} ನೆರೆಹೊರೆಯವರಿಗಾಗಿ ಕಾಯುತ್ತಿವೆ`)}</>}
      {c.confirmed_30d > 0 && <>{" · "}<span className="cov-new">{t(`+${c.confirmed_30d} confirmed by residents this month`, `ಈ ತಿಂಗಳು ನಿವಾಸಿಗಳು +${c.confirmed_30d} ದೃಢಪಡಿಸಿದ್ದಾರೆ`)}</span></>}
    </p>
    <p className="small">{t("This list isn't complete yet.", "ಈ ಪಟ್ಟಿ ಇನ್ನೂ ಪೂರ್ಣವಾಗಿಲ್ಲ.")}{" "}
      <Link to={helpLink(category)} data-testid="coverage-help">{t("Help complete it →", "ಪೂರ್ಣಗೊಳಿಸಲು ಸಹಾಯ ಮಾಡಿ →")}</Link></p>
  </div>;
}
