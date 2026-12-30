import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { formatDate, formatShow, todayIST, useTitle } from "../util";
import { useSections } from "../sections";
import { ShareButton } from "./Share";
import { journey } from "./metroJourney";
import { MetroShortcuts, useMetroShortcuts } from "./MetroShortcuts";
import data from "./metroFares.json";

type Alert = { en: string | null; kn: string | null; url: string; end: number };
type Bulletin = { available: boolean; updated: number; alerts: Alert[] };
const colours: Record<string, string> = { purple: "#782790", green: "#12794b", yellow: "#e3b100", pink: "#d02671" };
const lineNames: Record<string, string> = {purple:"ನೇರಳೆ",green:"ಹಸಿರು",yellow:"ಹಳದಿ",pink:"ಗುಲಾಬಿ"};
const stations = new Map(data.stations.map(s => [s.id, s]));

function Directions({ from, to, kn }: { from: string; to: string; kn: boolean }) {
  const legs = journey(data.lines, from, to);
  if (!legs.length) return null;
  const name = (id: string) => stations.get(id)?.[kn ? "kn" : "en"];
  const count = legs.reduce((n, leg) => n + leg.stops.length - 1, 0);
  const changes = legs.length - 1;
  const distance = (n: number) => kn ? `${n} ನಿಲ್ದಾಣಗಳು` : `${n} ${n === 1 ? "stop" : "stops"}`;
  const summary = changes === 0 ? (kn ? "ನೇರ ಪ್ರಯಾಣ" : "Direct") :
    kn ? `${changes} ಬದಲಾವಣೆ` : `${changes} ${changes === 1 ? "change" : "changes"}`;
  return <section id="metro-directions" className="mt-4 rounded-2xl border border-clay bg-white p-5" aria-labelledby="steps-title">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="m-0 text-lg" id="steps-title">{kn ? "ಪ್ರಯಾಣದ ವಿವರ" : "Journey guide"}</h2>
      <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-900">
        {distance(count)} · {summary}</span>
    </div>
    <ol className="m-0 list-none p-0">
      {legs.map(({ line, towards, stops }, i) => <li key={line} data-testid="metro-leg"
        className="relative ml-2 border-l-4 pb-4 pl-5" style={{borderColor:colours[line]}}>
        <span className="absolute -left-2.5 top-1 size-4 rounded-full border-[3px] bg-white" style={{borderColor:colours[line]}} />
        <strong>{i === 0 ? name(from) : kn ? `${name(stops[0])} ಇಲ್ಲಿ ಬದಲಿಸಿ` : `Change at ${name(stops[0])}`}</strong>
        <div className="mt-1 text-sm">
          <b className="capitalize">{kn ? lineNames[line] + " ಮಾರ್ಗ" : line + " line"}</b>
          {" · "}{kn ? `${name(towards)} ಕಡೆಗೆ` : `Towards ${name(towards)}`}
        </div>
        {stops.length === 2 ? <div className="text-sm">{distance(1)}</div> :
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer font-semibold text-emerald-800">{distance(stops.length - 1)} → {name(stops[stops.length - 1])}</summary>
            <ol className="mt-2 list-decimal pl-6">{stops.slice(1).map(s => <li key={s}>{name(s)}</li>)}</ol>
          </details>}
      </li>)}
      <li className="relative ml-2 pl-6 font-bold">
        <span className="absolute -left-1.5 top-0 size-4 rounded-full bg-emerald-950" />
        {kn ? `${name(to)} ಇಲ್ಲಿ ಇಳಿಯಿರಿ` : `Get off at ${name(to)}`}
      </li>
    </ol>
  </section>;
}


function Updates() {
  const { lang, locale } = useLang();
  const kn = lang === "kn";
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const q = useQuery({ queryKey: ["bengaluru-transit", "metro"], queryFn: () => request<Bulletin>("/city-transit/metro"),
    staleTime: 300_000, refetchInterval: 310_000, retry: false });
  const fresh = q.data?.available && !q.isError && now / 1000 - q.data.updated < 3600;
  const alerts = fresh ? q.data?.alerts.filter(a => !a.end || a.end * 1000 > now) : [];
  return <section className="mt-4 rounded-2xl border border-clay bg-white p-5" aria-labelledby="service-title">
    <h2 id="service-title" className="mb-2 text-lg">{kn ? "ಮೆಟ್ರೋ ಪ್ರಕಟಣೆಗಳು" : "Metro service notices"}</h2>
    {q.isPending ? <p role="status">{kn ? "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…" : "Checking notices…"}</p> :
      !fresh ? <p>{kn ? "ಪ್ರಕಟಣೆಗಳು ಲಭ್ಯವಿಲ್ಲ. ಬಿಎಂಆರ್‌ಸಿಎಲ್ ನೋಡಿ." : "Updates unavailable. Please check BMRCL."}</p> :
      alerts?.length ? alerts.map(a => <a className="block py-1" key={a.url} href={a.url} target="_blank" rel="noreferrer">
        {(kn ? a.kn : a.en) || a.en || a.kn} ↗</a>) :
      <p>{kn ? "ಈಗ ಈ ಪಟ್ಟಿಯಲ್ಲಿ ಪ್ರಕಟಣೆಗಳಿಲ್ಲ." : "No active notices in this feed."}</p>}
    <div className="small muted">BMRCL · <a href="https://metro.reclaim.city/">India Metro</a>
      {fresh && q.data && " · " + formatShow(new Date(q.data.updated * 1000).toISOString(), locale)}</div>
  </section>;
}

export default function MetroFares() {
  const { lang, locale } = useLang();
  const kn = lang === "kn";
  const tr = (en: string, local: string) => kn ? local : en;
  useTitle(tr("Namma Metro fares", "ನಮ್ಮ ಮೆಟ್ರೋ ದರಗಳು"));
  const { has } = useSections();
  // Keep controlled inputs synchronous while the router transitions to the shareable URL.
  const [url, setParams] = useSearchParams();
  const [params, setForm] = useState(url);
  useEffect(() => {
    const restore = () => setForm(new URLSearchParams(window.location.search));
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const from = params.get("origin") ?? "majestic";
  const to = params.get("destination") ?? "whitefield";
  const count = /^[1-6]$/.test(params.get("riders") ?? "") ? Number(params.get("riders")) : 1;
  const back = params.get("return") === "1";
  const query = {mode:"metro", lang, origin:from, destination:to, riders:String(count), return:back ? "1" : "0"};
  const shortcuts = useMetroShortcuts();
  const change = (values: Record<string,string>) => {
    const next = new URLSearchParams({...query, ...values});
    if (valid && ("origin" in values || "destination" in values)) {
      shortcuts.record({origin:values.origin ?? from, destination:values.destination ?? to});
    }
    setForm(next);
    setParams(next, {replace:true, preventScrollReset:true});
  };
  const a = data.stations.find(s => s.id === from);
  const index = data.stations.findIndex(s => s.id === to);
  const b = data.stations[index];
  const name = (s: typeof a) => s ? (kn ? s.kn : s.en) : "";
  const cost = a?.fares[index];
  const valid = data.start <= todayIST() && todayIST() <= data.end;
  const total = cost && valid ? cost * count * (back ? 2 : 1) : null;
  const breakdown = kn
    ? `₹${cost} × ${count} ಜನ × ${back ? 2 : 1} ಪ್ರಯಾಣ`
    : `₹${cost} × ${count} ${count === 1 ? "passenger" : "passengers"} × ${back ? "2 trips" : "1 trip"}`;
  const path = "/buses?" + new URLSearchParams(query);
  const picker = (start: boolean) => {
    const station = start ? a : b;
    return <div className="min-w-0 flex-1">
      <label className="mb-1 block text-sm font-bold" htmlFor={start ? "metro-from" : "metro-to"}>
        {start ? tr("From station", "ಪ್ರಾರಂಭದ ನಿಲ್ದಾಣ") : tr("To station", "ತಲುಪುವ ನಿಲ್ದಾಣ")}</label>
      <select className="w-full" id={start ? "metro-from" : "metro-to"} value={station?.id ?? ""}
        onChange={e => change({[start ? "origin" : "destination"]:e.target.value})}>
        <option disabled value="">{tr("Choose a station", "ನಿಲ್ದಾಣ ಆಯ್ಕೆಮಾಡಿ")}</option>
        {data.stations.map(s => <option key={s.id} value={s.id}>{name(s)}</option>)}
      </select>
      <div className="mt-1 flex flex-wrap gap-3 text-sm">{station?.lines.map(line =>
        <span key={line} className="flex items-center gap-1 capitalize">
          <span className="size-2.5 rounded-full" style={{backgroundColor:colours[line]}} />
          {kn ? lineNames[line] : line} {tr("line","ಮಾರ್ಗ")}</span>)}</div>
    </div>;
  };
  return <div className="wrap py-5" style={{maxWidth:850}}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="m-0 text-2xl">{tr("Namma Metro fares", "ನಮ್ಮ ಮೆಟ್ರೋ ದರಗಳು")}</h1>
      <Link to="/buses">{tr("BMTC buses","ಬಿಎಂಟಿಸಿ ಬಸ್")} →</Link>
    </div>
    <MetroShortcuts model={shortcuts} current={total ? {origin:from, destination:to} : null} choose={change} kn={kn} />
    <section className="rounded-3xl border border-clay bg-white p-4 shadow-card sm:p-6">
      <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
        {picker(true)}
        <button className="btn btn-quiet btn-small justify-self-end sm:justify-self-center" onClick={() => change({origin:to,destination:from})}>
          ⇄ {tr("Swap","ಬದಲಿಸಿ")}</button>
        {picker(false)}
      </div>
      <div className="my-4 flex flex-wrap items-center gap-5 border-t border-clay pt-4">
        <label className="flex items-center gap-3">{tr("Passengers","ಪ್ರಯಾಣಿಕರು")}
          <select id="metro-riders" className="!w-auto" value={count} onChange={e => change({riders:e.target.value})}>
            {[1,2,3,4,5,6].map(n => <option key={n}>{n}</option>)}
          </select></label>
        <label className="flex items-center gap-2"><input type="checkbox" id="metro-return" checked={back}
          onChange={e => change({return:e.target.checked ? "1" : "0"})}/>{tr("Return trip","ಹೋಗಿ ಬರುವ ಪ್ರಯಾಣ")}</label>
      </div>
      <div aria-live="polite" className="rounded-2xl bg-leaf-900 p-5 text-white" data-testid="metro-result">
        {total ? <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{tr("Estimated total","ಅಂದಾಜು ಮೊತ್ತ")}</strong>
            <output className="text-4xl font-bold">₹{total}</output>
          </div>
          <div>{breakdown}</div>
          <div className="mt-2 text-sm">{tr("Standard fare before discounts","ರಿಯಾಯಿತಿಗೆ ಮುಂಚಿನ ದರ")} · {formatDate(data.start, locale)}</div>
        </> : <strong>{!valid ? tr("Fare data needs updating. Check BMRCL.","ದರಗಳಿಗಾಗಿ ಬಿಎಂಆರ್‌ಸಿಎಲ್ ನೋಡಿ.") :
          tr("Choose two different stations.","ಎರಡು ಬೇರೆ ನಿಲ್ದಾಣಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ.")}</strong>}
      </div>
      <p className="my-3 text-sm">{tr("Confirm the fare before buying a ticket.","ಟಿಕೆಟ್ ಖರೀದಿಸುವ ಮೊದಲು ದರ ಪರಿಶೀಲಿಸಿ.")}{" "}
        <a href="https://english.bmrc.co.in/" target="_blank" rel="noreferrer">BMRCL ↗</a></p>
      {total && <ShareButton path={path} text={`${name(a)} → ${name(b)} · ${tr("Estimated total","ಅಂದಾಜು ಮೊತ್ತ")} ₹${total} (${breakdown})`} />}
    </section>
    {total && <Directions key={from + ":" + to} from={from} to={to} kn={kn} />}
    <Updates />
    <div className="my-4 flex flex-wrap gap-4">
      <a href="https://english.bmrc.co.in/schematic-route-map/">{tr("Official network map","ಅಧಿಕೃತ ಮಾರ್ಗ ನಕ್ಷೆ")} ↗</a>
      <Link to="/metro">{has("/metro") ? tr("Plan a route","ಮಾರ್ಗ ಹುಡುಕಿ") : tr("What is near each station","ಪ್ರತಿ ನಿಲ್ದಾಣದ ಬಳಿ ಏನಿದೆ")}</Link>
    </div>
    <p className="small muted"><a href={data.source}>India Metro GTFS</a> · {data.attribution} · <a href={data.license}>ODbL</a>
      {" · "}<a download="bengaluru-metro-fares.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(data))}>JSON</a></p>
  </div>;
}
