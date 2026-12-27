import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request, type EventOccurrence } from "../../api";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useSay } from "../PhotoContest";
import { roadKm } from "../trip/my/plan";
import type { ApiPlace } from "../trip/my/spots";
import { daysBetween } from "./days";

/* Parts shared by the festival pages (Shivaratri, Ugadi). */

/** The nearest temples from our lists, with the road distance estimated from this town. `only`: which ones. */
export function FestivalTemples({ title, note, only }: { title: string; note: string; only?: string[] }) {
  const { town } = useOoru();
  const say = useSay();
  const q = useQuery({ queryKey: ["trip-places"], queryFn: () => request<ApiPlace[] | { places: ApiPlace[] }>("/trip-places") });
  const all = Array.isArray(q.data) ? q.data : q.data?.places ?? [];
  const here = town.latitude != null && town.longitude != null ? [town.latitude, town.longitude] as [number, number] : null;
  const list = all.filter((p) => (only ? only.includes(p.slug) : p.kind === "temples")).map((p) => ({ p, km: here && p.latitude !== null && p.longitude !== null ? Math.round(roadKm(here, [p.latitude, p.longitude])) : null }))
    .filter(({ km }) => only || km === null || km <= 200)
    .sort((a, b) => (a.km ?? 9999) - (b.km ?? 9999)).slice(0, 4);
  if (!list.length) return null;
  return (
    <section>
      <h2>🛕 {title}</h2>
      <ul className="sh-temples">{list.map(({ p, km }) => (
        <li key={p.slug}>
          <strong>{say(p.name, p.te ?? p.name, p.kn ?? p.name)}</strong>
          {km !== null && <span>{say(`About ${km} km from ${town.name_en}`, `${town.name_te} నుంచి సుమారు ${km} కి.మీ.`, `ದೂರ ಸುಮಾರು ${km} ಕಿ.ಮೀ.`)}</span>}
          <div className="btn-row"><a className="btn btn-small btn-secondary" href={p.page}>{say("Details", "వివరాలు", "ವಿವರಗಳು")}</a>
            <Link className="btn btn-small" to={`/trips/my?add=${p.slug}`}>＋ {say("Add to my trip", "నా యాత్రకు కలపండి", "ನನ್ನ ಪ್ರವಾಸಕ್ಕೆ ಸೇರಿಸಿ")}</Link></div>
        </li>))}</ul>
      <p className="small muted">{note}</p>
    </section>
  );
}

/** Events residents sent for the days around the festival; when there are none, an invitation to send one. */
export function FestivalEvents({ day, name, ask }: { day: string; name: string; ask: string }) {
  const { town } = useOoru();
  const say = useSay();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["events", name], queryFn: () => request<EventOccurrence[]>("/events", { params: { days: 120 } }) });
  const on = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
  const list = (q.data ?? []).filter((e) => !e.weekly && Math.abs(daysBetween(on(e.starts_at), day)) <= 5);
  return (
    <section>
      <h2>📅 {say(`Programmes in ${town.name_en}`, `${town.name_te}లో కార్యక్రమాలు`, `${town.name_te} ಕಾರ್ಯಕ್ರಮಗಳು`)}</h2>
      {list.length > 0 && <ul className="sk-events">{list.map((e) => <li key={`${e.id}-${e.starts_at}`}><strong>{pick(e.title_en, e.title_te ?? e.title_en)}</strong>
        <span>{new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata", ...(e.all_day ? {} : { hour: "numeric", minute: "2-digit" }) }).format(new Date(e.starts_at))}{e.venue ? ` · ${e.venue}` : ""}</span></li>)}</ul>}
      {q.data && !list.length && <p>{ask}</p>}
      <p><Link className="btn btn-quiet" to="/events/submit">{say("Tell us about an event", "కార్యక్రమం వివరాలు పంపండి", "ಕಾರ್ಯಕ್ರಮದ ವಿವರ ಕಳುಹಿಸಿ")}</Link></p>
    </section>
  );
}
