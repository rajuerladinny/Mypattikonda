import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type WeatherDay, type WeatherWarning } from "../api";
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
          <div className="stat weather-now" style={{ marginBottom: 24 }}>
            <span className="wx-icon" aria-hidden="true">{weatherLook(w.current.symbol).icon}</span>
            <div>
              <p className="muted small" style={{ margin: 0 }}>{t("wx.now")}</p>
              <p className="big" style={{ margin: "2px 0" }}>{w.current.temp_c != null ? `${Math.round(w.current.temp_c)}°C` : "—"}</p>
              <p style={{ margin: 0 }}>{t(weatherLook(w.current.symbol).key)}
                {w.current.humidity != null && <> · {t("wx.humidity", { h: Math.round(w.current.humidity) })}</>} · {t("wx.wind", { w: w.current.wind_kmh })}</p>
            </div>
          </div>
          <AirCard />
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
