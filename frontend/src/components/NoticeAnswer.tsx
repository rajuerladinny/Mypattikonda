import { useQuery } from "@tanstack/react-query";
import { useLang } from "../i18n";
import { api } from "../api";
import { formatShow } from "../util";
import { areaName, useAreas, useMyArea } from "./AreaBar";
import { sources } from "./cityGuide";

const services = { power: "BESCOM", water: "BWSSB", road: "Traffic Police" };
const dayInIndia = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (time: number) => {
  const parts = dayInIndia.formatToParts(time);
  return ["year", "month", "day"].map(k => parts.find(p => p.type === k)?.value).join("-");
};

export function NoticeAnswer({ question, kind }: { question: string; kind: keyof typeof services }) {
  const { lang, locale } = useLang();
  const [area] = useMyArea();
  const areas = useAreas();
  const tr = (en: string, kn: string) => lang === "kn" ? kn : en;
  const normalize = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\s-]+/g, "");
  const query = normalize(question);
  const named = areas.filter(a => [a.name_en, a.name_te, a.slug].some(s => s && query.includes(normalize(s))));
  const place = named[0] ?? areas.find(a => a.slug === area);
  const { data, isError, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["notices"], queryFn: api.notices, staleTime: 60_000,
  });
  if (named.length > 1) return <p role="status">{tr("Ask about one area at a time.", "ಒಂದು ಪ್ರದೇಶದ ಬಗ್ಗೆ ಕೇಳಿ.")}</p>;
  const tomorrow = /tomorrow|ನಾಳೆ|రేపు|कल/.test(query);
  const today = /today|ಇಂದು|ఇవాళ|నేడు|आज/.test(query);
  const now = Date.now();
  const selected = tomorrow ? day(now + 86400000) : today ? day(now) : null;
  const notices = [...(data?.current ?? []), ...(data?.upcoming ?? [])].filter(n => {
    if (n.kind !== kind || (place && n.town && n.town.slug !== place.slug)) return false;
    const start = Date.parse(n.starts_at);
    const end = n.ends_at ? Date.parse(n.ends_at) : Infinity;
    if (end <= now) return false;
    return !selected || (day(start) <= selected && (!n.ends_at || day(end - 1) >= selected));
  });
  const when = tomorrow ? tr("Tomorrow", "ನಾಳೆ") : today ? tr("Today", "ಇಂದು") : tr("Current and upcoming", "ಪ್ರಸ್ತುತ ಮತ್ತು ಮುಂದಿನ");
  return <section className="rounded-2xl border border-clay bg-sand p-4 mb-3" data-testid="notice-answer">
    <strong>{place ? areaName(place, lang) : tr("All Bengaluru", "ಬೆಂಗಳೂರು")} · {when}</strong>
    {isError ? <p role="alert">{tr("Could not refresh notices.", "ಸೂಚನೆಗಳು ಲಭ್ಯವಿಲ್ಲ")}</p> :
      !data ? <p>{tr("Checking notices…", "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…")}</p> :
      notices.length === 0 ? <p className="my-2">{tr("No matching notices have been posted. Check with the provider for the latest status.",
        "ಹೊಂದುವ ಸೂಚನೆಗಳು ಪ್ರಕಟವಾಗಿಲ್ಲ. ಇತ್ತೀಚಿನ ಮಾಹಿತಿಗೆ ಸೇವಾ ಸಂಸ್ಥೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ.")}</p> :
      notices.slice(0, 3).map(n => <div key={n.id} className="my-2 border-t border-clay pt-2">
        <strong>{lang === "kn" && n.title_te ? n.title_te : n.title_en}</strong>
        <div className="small">{n.town ? areaName(n.town, lang) : n.area || tr("City-wide", "ನಗರದಾದ್ಯಂತ")} · {formatShow(n.starts_at, locale)}
          {n.ends_at && " – " + formatShow(n.ends_at, locale)}</div>
        {n.source && <div className="small">{tr("Source", "ಮೂಲ")} · {n.source}</div>}
      </div>)}
    {data && !isError && <p className="small muted mb-2">{tr("Last checked", "ಕೊನೆಯ ಪರಿಶೀಲನೆ")} · {formatShow(new Date(dataUpdatedAt).toISOString(), locale)}</p>}
    <div className="btn-row"><a href={sources[kind]}>{services[kind]} ↗</a>
      <button className="btn btn-secondary btn-small" disabled={isFetching} onClick={() => void refetch()}>{tr("Refresh", "ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ")}</button>
    </div>
  </section>;
}
