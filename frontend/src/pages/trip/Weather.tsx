import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { dayLabel, weatherLook } from "../../components/Weather";
import { useLang } from "../../i18n";

/** MET Norway's forecast at each stop of the trip for the next 3 days, with heat and heavy-rain flags. */
export function TripWeather({ slug }: { slug: string }) {
  const { lang, locale, pick, t } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const q = useQuery({ queryKey: ["trip-weather", slug], queryFn: () => api.tripWeather(slug), staleTime: 15 * 60_000, retry: false });
  const stops = q.data?.stops.filter((x) => x.days.length > 0) ?? [];
  if (!stops.length) return null;
  const L = (x: { en: string; te: string; kn: string }) => x[lang] || x.en;
  return (
    <section className="section" aria-labelledby="tw-h" style={{ marginTop: 24 }}>
      <h2 id="tw-h">{say("Weather on the way, next 3 days", "దారిలో వాతావరణం, రాబోయే 3 రోజులు", "ದಾರಿಯಲ್ಲಿ ಹವಾಮಾನ, ಮುಂದಿನ 3 ದಿನ")}</h2>
      <div className="trip-weather">
        {stops.map((st) => (
          <div key={st.slug} className="panel">
            <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>{pick(st.name_en, st.name_te)}</h3>
            <ul className="tw-days">
              {st.days.map((d) => {
                const look = weatherLook(d.symbol);
                return (
                  <li key={d.date}>
                    <span className="small muted">{dayLabel(d.date, locale, t("wx.today"))}</span>
                    <span aria-hidden="true" style={{ fontSize: "1.5rem" }}>{look.icon}</span>
                    <strong>{d.max_c}°</strong> <span className="small muted">{d.min_c}°</span>
                    {d.rain_mm > 0 && <span className="small">{d.rain_mm} mm</span>}
                    <span className="sr-only">{t(look.key)}</span>
                  </li>
                );
              })}
            </ul>
            {st.warnings.map((w) => (
              <p key={w.date + w.kind} role="note" className="notice small" style={{ margin: "8px 0 0" }}>
                {w.kind === "heavy_rain" ? "🌧️" : "🥵"} {dayLabel(w.date, locale, t("wx.today"))}: {L(w.title)}. {L(w.tips)}
              </p>
            ))}
          </div>
        ))}
      </div>
      <p className="small muted">{say("A forecast, which can change.", "వాతావరణ అంచనా, మారవచ్చు.", "ಮುನ್ಸೂಚನೆ, ಬದಲಾಗಬಹುದು.")} {q.data?.attribution}</p>
    </section>
  );
}
