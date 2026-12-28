import { Link } from "react-router-dom";
import type { Weather } from "../api";
import { AirCard, dayLabel, useWeather, weatherLook, WeatherWarnings } from "../components/Weather";
import { useLang } from "../i18n";
import { timeAgo } from "../util";
import "../components/day-pages.css";

/** Now, the sentence about the days ahead (backend weather.py) and a bar from low to high for each day. */
function WeekCard({ w }: { w: Weather }) {
  const { t, locale, lang } = useLang();
  const now = weatherLook(w.current.symbol), line = w.line?.[lang];
  // After three in the afternoon the forecast no longer holds today's high, only what is left of the day.
  const late = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date(w.fetched_at))) >= 15;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const days = w.days.filter((d) => d.date >= today);
  const shown = days.filter((d) => !(late && d.date === today)), lo = Math.min(...shown.map((d) => d.min_c)), hi = Math.max(...shown.map((d) => d.max_c)), wide = Math.max(1, hi - lo);
  return (
    <section className="day-top" aria-labelledby="wx-now-h" data-testid="week-weather">
      <h2 id="wx-now-h">{t("wx.now")}</h2>
      <div className="day-now"><span aria-hidden="true">{/_night$/.test(w.current.symbol ?? "") && /^(clear|fair)/.test(w.current.symbol ?? "") ? "🌙" : now.icon}</span><div>
        <strong>{w.current.temp_c != null ? `${Math.round(w.current.temp_c)}°C` : "—"}</strong>
        <p>{t(now.key)}{w.current.humidity != null && <> · {t("wx.humidity", { h: Math.round(w.current.humidity) })}</>} · {t("wx.wind", { w: w.current.wind_kmh })}</p></div></div>
      {line && <p className="day-say">{line}</p>}
      <ul className="day-week" aria-label={t("wx.week")}>
        {days.map((d) => {
          const tonight = late && d.date === today, sky = weatherLook(d.symbol);
          // The day's one symbol can be a clear sky although it rains at another hour.
          const look = d.rain_mm >= 1 && /☀|🌤|⛅/.test(sky.icon) ? weatherLook("lightrain") : tonight && sky.icon === "☀️" ? { ...sky, icon: "🌙" } : sky;
          return <li key={d.date}>
            <b>{tonight ? (lang === "te" ? "ఈ రాత్రి" : lang === "kn" ? "ಈ ರಾತ್ರಿ" : "Tonight") : dayLabel(d.date, locale, t("wx.today"))}</b>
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
