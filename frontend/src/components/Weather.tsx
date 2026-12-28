import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type Weather, type WeatherDay, type WeatherWarning } from "../api";
import { useLang, type Key } from "../i18n";
import { timeAgo } from "../util";
import { useOoru } from "../ooru";
import "./day-pages.css";

/** MET Norway symbol codes -> icon + label key. */
export function weatherLook(symbol: string | null | undefined): { icon: string; key: Key } {
  const s = (symbol ?? "").replace(/_(day|night|polartwilight)$/, "");
  if (s.includes("thunder")) return { icon: "⛈️", key: "wx.thunder" };
  if (s.startsWith("heavyrain")) return { icon: "🌧️", key: "wx.heavyrain" };
  if (s.includes("showers")) return { icon: "🌦️", key: "wx.showers" };
  if (s.startsWith("lightrain")) return { icon: "🌦️", key: "wx.lightrain" };
  if (s.includes("rain") || s.includes("sleet")) return { icon: "🌧️", key: "wx.rainy" };
  if (s === "fog") return { icon: "🌫️", key: "wx.fog" };
  if (s === "cloudy") return { icon: "☁️", key: "wx.cloudy" };
  if (s === "partlycloudy") return { icon: "⛅", key: "wx.partly" };
  if (s === "fair") return { icon: "🌤️", key: "wx.fair" };
  return { icon: "☀️", key: "wx.clear" };
}

export function useWeather() {
  return useQuery({ queryKey: ["weather"], queryFn: api.weather, staleTime: 15 * 60_000, retry: 1 });
}

export function dayLabel(date: string, locale: string, todayLabel: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  if (date === today) return todayLabel;
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${date}T12:00:00+05:30`));
}

const warnIcon = (k: WeatherWarning["kind"]) => (k === "heavy_rain" ? "🌧️" : "🥵");

/** Heat and heavy-rain warnings for today and the next two days, each with what to do. */
export function WeatherWarnings({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { lang, locale, t } = useLang();
  const w = useWeather().data;
  const list = w?.warnings ?? [];
  if (!list.length) return null;
  const L = (x: { en: string; te: string; kn: string }) => x[lang] || x.en;
  const unit = (x: WeatherWarning) => (x.kind === "heavy_rain" ? `${Math.round(x.value)} mm` : `${Math.round(x.value)}°C`);
  if (compact) {
    const x = list[0];
    return (
      <div className={className}><Link to="/weather" role="note" className={`flex items-center gap-3 rounded-3xl p-4 font-semibold no-underline shadow-card ${x.kind === "heavy_rain" ? "bg-sky-50 text-sky-900 ring-1 ring-sky-200" : "bg-tomato-50 text-tomato-700 ring-1 ring-tomato-200"}`}>
        <span aria-hidden="true" className="text-2xl">{warnIcon(x.kind)}</span>
        <span>{dayLabel(x.date, locale, t("wx.today"))}: {L(x.title)} ({unit(x)})
          {list.length > 1 && <span className="small block font-normal">+{list.length - 1} {lang === "en" ? "more warnings" : lang === "te" ? "మరిన్ని హెచ్చరికలు" : "ಇನ್ನಷ್ಟು ಎಚ್ಚರಿಕೆಗಳು"}</span>}</span>
        <span aria-hidden="true" className="ml-auto text-xl">›</span>
      </Link></div>
    );
  }
  return (
    <div className="grid gap-3" style={{ marginBottom: 24 }}>
      {list.map((x) => (
        <div key={x.date + x.kind} role="note" className={`rounded-2xl p-4 ring-1 ${x.kind === "heavy_rain" ? "bg-sky-50 ring-sky-200" : "bg-tomato-50 ring-tomato-200"}`}>
          <p className="m-0 font-bold">{warnIcon(x.kind)} {dayLabel(x.date, locale, t("wx.today"))}: {L(x.title)} · {unit(x)}</p>
          <p className="m-0 mt-1">{L(x.tips)}</p>
        </div>))}
      <p className="small muted m-0">{lang === "en" ? "Worked out from the forecast, which can change. Get these on your phone:" : lang === "te" ? "వాతావరణ అంచనా నుండి లెక్కించినది, మారవచ్చు. మీ ఫోన్‌లో పొందండి:" : "ಹವಾಮಾನ ಮುನ್ಸೂಚನೆಯಿಂದ ಲೆಕ್ಕಹಾಕಿದ್ದು, ಬದಲಾಗಬಹುದು. ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲಿ ಪಡೆಯಿರಿ:"}{" "}
        <Link to="/alerts?topic=weather">{t("alerts.short")}</Link></p>
    </div>
  );
}

/** Compact Home card: now, the next days, and a rain alert. Hidden if no forecast is available. */
export function WeatherCard() {
  const { t, locale } = useLang();
  const q = useWeather();
  const w = q.data;
  if (!w) return null;
  const now = weatherLook(w.current.symbol);
  return (
    <div className="stat weather-card">
      <div className="weather-now">
        <span className="wx-icon" aria-hidden="true">{now.icon}</span>
        <div>
          <h2 style={{ fontSize: "1.25rem", margin: 0 }}>{t("wx.title")}</h2>
          <p style={{ margin: 0 }}><strong className="wx-temp">{w.current.temp_c != null ? `${Math.round(w.current.temp_c)}°C` : "—"}</strong> {t(now.key)}</p>
        </div>
      </div>
      {w.rain_alert && <p className="wx-alert" role="note">🌧️ {t("wx.rainAlert", { d: dayLabel(w.rain_alert, locale, t("wx.today")) })}</p>}
      <ul className="wx-days">{w.days.slice(0, 4).map((d) => <DayCell key={d.date} d={d} />)}</ul>
      <Link to="/weather" className="small">{t("wx.full")}</Link>
    </div>
  );
}

function DayCell({ d }: { d: WeatherDay }) {
  const { t, locale } = useLang();
  const look = weatherLook(d.symbol);
  return (
    <li>
      <span className="small muted">{dayLabel(d.date, locale, t("wx.today"))}</span>
      <span aria-hidden="true" style={{ fontSize: "1.375rem" }}>{look.icon}</span>
      <span className="visually-hidden">{t(look.key)}</span>
      <span><strong>{d.max_c}°</strong> <span className="muted">{d.min_c}°</span></span>
      {d.rain_mm > 0 && <span className="small wx-rain">{d.rain_mm} mm</span>}
    </li>
  );
}

/* CPCB index colours: good → severe. */
const AIR_COLOURS = ["#2e7d32", "#7cb342", "#f9a825", "#ef6c00", "#c62828", "#6a1b1b"];

/** Air quality from the nearest pollution-board station. Renders nothing where none is near. */
export function AirCard() {
  const { t, lang, locale } = useLang();
  const q = useQuery({ queryKey: ["air"], queryFn: api.air, staleTime: 15 * 60_000 });
  if (!q.data?.available) return null;
  const [s, ...rest] = q.data.stations;
  const name = (b: typeof s.band) => (lang === "kn" ? b.kn : lang === "te" ? b.te : b.en);
  return (
    <section className="stat" style={{ marginBottom: 24 }} aria-labelledby="air-h">
      <h2 id="air-h" style={{ marginTop: 0 }}>🌬️ {t("air.title")}</h2>
      <p style={{ margin: 0 }}><span className="big" style={{ color: AIR_COLOURS[s.band.level] }}>{s.aqi}</span>{" "}
        <strong style={{ color: AIR_COLOURS[s.band.level] }}>{name(s.band)}</strong></p>
      <p className="small" style={{ margin: "4px 0" }}>{t("air.nearest", { s: s.station, km: s.km })} · {t("air.main", { p: s.main })}</p>
      {rest.length > 0 && <details><summary className="small">{t("air.others")}</summary>
        <ul className="small">{rest.map((r) => <li key={r.station}>{r.station} ({r.km} km): <strong>{r.aqi}</strong> {name(r.band)}</li>)}</ul></details>}
      <p className="small muted" style={{ marginBottom: 0 }}>{q.data.stale && "⚠️ "}{t("wx.updated", { t: timeAgo(q.data.fetched_at, locale) })} · {q.data.attribution}</p>
      <p className="small muted" style={{ margin: 0 }}>{t("air.note")}</p>
    </section>
  );
}

/** One plain line about the days ahead, from the forecast itself. */
function useWeekLine(w: Weather) {
  const { lang, locale } = useLang();
  const { town } = useOoru();
  const next = w.days.slice(1);
  if (next.length < 3) return null;
  const range = (k: "min_c" | "max_c") => { const v = next.map((d) => d[k]), a = Math.min(...v), b = Math.max(...v); return a === b ? `${a}` : `${a}–${b}`; };
  const wet = next.filter((d) => d.rain_mm >= 1).map((d) => dayLabel(d.date, locale, ""));
  const name = lang === "en" ? town.name_en : town.name_te;
  const n = next.length;
  if (lang === "te") return `${wet.length ? `${name}లో ${wet.join(", ")} న వర్షం పడే అవకాశం.` : `${name}లో వచ్చే ${n} రోజులు వర్షం లేదు.`} పగలు ${range("max_c")}°C, రాత్రి ${range("min_c")}°C.`;
  if (lang === "kn") return `${wet.length ? `${name}: ${wet.join(", ")} ಮಳೆ ಸಾಧ್ಯತೆ.` : `${name}: ಮುಂದಿನ ${n} ದಿನ ಮಳೆ ಇಲ್ಲ.`} ಹಗಲು ${range("max_c")}°C, ರಾತ್ರಿ ${range("min_c")}°C.`;
  return `${wet.length ? `Some rain likely in ${name} on ${wet.join(", ")}.` : `No rain expected in ${name} for the next ${n} days.`} Days ${range("max_c")}°C, nights ${range("min_c")}°C.`;
}

function WeekCard({ w }: { w: Weather }) {
  const { t, locale, lang } = useLang();
  const now = weatherLook(w.current.symbol), line = useWeekLine(w);
  // After three in the afternoon the forecast no longer holds today's high, only what is left of the day.
  const late = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date(w.fetched_at))) >= 15;
  const shown = w.days.slice(late ? 1 : 0), lo = Math.min(...shown.map((d) => d.min_c)), hi = Math.max(...shown.map((d) => d.max_c)), wide = Math.max(1, hi - lo);
  return (
    <section className="day-top" aria-labelledby="wx-now-h">
      <h2 id="wx-now-h">{t("wx.now")}</h2>
      <div className="day-now"><span aria-hidden="true">{/_night$/.test(w.current.symbol ?? "") && /^(clear|fair)/.test(w.current.symbol ?? "") ? "🌙" : now.icon}</span><div>
        <strong>{w.current.temp_c != null ? `${Math.round(w.current.temp_c)}°C` : "—"}</strong>
        <p>{t(now.key)}{w.current.humidity != null && <> · {t("wx.humidity", { h: Math.round(w.current.humidity) })}</>} · {t("wx.wind", { w: w.current.wind_kmh })}</p></div></div>
      {line && <p className="day-say">{line}</p>}
      <ul className="day-week" aria-label={t("wx.week")}>
        {w.days.map((d, n) => {
          const tonight = late && n === 0, sky = weatherLook(d.symbol);
          // The day's one symbol can be a clear sky although it rains at another hour.
          const look = d.rain_mm >= 1 && /☀|🌤|⛅/.test(sky.icon) ? weatherLook("lightrain") : tonight && sky.icon === "☀️" ? { ...sky, icon: "🌙" } : sky;
          return <li key={d.date}>
            <b>{tonight ? (lang === "te" ? "ఈ రాత్రి" : lang === "kn" ? "ಇಂದು ರಾತ್ರಿ" : "Tonight") : dayLabel(d.date, locale, t("wx.today"))}</b>
            <span role="img" aria-label={t(look.key)}>{look.icon}</span>
            {tonight ? <span className="tonight">{lang === "te" ? `కనిష్ఠం ${d.min_c}°` : lang === "kn" ? `ಕನಿಷ್ಠ ${d.min_c}°` : `down to ${d.min_c}°`}</span> : <>
              <span className="lo">{d.min_c}°</span>
              <i aria-hidden="true" style={{ "--l": `${((d.min_c - lo) / wide) * 100}%`, "--r": `${((hi - d.max_c) / wide) * 100}%` } as React.CSSProperties} />
              <b>{d.max_c}°</b></>}
            {d.rain_mm > 0 && <em>💧 {t("wx.rain", { mm: d.rain_mm })}</em>}
          </li>;
        })}
      </ul>
      <p className="day-from">{t("wx.updated", { t: timeAgo(w.fetched_at, locale) })} · {w.attribution}</p>
    </section>
  );
}

export function WeatherPage() {
  const { t, locale } = useLang();
  const q = useWeather();
  const w = q.data;
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("wx.short")}</nav>
      <h1>{t("wx.title")}</h1>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      {q.isError && <p className="panel panel-mist">{t("wx.unavailable")}</p>}
      {w && (
        <>
          {w.stale && <p className="notice">{t("wx.stale")}</p>}
          <WeatherWarnings />
          {w.rain_alert && !w.warnings?.some((x) => x.kind === "heavy_rain" && x.date === w.rain_alert) &&
            <p className="wx-alert" role="note">🌧️ {t("wx.rainAlert", { d: dayLabel(w.rain_alert, locale, t("wx.today")) })}</p>}
          <WeekCard w={w} />
          <AirCard />
          <p className="small muted">{t("wx.note")}</p>
        </>
      )}
    </div>
  );
}
