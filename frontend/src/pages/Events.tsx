import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type EventOccurrence } from "../api";
import { useLang, type Key } from "../i18n";
import { formatTime } from "../i18n";
import { useTitle } from "../util";
import { ShareButton } from "../components/Share";
import { SankrantiLink } from "../components/SeasonLink";
import { StoryButton } from "../components/StoryCard";
import { AreaBar, useMyArea } from "../components/AreaBar";
import { TownChip } from "../components/TownSelect";

const TZ = "Asia/Kolkata";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));

export function EventRow({ e }: { e: EventOccurrence }) {
  const { t, pick, lang, locale } = useLang();
  const time = e.all_day ? t("evt.allDay")
    : formatTime(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(e.starts_at)), lang);
  const last = !e.weekly && e.ends_at && dayKey(e.ends_at) > dayKey(e.starts_at) ? e.ends_at : null;
  const day = (iso: string) => new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
  return (
    <li className="event-row">
      <div className="event-time">{time}</div>
      <div>
        <p className="notice-kind">{t(`evt.k.${e.kind}` as Key)}{e.weekly && <> · {t("evt.weekly")}</>} <TownChip town={e.area} /></p>
        <strong>{pick(e.title_en, e.title_te)}</strong>
        {last && <p className="small" style={{ margin: "2px 0 0" }}>🗓️ {day(e.starts_at)} – {day(last)}</p>}
        {(e.venue || e.place_path) && (
          <p className="small muted" style={{ margin: "2px 0 0" }}>
            📍 {e.place_path ? <Link to={e.place_path}>{e.venue ?? e.place_slug}</Link> : e.venue}
          </p>
        )}
        {pick(e.description_en ?? "", e.description_te) && <p style={{ margin: "4px 0 0" }}>{pick(e.description_en ?? "", e.description_te)}</p>}
        {e.source_url && <p className="small" style={{ margin: "4px 0 0" }}><a href={e.source_url} target="_blank" rel="noopener noreferrer">{lang === "te" ? "నిర్వాహకుల పేజీ" : lang === "kn" ? "ಆಯೋಜಕರ ಪುಟ" : "Organiser’s page"} ↗</a></p>}
        <div className="post-actions"><ShareButton text={`🎉 ${pick(e.title_en, e.title_te)} · ${time}${e.venue ? ` · ${e.venue}` : ""}`} path="/events" />
          <StoryButton small file={`event-${e.id}-${dayKey(e.starts_at)}`} make={() => ({
            eyebrow: `🎉 ${t(`evt.k.${e.kind}` as Key)}`, title: pick(e.title_en, e.title_te),
            big: new Intl.DateTimeFormat(lang === "te" ? "te-IN" : lang === "kn" ? "kn-IN" : "en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(e.starts_at)),
            lines: [time, e.venue ? `📍 ${e.venue}` : ""].filter(Boolean), path: "/events" })} /></div>
      </div>
    </li>
  );
}

export function Events() {
  const { t, locale, lang } = useLang();
  useTitle(t("evt.title"));
  const [area] = useMyArea();
  const q = useQuery({ queryKey: ["events", 60, area], queryFn: () => api.events(60, area) });
  const today = dayKey(new Date().toISOString());
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000).toISOString());
  const groups = new Map<string, EventOccurrence[]>();
  // One that began earlier and is still on belongs to today, not to a day gone by.
  q.data?.forEach((e) => { const d = dayKey(e.starts_at) < today ? today : dayKey(e.starts_at); groups.set(d, [...(groups.get(d) ?? []), e]); });
  const label = (d: string) => d === today ? t("evt.today") : d === tomorrow ? t("evt.tomorrow")
    : new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(new Date(`${d}T12:00:00+05:30`));
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("evt.title")}</nav>
      <h1>{t("evt.title")}</h1>
      <p>{t("evt.intro")}</p>
      <div className="btn-row mb-4">
        <Link className="btn btn-secondary" to="/alerts?topic=event_eve">
          {lang==="te"?"రేపటి కార్యక్రమాల కోసం సాయంత్రం అలర్ట్‌లు":lang==="kn"?"ನಾಳೆಯ ಕಾರ್ಯಕ್ರಮಗಳಿಗೆ ಸಂಜೆ ಸೂಚನೆಗಳು":"Evening reminders for tomorrow’s events"}</Link>
        <Link className="btn btn-quiet" to="/this-week">{t("nav.thisWeek")}</Link>
      </div>
      <div className="mb-4 max-w-md"><SankrantiLink on="events" /></div>
      <AreaBar share="/events" />
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{t("evt.none")}</p>}
      {[...groups.entries()].map(([d, list]) => (
        <section key={d} className="event-day" aria-labelledby={`d-${d}`}>
          <h2 id={`d-${d}`}>{label(d)}</h2>
          <ul className="event-list">{list.map((e) => <EventRow key={`${e.id}-${e.starts_at}`} e={e} />)}</ul>
        </section>
      ))}
      <p style={{ marginTop: 32 }}><Link className="btn btn-secondary" to="/events/submit">{t("evs.title")}</Link></p>
    </div>
  );
}
