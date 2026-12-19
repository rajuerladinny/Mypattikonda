import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { localMapUrl } from "./localRetail";
import { categoryLabel } from "./PilotStart";
import { categories } from "./DemandRadar";
import "./pulse.css";

type Total = { category: string; count: number };
type Update = {
  id: string;
  name: string;
  area: string;
  lat: number;
  lon: number;
  kind: "confirmed" | "pin";
  day: string;
};
type Edition = {
  week: string;
  through: string;
  as_of: string;
  needs: Total[];
  history: (Total & { week: string })[];
  updates: Update[];
};
type Props = {
  kn: boolean;
  radius: number;
  setRadius: (r: number) => void;
  back: () => void;
  map: () => void;
  ask: (c: string) => void;
};

const paths = {
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  check: "M3 12l6 6L21 6",
  trend: "M3 17l7-7 4 4 7-9m-7 0h7v7",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function PulseLink({ kn, open }: { kn: boolean; open: () => void }) {
  return (
    <button className="pulse-link" onClick={open}>
      <i>
        <Icon name="pulse" />
      </i>
      <span>
        {kn ? "ನಮ್ಮ ವಾರದ ನೋಟ" : "Neighbourhood Pulse"}
        <small>{kn ? "ಬೇಡಿಕೆ ಮತ್ತು ಸ್ಥಳೀಯ ಬದಲಾವಣೆಗಳು" : "Weekly requests & verified changes"}</small>
      </span>
      <Icon name="arrow" />
    </button>
  );
}

function past(week: string, n: number) {
  const day = new Date(week + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() - n * 7);
  return day.toISOString().slice(0, 10);
}
const publishable = (n: Total) => categories.includes(n.category) && n.count >= 3;
export function Pulse(p: Props) {
  const { kn, radius } = p;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const t = (en: string, k: string) => (kn ? k : en);
  const q = useQuery({
    queryKey: ["neighbour-needs", "bengaluru", radius, "pulse"],
    queryFn: () => request<Edition>("/neighbour-needs/pulse", { params: { radius } }),
    retry: 1,
    refetchInterval: 60000,
    refetchOnWindowFocus: "always",
  });
  return (
    <div className="pulse">
      <button className="pu-back" onClick={p.back}>
        <Icon name="back" />
        {t("My neighbourhood", "ನನ್ನ ಸುತ್ತಮುತ್ತ")}
      </button>
      <header className="pu-cover">
        <svg className="pu-sky" aria-hidden="true" viewBox="0 0 240 198" fill="none">
          <circle cx="176" cy="83" r="73" stroke="#72c9a4" strokeOpacity=".28" />
          <circle cx="176" cy="83" r="55" stroke="#b9efd9" strokeOpacity=".35" strokeDasharray="3 5" />
          <circle cx="176" cy="83" r="32" fill="#ffd076" />
          <path fill="#52ba96" d="M45 198v-60h23v-22h24v18h30V96h22v37h17v-22h27V85h15v-9h6v9h11v49h20v64Z" />
          <path
            fill="#0d7660"
            d="M0 198l38-30 24 2v-31h31v-17h21v45h40v-36h13v-6h19v39h14v-50h27v59h13v25Z"
          />
          <path
            stroke="#e4f2ba"
            opacity=".68"
            strokeWidth="4"
            strokeDasharray="5 6"
            d="M132 104v27m69-37v16m9-16v16m-44 27v22m11-22v22m32-15v30m10-30v30m-118-40v23"
          />
          <path fill="#05483b" d="M0 198v-20h94v-14h29l18-10 18 10v9h34v-10h23v14h24v21Z" />
          <path
            stroke="#f0fcdb"
            strokeWidth="2"
            strokeLinecap="round"
            d="M111 66q6-1 10 5 2-7 8-7m-24 14q4-1 7 3 1-4 6-5"
          />
        </svg>
        <div className="pu-top">
          <span>
            <Icon name="pulse" /> {t("WEEKLY", "ವಾರದ ನೋಟ")}
          </span>{" "}
          {t("Kodigehalli", "ಕೊಡಿಗೇಹಳ್ಳಿ")}
        </div>
        <h1>{t("Neighbourhood Pulse", "ನಮ್ಮ ವಾರದ ನೋಟ")}</h1>
        <div className="pu-origin">
          <Icon name="pin" />
          {t("Around Sowmya Sankalp", "ಸೌಮ್ಯ ಸಂಕಲ್ಪದ ಸುತ್ತ")}
        </div>
        <div className="pu-range">
          {[1, 3, 5].map((k) => (
            <button key={k} aria-pressed={radius === k} onClick={() => p.setRadius(k)}>
              {k} km
            </button>
          ))}
        </div>
      </header>
      {q.isError ? (
        <div className="pu-card" role="alert">
          {t("Couldn’t load this week’s update.", "ಈ ವಾರದ ಮಾಹಿತಿ ಸಿಗಲಿಲ್ಲ.")}
          <button className="pu-action" onClick={() => q.refetch()}>
            {t("Try again", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}
          </button>
        </div>
      ) : !q.data ? (
        <p role="status">{t("Loading your weekly update…", "ಮಾಹಿತಿ ಬರುತ್ತಿದೆ…")}</p>
      ) : (
        <Report key={radius + q.data.week} {...p} data={q.data} />
      )}
    </div>
  );
}

function Report({ kn, data, ask, map }: Props & { data: Edition }) {
  const t = (en: string, k: string) => (kn ? k : en);
  const locale = kn ? "kn-IN" : "en-IN";
  const date = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString(locale, {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    });
  const [selected, setSelected] = useState("");
  const [expanded, setExpanded] = useState(false);
  const needs = data.needs.filter(publishable);
  const history = data.history.filter(publishable);
  const recent = history.filter((h) => h.week === past(data.week, 1));
  const options = [...new Set([...recent, ...history].map((h) => h.category))];
  const category = options.includes(selected) ? selected : options[0];
  const bars = Array.from({ length: 8 }, (_, i) => {
    const week = past(data.week, 8 - i);
    return { week, count: history.find((h) => h.week === week && h.category === category)?.count };
  });
  const last = bars[7].count,
    before = bars[6].count;
  const delta = last !== undefined && before !== undefined ? last - before : null;
  const max = Math.max(1, ...bars.map((b) => b.count ?? 0));
  const today = new Date(data.as_of).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
  const stamp = new Date(data.as_of).toLocaleString(locale, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  return (
    <>
      <div className="pu-dates">
        <b>
          {date(data.week)} – {date(data.through)}
        </b>
        <span>
          {t("Updated", "ನವೀಕರಣ")} {stamp} IST
        </span>
      </div>
      <div className="pu-layout">
        <section className="pu-card pu-live">
          <div className="pu-title">
            <i>
              <Icon name="pulse" />
            </i>
            <h2>{t("What neighbours want", "ನೆರೆಹೊರೆಯ ಬೇಡಿಕೆ")}</h2>
          </div>
          {needs.length ? (
            <>
              <p>{t("Requests this week", "ಈ ವಾರದ ವಿನಂತಿಗಳು")}</p>
              {needs.map((n) => (
                <div className="pu-row" key={n.category}>
                  <div>
                    <strong>{categoryLabel(n.category, kn)}</strong>
                    <b>{n.count}</b>
                  </div>
                  <div className="pu-track">
                    <div style={{ width: (100 * n.count) / Math.max(...needs.map((m) => m.count)) + "%" }} />
                  </div>
                </div>
              ))}
            </>
          ) : (
            <p>{t("No category has reached three requests this week.", "ಈ ವಾರ ಇನ್ನೂ ಮೂರು ವಿನಂತಿಗಳು ಬಂದಿಲ್ಲ.")}</p>
          )}
          <small>
            {t(
              "Only categories with 3+ requests appear. One request per browser key across all radii.",
              "3 ಅಥವಾ ಹೆಚ್ಚು ವಿನಂತಿಗಳಿದ್ದರೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ಒಂದು ಬ್ರೌಸರ್ ಕೀಗೆ ಒಂದು ಆಯ್ಕೆ.",
            )}
          </small>
          <button className="pu-action" onClick={map}>
            {t("Explore mapped services", "ನಕ್ಷೆಯಲ್ಲಿ ಸೇವೆಗಳನ್ನು ನೋಡಿ")}
            <Icon name="arrow" />
          </button>
        </section>
        <section className="pu-card pu-trend">
          <div className="pu-title">
            <i>
              <Icon name="trend" />
            </i>
            <h2>{t("Weekly trends", "ವಾರದ ಪ್ರವೃತ್ತಿ")}</h2>
          </div>
          {category ? (
            <>
              <select
                aria-label={t("Trend category", "ಪ್ರವೃತ್ತಿ ವಿಭಾಗ")}
                value={category}
                onChange={(e) => setSelected(e.target.value)}
              >
                {options.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c, kn)}
                  </option>
                ))}
              </select>
              <div className="pu-delta" aria-live="polite">
                {delta === null ? (
                  t("Two consecutive published weeks needed", "ಸತತ ಎರಡು ವಾರಗಳ ಮಾಹಿತಿ ಬೇಕು")
                ) : (
                  <>
                    <strong>
                      {delta > 0 ? "+" : ""}
                      {delta}
                    </strong>{" "}
                    {t("requests vs prior week", "ಹಿಂದಿನ ವಾರಕ್ಕೆ ಹೋಲಿಸಿದ ಬದಲಾವಣೆ")}
                  </>
                )}
              </div>
              <ol
                className="pu-bars"
                aria-label={t("Requests by week starting", "ವಾರದ ಆರಂಭದ ದಿನ ಮತ್ತು ವಿನಂತಿಗಳು")}
              >
                {bars.map((b) => (
                  <li key={b.week}>
                    <b>{b.count ?? "—"}</b>
                    <div style={{ height: b.count ? (84 * b.count) / max : 2 }} />
                    <span>{date(b.week)}</span>
                  </li>
                ))}
              </ol>
              <small>
                {t(
                  "Eight completed weeks · — means no published count.",
                  "ಎಂಟು ಪೂರ್ಣ ವಾರಗಳು · — ಪ್ರಕಟಿತ ಮಾಹಿತಿ ಇಲ್ಲ.",
                )}
              </small>
            </>
          ) : (
            <>
              <ol className="pu-calendar" aria-label={t("Current week", "ಈ ವಾರ")}>
                {Array.from({ length: 7 }, (_, i) => {
                  const d = new Date(data.week + "T00:00:00Z");
                  d.setUTCDate(d.getUTCDate() + i);
                  return (
                    <li key={i} aria-current={today === d.toISOString().slice(0, 10) ? "date" : undefined}>
                      {d.toLocaleDateString(locale, { weekday: "narrow", timeZone: "Asia/Kolkata" })}
                      <b>{d.getUTCDate()}</b>
                    </li>
                  );
                })}
              </ol>
              <p>
                {t(
                  "Your first chart will appear after a week closes with at least three requests in one category.",
                  "ಒಂದು ವಿಭಾಗದಲ್ಲಿ ಕನಿಷ್ಠ ಮೂರು ವಿನಂತಿಗಳೊಂದಿಗೆ ವಾರ ಮುಗಿದಾಗ ಚಾರ್ಟ್ ಕಾಣಿಸುತ್ತದೆ.",
                )}
              </p>
            </>
          )}
        </section>
        <section className="pu-card">
          <div className="pu-title">
            <i>
              <Icon name="check" />
            </i>
            <h2>{t("Verified this week", "ಈ ವಾರ ಪರಿಶೀಲಿಸಲಾಗಿದೆ")}</h2>
          </div>
          {data.updates.length ? (
            data.updates.slice(0, expanded ? undefined : 3).map((u) => (
              <a className="pu-change" href={localMapUrl(u)} target="_blank" rel="noreferrer" key={u.id}>
                <span>
                  <b>{u.name}</b>
                  <small>
                    {u.kind === "pin"
                      ? t("Pin updated", "ಸ್ಥಳ ನವೀಕರಿಸಲಾಗಿದೆ")
                      : t("Place confirmed", "ಸ್ಥಳ ದೃಢಪಟ್ಟಿದೆ")}{" "}
                    · {date(u.day)}
                  </small>
                </span>
                <Icon name="arrow" />
              </a>
            ))
          ) : (
            <p>
              {t(
                "No newly confirmed places or pin updates in this range yet.",
                "ಈ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಹೊಸ ದೃಢೀಕರಣಗಳಿಲ್ಲ.",
              )}
            </p>
          )}
          {data.updates.length > 3 && (
            <button className="pu-action" onClick={() => setExpanded(!expanded)}>
              {expanded
                ? t("Show less", "ಕಡಿಮೆ ನೋಡಿ")
                : t("See all changes", "ಎಲ್ಲಾ ಬದಲಾವಣೆಗಳು") + " · " + data.updates.length}
            </button>
          )}
        </section>
        <section className="pu-card pu-ask">
          <div className="pu-title">
            <i>
              <Icon name="pin" />
            </i>
            <h2>{t("Still missing nearby?", "ಇನ್ನೂ ಬೇಕಾಗಿದೆಯೇ?")}</h2>
          </div>
          <p>
            {recent.length
              ? t(
                  "Last week’s requests. Choose one to review before submitting again.",
                  "ಕಳೆದ ವಾರದ ವಿನಂತಿಗಳು. ಮತ್ತೆ ಸಲ್ಲಿಸಲು ಒಂದನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
                )
              : t("Tell neighbours what you need closer to home.", "ನಿಮಗೆ ಹತ್ತಿರ ಯಾವ ಸೇವೆ ಬೇಕು ಎಂದು ತಿಳಿಸಿ.")}
          </p>
          {recent.map((n) => (
            <button key={n.category} className="pu-change" onClick={() => ask(n.category)}>
              {categoryLabel(n.category, kn)}
              <Icon name="arrow" />
            </button>
          ))}
          <button className="pu-action" onClick={() => ask("")}>
            {t("Request a service", "ಸೇವೆ ಕೇಳಿ")}
            <Icon name="arrow" />
          </button>
        </section>
      </div>
    </>
  );
}
