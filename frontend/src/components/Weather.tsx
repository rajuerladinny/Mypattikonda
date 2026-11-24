import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type WeatherDay } from "../api";
import { useLang, type Key } from "../i18n";
import { timeAgo } from "../util";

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
          {w.rain_alert && <p className="wx-alert" role="note">🌧️ {t("wx.rainAlert", { d: dayLabel(w.rain_alert, locale, t("wx.today")) })}</p>}
          <div className="stat weather-now" style={{ marginBottom: 24 }}>
            <span className="wx-icon" aria-hidden="true">{weatherLook(w.current.symbol).icon}</span>
            <div>
              <p className="muted small" style={{ margin: 0 }}>{t("wx.now")}</p>
              <p className="big" style={{ margin: "2px 0" }}>{w.current.temp_c != null ? `${Math.round(w.current.temp_c)}°C` : "—"}</p>
              <p style={{ margin: 0 }}>{t(weatherLook(w.current.symbol).key)}
                {w.current.humidity != null && <> · {t("wx.humidity", { h: Math.round(w.current.humidity) })}</>} · {t("wx.wind", { w: w.current.wind_kmh })}</p>
            </div>
          </div>
          <h2>{t("wx.week")}</h2>
          <table className="admin-table wx-table">
            <tbody>
              {w.days.map((d) => {
                const look = weatherLook(d.symbol);
                return (
                  <tr key={d.date}>
                    <th scope="row">{dayLabel(d.date, locale, t("wx.today"))}</th>
                    <td><span aria-hidden="true">{look.icon}</span> {t(look.key)}</td>
                    <td style={{ whiteSpace: "nowrap" }}><strong>{d.max_c}°</strong> / {d.min_c}°</td>
                    <td className="small">{d.rain_mm > 0 ? t("wx.rain", { mm: d.rain_mm }) : "—"}{d.rain_prob != null && d.rain_prob > 0 && <><br />{t("wx.chance", { p: d.rain_prob })}</>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 16 }}>{t("wx.updated", { t: timeAgo(w.fetched_at, locale) })} · {w.attribution}</p>
          <p className="small muted">{t("wx.note")}</p>
        </>
      )}
    </div>
  );
}
