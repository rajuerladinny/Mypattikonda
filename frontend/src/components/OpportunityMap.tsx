import { appWords } from "../inApp";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { LocalRow } from "./areaData";
import { categories, useDemand } from "./DemandRadar";
import { exactSpot, localMapUrl, shopKey } from "./localRetail";
import { ANCHOR, metresBetween } from "./myApartment";
import { categoryLabel } from "./PilotStart";

type Pin = { row: LocalRow; lat: number; lon: number; distance: number };
function coverage(rows: LocalRow[], category: string, limit: number) {
  const mapped: Pin[] = [],
    pending: LocalRow[] = [];
  const ids = new Set<string>(),
    sites = new Map<string, Pin[]>();
  // Prefer verified positions over estimated copies of the same record.
  const candidates = rows.filter((r) => r.category === category);
  for (const row of candidates) {
    const spot = exactSpot(row);
    if (!spot || ids.has(row.id)) continue;
    ids.add(row.id);
    const [lat, lon] = spot;
    const distance = metresBetween(ANCHOR, { lat, lon });
    if (!Number.isFinite(distance) || distance > limit) continue;
    const name = shopKey(row.name) || row.id;
    const branches = sites.get(name) ?? [];
    const pin = { row, lat, lon, distance };
    if (branches.some((other) => metresBetween(other, pin) <= 20)) continue;
    branches.push(pin);
    sites.set(name, branches);
    mapped.push(pin);
  }
  for (const row of candidates) {
    if (ids.has(row.id) || row.band > limit) continue;
    ids.add(row.id);
    pending.push(row);
  }
  return { mapped: mapped.sort((a, b) => a.distance - b.distance), pending };
}

type Props = { kn: boolean; radius: number; rows: LocalRow[]; ready: boolean; radar: () => void };
export function OpportunityMap({ kn, radius, rows, ready, radar }: Props) {
  const t = (en: string, k: string) => (kn ? k : en);
  const query = useDemand(radius);
  const [category, choose] = useState(appWords("pharmacies","kirana"));
  const [show, setShow] = useState(4);
  const [focus, select] = useState("");
  const needs = query.isError
    ? []
    : (query.data?.needs.filter((n) => categories.includes(n.category) && n.count >= 3) ?? []);

  const count = needs.find((n) => n.category === category)?.count;
  const { mapped, pending } = coverage(rows, category, radius * 1000);
  const active = mapped.find((p) => p.row.id === focus) ?? mapped[0];
  const unavailable = t("Unavailable", "ಲಭ್ಯವಿಲ್ಲ");
  return (
    <section aria-labelledby="op-title">
      <h2 id="op-title">{t("Business opportunity map", "ವ್ಯಾಪಾರ ಅವಕಾಶಗಳ ನಕ್ಷೆ")}</h2>
      <label>
        {t("Compare local coverage", "ಸ್ಥಳೀಯ ಸೇವೆಗಳನ್ನು ಹೋಲಿಸಿ")}
        <select
          className="hg-find"
          value={category}
          onChange={(e) => {
            choose(e.target.value);
            setShow(4);
            select("");
          }}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c, kn)} · {needs.find((n) => n.category === c)?.count ?? "—"}{" "}
              {t("requests", "ವಿನಂತಿಗಳು")}
            </option>
          ))}
        </select>
      </label>
      <div data-testid="op-stats" className="grid grid-cols-3 gap-2 text-center" aria-live="polite">
        {[
          [query.isError ? unavailable : !query.data ? "…" : (count ?? "—"), t("Requests", "ವಿನಂತಿಗಳು")],
          [ready ? mapped.length : unavailable, t("Mapped", "ನಕ್ಷೆಯಲ್ಲಿ")],
          [ready ? pending.length : unavailable, t("Check pins", "ಪರಿಶೀಲಿಸಿ")],
        ].map(([value, label]) => (
          <div key={label} className="rounded-xl bg-emerald-50 py-3">
            <b className={typeof value === "number" ? "text-2xl" : "text-sm"}>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      {query.isError ? (
        <button className="underline my-2" onClick={() => query.refetch()}>
          {t("Retry requests", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}
        </button>
      ) : (
        query.data && (
          <p>
            {t("Week ending", "ವಾರದ ಕೊನೆಯ ದಿನ")} {query.data.through} · {radius} km
            <br />
            {t(
              "— means fewer than 3 requests. Counts cover the pilot area, not individual streets.",
              "ಕನಿಷ್ಠ 3 ವಿನಂತಿಗಳಿದ್ದರೆ ಮಾತ್ರ ಒಟ್ಟು ಕಾಣುತ್ತದೆ. ವಿನಂತಿಗಳು ಇಡೀ ಪ್ರದೇಶಕ್ಕೆ ಅನ್ವಯಿಸುತ್ತವೆ.",
            )}
          </p>
        )
      )}
      {!ready ? (
        <p>
          {t("Full directory unavailable. Try again when connected.", "ಪೂರ್ಣ ಪಟ್ಟಿ ಲಭ್ಯವಿಲ್ಲ. ಸಂಪರ್ಕ ಬಂದಾಗ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}
        </p>
      ) : (
        <>
          <div className="rounded-2xl bg-[#0c4034] text-white p-3">
            <div className="flex justify-between gap-2 text-sm">
              <strong>{categoryLabel(category, kn)}</strong>
              <span>
                {radius} km · {t("North ↑", "ಉತ್ತರ ↑")}
              </span>
            </div>
            <svg
              className="mx-auto block w-full max-w-xs"
              viewBox="-114 -110 228 220"
              role="img"
              aria-label={t(
                "Directory pins around Sowmya Sankalp. See list below.",
                "ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಸುತ್ತಲಿನ ಸ್ಥಳಗಳು. ಕೆಳಗೆ ಪಟ್ಟಿ ನೋಡಿ.",
              )}
            >
              <circle r="100" fill="#145846" stroke="#8fc6aa" />
              <path d="M-100 0H100M0 -100V100" stroke="#538f7a" strokeDasharray="2 4" />
              <circle r="50" fill="none" stroke="#73ac98" strokeDasharray="3 3" />
              {mapped.map((p) => {
                const x = (p.lon - ANCHOR.lon) * Math.cos((ANCHOR.lat * Math.PI) / 180),
                  y = ANCHOR.lat - p.lat;
                const scale = p.distance / (radius * 10) / (Math.hypot(x, y) || 1);
                return (
                  <circle
                    key={p.row.id}
                    cx={x * scale}
                    cy={y * scale}
                    r={active === p ? 5 : 2.7}
                    fill={active === p ? "#ffc44f" : "white"}
                    stroke="#0c4034"
                    strokeWidth=".8"
                  />
                );
              })}
              <path d="M0 -4L4 0 0 4 -4 0Z" fill="#8bf2d3" stroke="#06291c" />
            </svg>
            <div className="text-center text-xs">
              ◆ Sowmya Sankalp · {t("Outer ring", "ಹೊರ ವೃತ್ತ")} {radius} km
            </div>
            {active && (
              <div className="pt-2 text-center text-sm text-amber-200">
                ● {active.row.name} · {Math.round(active.distance)} m
              </div>
            )}
          </div>
          <p>
            {t(
              "Pins show listed places. Sparse listings can mean incomplete data. Check the street before investing.",
              "ನಕ್ಷೆಯಲ್ಲಿ ಪಟ್ಟಿಯ ಸ್ಥಳಗಳಿವೆ. ಪಟ್ಟಿ ಅಪೂರ್ಣವಾಗಿರಬಹುದು. ಮೊದಲು ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ.",
            )}
          </p>
          {!mapped.length && <p>{t("No confirmed pins in this range.", "ಈ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ದೃಢಪಟ್ಟ ಸ್ಥಳಗಳಿಲ್ಲ.")}</p>}
          <ol>
            {mapped.slice(0, show).map((p) => (
              <li key={p.row.id} className="hg-box flex items-center justify-between gap-2">
                <button className="text-left" aria-pressed={active === p} onClick={() => select(p.row.id)}>
                  {active === p ? "● " : ""}
                  {p.row.name}
                  <small>
                    {Math.round(p.distance)} m · {p.row.area}
                  </small>
                </button>
                <a
                  href={localMapUrl(p.row)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("Map", "ನಕ್ಷೆ") + " " + p.row.name}
                >
                  {t("Map", "ನಕ್ಷೆ")}{" "}
                  <svg aria-hidden="true" className="inline" width="14" height="14" viewBox="0 0 16 16">
                    <path d="M3 13 13 3 M3 3h10v10" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </a>
              </li>
            ))}
          </ol>
          {mapped.length > show && (
            <button className="hg-cta" onClick={() => setShow(show + 10)}>
              {t("More places", "ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು")} +
            </button>
          )}
          {!!pending.length && (
            <details>
              <summary className="py-3 cursor-pointer">
                {t("Check approximate or missing pins", "ಅಂದಾಜು ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ")} · {pending.length}
              </summary>
              {pending.map((r) => (
                <Link
                  className="hg-fix"
                  key={r.id}
                  to={
                    "/contact?" +
                    new URLSearchParams({ type: "correction", shop: r.name, locality: r.area, mapRef: r.id })
                  }
                >
                  {r.name} →
                </Link>
              ))}
            </details>
          )}
        </>
      )}
      <Link className="hg-fix" to="/help-check">
        {t("Check a pin", "ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ")} →
      </Link>
      <Link className="hg-fix" to="/add-place">
        {t("Suggest a missing place", "ಹೊಸ ಸ್ಥಳ ಸೂಚಿಸಿ")} →
      </Link>
      <Link className="hg-fix" to="/list-your-shop">
        {t("List my business", "ನನ್ನ ವ್ಯಾಪಾರ ಸೇರಿಸಿ")} →
      </Link>
      <button className="hg-cta" onClick={radar}>
        {t("Request a service", "ಸೇವೆ ಕೇಳಿ")} →
      </button>
    </section>
  );
}
