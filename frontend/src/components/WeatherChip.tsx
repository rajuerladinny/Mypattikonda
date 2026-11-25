import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useWeather, weatherLook } from "./Weather";

/** Small "☀️ 31°" pill in the header on every page; turns into a rain warning when rain is due. */
export function WeatherChip() {
  const { t, pick } = useLang();
  const w = useWeather().data;
  if (!w || w.current.temp_c == null) return null;
  const look = weatherLook(w.current.symbol);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const rainToday = w.rain_alert === today;
  const temp = `${Math.round(w.current.temp_c)}°`;
  const label = `${t("wx.title")}: ${temp}C, ${t(look.key)}${rainToday ? ` · ${pick("rain expected today", "ఈరోజు వర్షం అవకాశం")}` : ""}`;
  return (
    <Link to="/weather" className={`wx-chip${rainToday ? " rain" : ""}`} aria-label={label} title={label}>
      <span aria-hidden="true">{rainToday ? "🌧️" : look.icon}</span>
      <span>{temp}</span>
    </Link>
  );
}
