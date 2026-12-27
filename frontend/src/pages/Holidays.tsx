import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { ShareButton } from "../components/Share";
import { SankrantiLink, TripsLink } from "../components/SeasonLink";

/* Holidays and festivals for the year in this town's state: from the state government's holiday order
   and RBI's bank holiday list, entered and checked by editors. Each day shows its source. */

export interface Holiday { id: number; day: string; name_en: string; name_te: string | null; kind: "public" | "optional" | "bank" | "festival"; source: string }
type T3 = [string, string, string];

const KIND: Record<Holiday["kind"], { icon: string; label: T3 }> = {
  public: { icon: "🏛️", label: ["Government holiday", "ప్రభుత్వ సెలవు", "ಸರ್ಕಾರಿ ರಜೆ"] },
  optional: { icon: "📝", label: ["Optional holiday", "ఐచ్ఛిక సెలవు", "ಐಚ್ಛಿಕ ರಜೆ"] },
  bank: { icon: "🏦", label: ["Bank holiday", "బ్యాంకు సెలవు", "ಬ್ಯಾಂಕ್ ರಜೆ"] },
  festival: { icon: "🪔", label: ["Festival", "పండుగ", "ಹಬ್ಬ"] },
};
const L: Record<string, T3> = {
  title: ["Holidays and festivals", "సెలవులు, పండుగలు", "ರಜಾದಿನಗಳು, ಹಬ್ಬಗಳು"],
  next: ["Next holiday", "తదుపరి సెలవు", "ಮುಂದಿನ ರಜೆ"],
  today: ["Today", "ఈరోజు", "ಇಂದು"], tomorrow: ["Tomorrow", "రేపు", "ನಾಳೆ"],
  inDays: ["in {n} days", "{n} రోజుల్లో", "{n} ದಿನಗಳಲ್ಲಿ"],
  none: ["This year's list hasn't been added yet. Editors add it from the government holiday order.", "ఈ ఏడాది జాబితా ఇంకా చేర్చలేదు. ఎడిటర్లు ప్రభుత్వ జీవో నుండి చేరుస్తారు.", "ಈ ವರ್ಷದ ಪಟ್ಟಿ ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ. ಸಂಪಾದಕರು ಸರ್ಕಾರಿ ಆದೇಶದಿಂದ ಸೇರಿಸುತ್ತಾರೆ."],
  note: ["From the state government's holiday order and RBI's bank holiday list. Schools and offices may announce changes; check with them.", "రాష్ట్ర ప్రభుత్వ సెలవుల జీవో, RBI బ్యాంకు సెలవుల జాబితా నుండి. పాఠశాలలు, కార్యాలయాలు మార్పులు ప్రకటించవచ్చు; వారిని అడగండి.", "ರಾಜ್ಯ ಸರ್ಕಾರದ ರಜಾದಿನಗಳ ಆದೇಶ ಮತ್ತು RBI ಬ್ಯಾಂಕ್ ರಜಾದಿನಗಳ ಪಟ್ಟಿಯಿಂದ. ಶಾಲೆಗಳು, ಕಚೇರಿಗಳು ಬದಲಾವಣೆ ಪ್ರಕಟಿಸಬಹುದು; ಅವರನ್ನು ಕೇಳಿ."],
  source: ["Source", "మూలం", "ಮೂಲ"],
};

export function Holidays() {
  const { lang, locale, t } = useLang();
  const { town } = useOoru();
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  const tr = (k: string) => L[k][i];
  const [params, setParams] = useSearchParams();
  const thisYear = new Date().getFullYear();
  const year = Number(params.get("year")) || thisYear;
  const townName = lang === "en" ? town.name_en : town.name_te || town.name_en;
  useTitle(`${tr("title")} ${year} · ${townName}`);
  const q = useQuery({ queryKey: ["holidays", year], queryFn: () => request<{ year: number; items: Holiday[]; next: Holiday | null; next_in_days: number | null }>("/holidays", { params: { year } }) });
  const name = (h: Holiday) => (lang === "en" ? h.name_en : h.name_te || h.name_en);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...o, timeZone: "Asia/Kolkata" }).format(new Date(`${d}T12:00:00+05:30`));
  const when = (n: number) => (n === 0 ? tr("today") : n === 1 ? tr("tomorrow") : tr("inDays").replace("{n}", String(n)));
  const months = new Map<string, Holiday[]>();
  q.data?.items.forEach((h) => months.set(h.day.slice(0, 7), [...(months.get(h.day.slice(0, 7)) ?? []), h]));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const nx = q.data?.next;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {tr("title")}</nav>
      <h1>{tr("title")} {year} · {townName}</h1>
      {nx && q.data?.next_in_days != null && year === thisYear && (
        <section className="panel" style={{ borderColor: "var(--color-turmeric-400, #f2b632)" }} aria-labelledby="hol-next">
          <p id="hol-next" className="small muted m-0">{tr("next")}</p>
          <p className="m-0 text-2xl font-bold">{KIND[nx.kind].icon} {name(nx)}</p>
          <p className="m-0">{fmt(nx.day, { weekday: "long", day: "numeric", month: "long" })} · <strong>{when(q.data.next_in_days)}</strong></p>
          <div className="post-actions"><ShareButton text={`${KIND[nx.kind].icon} ${tr("next")}: ${name(nx)} · ${fmt(nx.day, { weekday: "long", day: "numeric", month: "long" })}`} path="/holidays" card="holidays" /></div>
        </section>
      )}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2"><SankrantiLink on="holidays" /><TripsLink on="holidays" /></div>
      <div className="btn-row" style={{ margin: "16px 0" }}>
        {[thisYear, thisYear + 1].map((y) => (
          <button key={y} type="button" className={`chip${y === year ? " chip-on" : ""}`} aria-pressed={y === year}
            onClick={() => setParams(y === thisYear ? {} : { year: String(y) }, { replace: true })}>{y}</button>))}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.items.length === 0 && <p className="panel panel-mist">{tr("none")}</p>}
      {[...months.entries()].map(([m, list]) => (
        <section key={m} aria-labelledby={`m-${m}`}>
          <h2 id={`m-${m}`}>{fmt(`${m}-15`, { month: "long", year: "numeric" })}</h2>
          <ul className="m-0 grid list-none gap-2 p-0">{list.map((h) => (
            <li key={h.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 ${h.day < today ? "border-clay bg-white opacity-60" : "border-clay bg-white"}`}>
              <span className="min-w-28 font-bold">{fmt(h.day, { day: "numeric", month: "short" })}<span className="small muted block font-normal">{fmt(h.day, { weekday: "long" })}</span></span>
              <span className="flex-1"><strong>{name(h)}</strong><span className="small muted block">{KIND[h.kind].icon} {KIND[h.kind].label[i]}</span></span>
            </li>))}</ul>
        </section>))}
      {q.data && q.data.items.length > 0 && (
        <p className="small muted" style={{ marginTop: 24 }}>{tr("note")} {tr("source")}: {[...new Set(q.data.items.map((h) => h.source))].join("; ")}</p>)}
    </div>
  );
}
