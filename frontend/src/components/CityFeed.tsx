import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { formatShow } from "../util";

type Bus = { route: string; at: string; towards: string; wait: number };
type Alert = { type: string; place: string; url: string; end: number };
type Feed = { available: boolean; checked: number; updated: number | null; stop?: string;
  predictions?: Bus[]; scheduled?: Bus[]; alerts?: Alert[] };

export function CityFeed({ stop }: { stop: string }) {
  const [open, toggle] = useState(false);
  const { lang, locale } = useLang();
  const tr = (en: string, kn: string) => lang === "kn" ? kn : en;
  const kinds: Record<string, string> = {
    works: tr("Road works", "ರಸ್ತೆ ಕಾಮಗಾರಿ"), congestion: tr("Congestion", "ಸಂಚಾರ ದಟ್ಟಣೆ"),
    closure: tr("Closure", "ರಸ್ತೆ ಮುಚ್ಚಲಾಗಿದೆ"), diversion: tr("Diversion", "ಮಾರ್ಗ ಬದಲಾವಣೆ"),
    breakdown: tr("Breakdown", "ವಾಹನ ದೋಷ"), accident: tr("Accident", "ಅಪಘಾತ"), event: tr("Event", "ಕಾರ್ಯಕ್ರಮ"),
    waterlogging: tr("Waterlogging", "ನೀರು ನಿಂತಿದೆ"), tree_fall: tr("Fallen tree", "ಮರ ಬಿದ್ದಿದೆ"),
  };
  const traffic = stop === "traffic";
  const [now, tick] = useState(() => Date.now());
  const q = useQuery({
    queryKey: ["bengaluru-transit", stop],
    queryFn: () => request<Feed>("/city-transit/" + encodeURIComponent(stop)),
    enabled: open && !!stop, retry: false, staleTime: 55_000, refetchInterval: open ? 65_000 : false,
  });
  useEffect(() => {
    if (!open) return;
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [open, stop]);
  if (!stop) return null;
  const data = q.data;
  const expired = data && now - data.checked * 1000 > 120_000;
  const age = data?.updated ? now / 1000 - data.updated : Infinity;
  const alerts = data?.alerts?.filter(a => !a.end || a.end * 1000 > now);
  const predictions = age < 120 ? data?.predictions : [];
  const label = traffic ? tr("Bengaluru traffic alerts", "ಬೆಂಗಳೂರು ಸಂಚಾರ ಸೂಚನೆಗಳು") : tr("Bus arrivals at origin", "ಆರಂಭದ ಸ್ಥಳದ ಬಸ್‌ಗಳು");
  const list = (rows: Bus[] | undefined, title: string) => {
    const elapsed = data ? Math.max(0, Math.floor(now / 60000) - Math.floor(data.checked / 60)) : 0;
    const upcoming = rows?.filter(b => b.wait >= elapsed);
    if (!upcoming?.length) return null;
    return <div className="mt-3"><strong>{title}</strong>
      <ul className="m-0 list-none p-0">{upcoming.map((b, i) =>
        <li key={i} className="flex items-baseline gap-3 border-b border-clay py-2">
          <span className="rounded-lg bg-leaf-50 px-2 py-1 text-sm font-bold text-leaf-900">{b.route}</span>
          <span className="min-w-0 flex-1 text-sm">{b.towards}</span>
          <strong className="tabular-nums">{b.at}</strong>
        </li>)}</ul></div>;
  };
  const live = list(predictions, tr("Predicted arrivals · IST", "ಅಂದಾಜು ಆಗಮನ · IST"));
  const schedule = list(data?.scheduled, tr("Weekday timetable · IST", "ವಾರದ ದಿನಗಳ ವೇಳಾಪಟ್ಟಿ · IST"));
  return <section className="mt-4 rounded-2xl border border-clay bg-white p-4" aria-label={label}>
    <button type="button" aria-expanded={open} onClick={() => toggle(!open)}
      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-0 bg-leaf-50 px-3 py-2 text-left text-base font-bold text-leaf-900">
      <span>{traffic ? "🚦" : "🚌"} {label}</span><span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    {open && <div className="mt-3">
      {q.isLoading ? <p role="status">{tr("Checking updates…", "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…")}</p> :
        q.isError || !data?.available || expired || (traffic && age > 900) ?
        <p role="status">{tr("Updates unavailable. Check the operator or try again shortly.", "ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.")}</p> :
        <>
          {traffic ? <>
            <p className="small">{tr("City-wide · Up to 10 recent advisories", "ನಗರದಾದ್ಯಂತ · ಇತ್ತೀಚಿನ 10 ಸೂಚನೆಗಳು")}</p>
            {alerts?.length ? alerts.map((a, i) => <article className="border-t border-clay py-3" key={i}>
              <strong className="block mb-1">{a.place}</strong>
              <span className="mr-3 inline-block rounded-lg bg-sand px-2 py-1 text-sm">{kinds[a.type] ?? tr("Advisory", "ಸೂಚನೆ")}</span>
              {a.url && <a href={a.url} rel="noreferrer" target="_blank">{tr("Original advisory", "ಮೂಲ ಸೂಚನೆ")} ↗</a>}
            </article>) : <p>{tr("No current reports in this feed.", "ಪ್ರಸ್ತುತ ವರದಿಗಳಿಲ್ಲ.")}</p>}
          </> : <>
            <p className="m-0 font-semibold">{data.stop}</p>
            <p className="small my-1">{tr("All directions at this stop. Check the destination before boarding.", "ಈ ನಿಲ್ದಾಣದ ಎಲ್ಲಾ ದಿಕ್ಕುಗಳು. ಹತ್ತುವ ಮೊದಲು ಗಮ್ಯಸ್ಥಾನ ಪರಿಶೀಲಿಸಿ.")}</p>
            {live ?? <p>{tr("No fresh predictions for this stop.", "ಹೊಸ ಅಂದಾಜುಗಳು ಲಭ್ಯವಿಲ್ಲ.")}</p>}
            {schedule && <details className="mt-3"><summary className="cursor-pointer">{tr("See weekday schedule", "ವಾರದ ದಿನಗಳ ವೇಳಾಪಟ್ಟಿ")}</summary>
              {schedule}<p className="small">{tr("Sunday and holiday services may differ.", "ಭಾನುವಾರ ಮತ್ತು ರಜಾದಿನಗಳಲ್ಲಿ ಸಮಯ ಬದಲಾಗಬಹುದು.")}</p></details>}
          </>}
          <p className="small muted mt-3">{tr("Checked", "ಪರಿಶೀಲನೆ")} · {formatShow(new Date(data.checked * 1000).toISOString(), locale)}</p>
        </>}
      <p className="small mb-0">{traffic ? "Bengaluru Traffic Police" : "BMTC"} · <a href="https://reclaimchennai.city/">Reclaim City</a>
        {!traffic && <> · <a href="https://github.com/reclaimchennai/India_GTFS">GTFS</a></>}</p>
    </div>}
  </section>;
}
