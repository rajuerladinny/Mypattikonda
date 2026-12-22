import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { useLang } from "../../i18n";
import { kept, readAndKeep } from "./healthCache";

type Run = { last_success: string | null; last_failure: string | null; failures: number };
type Source = { name: string; state: "fresh" | "late" | "none" | "failing" | "off"; newest: string | null; asked: string | null; of: number; failing: number; limit_hours: number };
type Health = {
  sources?: Source[]; alarm?: { received_at: string | null; due: boolean };
  samples: number; p95_ms: number | null; errors: number; connections: number; capacity: number;
  db_used_pct: number; size_ok: boolean; backup_ok: boolean; backup_age_hours: number | null;
  jobs: Record<string, Run>; alerts: string[];
};

const ALARM_PAGE = "https://github.com/rajuerladinny/mypattikonda/actions/workflows/uptime.yml";

export function RuntimeHealth() {
  const { lang, locale } = useLang();
  const t = (en: string, te: string, kn: string) => lang === "te" ? te : lang === "kn" ? kn : en;
  const old = kept<Health>("now");
  const q = useQuery({
    queryKey: ["admin-runtime-health"],
    queryFn: () => readAndKeep<Health>("now", "/admin/runtime-health"),
    initialData: old?.data, initialDataUpdatedAt: old?.at,
    refetchInterval: 60000,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  const d = q.data;
  const labels: Record<string, string> = {
    news: t("News", "వార్తలు", "ಸುದ್ದಿ"),
    prices: t("Prices", "ధరలు", "ಬೆಲೆಗಳು"),
    cleanup: t("Cleanup", "డేటా శుభ్రత", "ಡೇಟಾ ಸ್ವಚ್ಛತೆ"),
    found: t("Saving what search engines read", "సెర్చ్ ఇంజిన్లు చదివినవి సేవ్", "ಸರ್ಚ್ ಎಂಜಿನ್‌ಗಳು ಓದಿದ್ದನ್ನು ಉಳಿಸುವುದು"),
    history: t("Saving the daily history", "రోజువారీ చరిత్ర సేవ్", "ದೈನಂದಿನ ಇತಿಹಾಸ ಉಳಿಕೆ"),
    fee_check: t("TTD fee check", "టీటీడీ రుసుముల తనిఖీ", "ಟಿಟಿಡಿ ಶುಲ್ಕ ಪರಿಶೀಲನೆ"),
  };
  const stamp = (s: string | null) => s ? new Date(s).toLocaleString(locale) : "—";
  const warning = t("Check", "తనిఖీ చేయండి", "ಪರಿಶೀಲಿಸಿ");
  return <section aria-labelledby="runtime-title" className="my-5 rounded-2xl bg-white p-4 shadow-card">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="runtime-title">{t("System health", "సిస్టమ్ స్థితి", "ಸಿಸ್ಟಂ ಸ್ಥಿತಿ")}</h2>
      <button className="btn btn-quiet" disabled={q.isFetching} onClick={() => void q.refetch()}>
        {t("Refresh", "మళ్లీ చూడండి", "ನವೀಕರಿಸಿ")}
      </button>
    </div>
    {q.isError && !q.data && <p role="alert">{t("Readings are unavailable right now. Try Refresh in a few minutes.", "వివరాలు ప్రస్తుతం అందుబాటులో లేవు. కొన్ని నిమిషాల్లో మళ్లీ చూడండి.", "ಮಾಹಿತಿ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಕೆಲವು ನಿಮಿಷಗಳಲ್ಲಿ ಮತ್ತೆ ನೋಡಿ.")}</p>}
    {q.isError && q.data && <p role="alert">{t("Refresh failed. Readings may be old.", "తాజా వివరాలు రాలేదు. పాతవి కావచ్చు.", "ನವೀಕರಣ ವಿಫಲವಾಗಿದೆ. ಹಳೆಯ ಮಾಹಿತಿ ಇರಬಹುದು.")}</p>}
    {q.isPending && <p role="status">{t("Loading…", "లోడ్ అవుతోంది…", "ಲೋಡ್ ಆಗುತ್ತಿದೆ…")}</p>}
    {d && <>
      <p className="small muted">{t("Updated", "చివరి నవీకరణ", "ನವೀಕರಿಸಲಾಗಿದೆ")} {new Date(q.dataUpdatedAt).toLocaleString(locale)} · {t("This process, up to 2,000 API requests in 15 minutes", "ఈ ప్రాసెస్‌లో 15 నిమిషాల్లో గరిష్ఠంగా 2,000 API అభ్యర్థనలు", "ಈ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿ 15 ನಿಮಿಷಗಳಲ್ಲಿ ಗರಿಷ್ಠ 2,000 API ವಿನಂತಿಗಳು")}</p>
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {([
          [t("API requests", "API అభ్యర్థనలు", "API ವಿನಂತಿಗಳು"), d.samples, false],
          [t("Response time p95", "స్పందన సమయం p95", "ಪ್ರತಿಕ್ರಿಯೆ ಸಮಯ p95"), d.p95_ms === null ? "—" : d.p95_ms + " ms", d.alerts.includes("latency")],
          [t("Server errors", "సర్వర్ లోపాలు", "ಸರ್ವರ್ ದೋಷಗಳು"), d.errors, d.alerts.includes("errors")],
          [t("Database connections", "డేటాబేస్ కనెక్షన్లు", "ಡೇಟಾಬೇಸ್ ಸಂಪರ್ಕಗಳು"), d.connections + " / " + d.capacity, d.alerts.includes("connections")],
          [t("Storage used", "వాడిన నిల్వ", "ಬಳಸಿದ ಸಂಗ್ರಹ"), d.db_used_pct + "%", !d.size_ok],
          [t("Backup age (hours)", "బ్యాకప్ వయసు (గంటలు)", "ಬ್ಯಾಕಪ್ ವಯಸ್ಸು (ಗಂಟೆಗಳು)"), d.backup_age_hours ?? "—", !d.backup_ok],
        ] as const).map(([name, value, warn]) => <div key={name} className={warn ? "rounded-xl bg-amber-100 p-3" : "rounded-xl bg-stone-50 p-3"}>
          <dt className="text-sm">{name}</dt><dd className="m-0 font-bold">{value} {warn && "· " + warning}</dd>
        </div>)}
      </dl>
      {d.sources && <Sources sources={d.sources} />}
      {d.alarm && <Alarm alarm={d.alarm} />}
      <h3 className="mt-6">{t("Worker cycles since restart", "పునఃప్రారంభం తర్వాత పనులు", "ಮರುಪ್ರಾರಂಭದ ನಂತರದ ಕೆಲಸಗಳು")}</h3>
      {!Object.keys(d.jobs).length && <p>{t("No cycles recorded yet", "ఇంకా పనులు నమోదు కాలేదు", "ಇನ್ನೂ ಕೆಲಸಗಳು ದಾಖಲಾಗಿಲ್ಲ")}</p>}
      {Object.entries(d.jobs).map(([name, job]) => <div key={name} className="border-t border-stone-200 py-2 text-sm">
        <strong>{labels[name] ?? name}</strong> · {t("Last success", "చివరి విజయం", "ಕೊನೆಯ ಯಶಸ್ಸು")} {stamp(job.last_success)}
        {job.last_failure && <> · {t("Last failure", "చివరి వైఫల్యం", "ಕೊನೆಯ ವೈಫಲ್ಯ")} {stamp(job.last_failure)}</>}
        {job.failures > 0 && <strong className="text-amber-900"> · {warning} ({job.failures})</strong>}
      </div>)}
    </>}
  </section>;
}

type T = (en: string, te: string, kn: string) => string;
function useT(): { t: T; locale: string } {
  const { lang, locale } = useLang();
  return { t: (en, te, kn) => (lang === "te" ? te : lang === "kn" ? kn : en), locale };
}

/** How new the information from outside is. Our own job finishing does not mean anything new came. */
function Sources({ sources }: { sources: Source[] }) {
  const { t, locale } = useT();
  const names: Record<string, string> = {
    news: t("News sites", "వార్తా సైట్లు", "ಸುದ್ದಿ ತಾಣಗಳು"),
    prices: t("Market prices (data.gov.in)", "మార్కెట్ ధరలు (data.gov.in)", "ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು (data.gov.in)"),
    fee_check: t("Official TTD fee pages", "అధికారిక టీటీడీ రుసుముల పేజీలు", "ಅಧಿಕೃತ ಟಿಟಿಡಿ ಶುಲ್ಕ ಪುಟಗಳು"),
    weather: t("Weather (MET Norway)", "వాతావరణం (MET Norway)", "ಹವಾಮಾನ (MET Norway)"),
    maps: t("Map lists (oldest release)", "మ్యాప్ జాబితాలు (పాత విడుదల)", "ನಕ್ಷೆ ಪಟ್ಟಿಗಳು (ಹಳೆಯ ಬಿಡುಗಡೆ)"),
  };
  const allowed = (h: number) => (h < 48 ? t(`${h} hours`, `${h} గంటలు`, `${h} ಗಂಟೆಗಳು`) : t(`${Math.round(h / 24)} days`, `${Math.round(h / 24)} రోజులు`, `${Math.round(h / 24)} ದಿನಗಳು`));
  const state = (s: Source) => ({
    fresh: t("Up to date", "తాజాగా ఉంది", "ತಾಜಾ ಇದೆ"),
    late: t(`Nothing new for over ${allowed(s.limit_hours)}`, `${allowed(s.limit_hours)} దాటినా కొత్తది రాలేదు`, `${allowed(s.limit_hours)} ಮೀರಿದರೂ ಹೊಸದು ಬಂದಿಲ್ಲ`),
    none: t("Nothing received yet", "ఇంకా ఏమీ రాలేదు", "ಇನ್ನೂ ಏನೂ ಬಂದಿಲ್ಲ"),
    failing: t(`${s.failing} of ${s.of} could not be read last time`, `${s.of}లో ${s.failing} చివరిసారి చదవలేకపోయాం`, `${s.of}ರಲ್ಲಿ ${s.failing} ಕಳೆದ ಬಾರಿ ಓದಲಾಗಲಿಲ್ಲ`),
    off: t("Not switched on", "ఆన్ చేయలేదు", "ಆನ್ ಮಾಡಿಲ್ಲ"),
  })[s.state];
  const wholeDay = (s: Source) => s.name === "prices" || s.name === "maps";
  const when = (iso: string, day: boolean) => new Date(iso).toLocaleString(locale, day ? { dateStyle: "medium", timeZone: "Asia/Kolkata" } : { dateStyle: "medium", timeStyle: "short" });
  return <>
    <h3 className="mt-6">{t("Information from outside", "బయటి నుండి వచ్చే సమాచారం", "ಹೊರಗಿನಿಂದ ಬರುವ ಮಾಹಿತಿ")}</h3>
    <p className="small muted">{t("Judged by the newest thing each source gave us, not by whether our job ran.", "మా పని జరిగిందా అని కాదు, ప్రతి మూలం ఇచ్చిన కొత్త సమాచారం తేదీని బట్టి.", "ನಮ್ಮ ಕೆಲಸ ನಡೆಯಿತೇ ಎಂಬುದರಿಂದಲ್ಲ, ಪ್ರತಿ ಮೂಲ ಕೊಟ್ಟ ಹೊಸ ಮಾಹಿತಿಯ ದಿನಾಂಕದಿಂದ.")}</p>
    <ul className="m-0 list-none p-0" data-testid="health-sources">{sources.map((s) => {
      const warn = s.state === "late" || s.state === "none" || s.state === "failing";
      return <li key={s.name} className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 py-2 text-sm">
        <span><strong>{names[s.name] ?? s.name}</strong>
          {s.newest && <span className="block muted">{t("Newest", "కొత్తది", "ಹೊಸದು")}: {when(s.newest, wholeDay(s))}{s.asked && <> · {t("Last asked", "చివరిగా అడిగింది", "ಕೊನೆಯ ಬಾರಿ ಕೇಳಿದ್ದು")}: {when(s.asked, false)}</>}</span>}</span>
        <span className={`rounded-lg px-2 py-1 ${warn ? "bg-amber-100 font-bold" : "bg-stone-50"}`}>{warn ? "⚠ " : s.state === "fresh" ? "✓ " : ""}{state(s)}</span>
      </li>;
    })}</ul>
  </>;
}

/** An alarm nobody receives is no alarm: an admin runs a test now and then and says whether its email came. */
function Alarm({ alarm }: { alarm: { received_at: string | null; due: boolean } }) {
  const { t, locale } = useT();
  const client = useQueryClient();
  const [failed, setFailed] = useState(false);
  const received = async () => {
    setFailed(false);
    try {
      await request("/admin/runtime-health/alarm-received", { auth: true, method: "POST" });
      await client.invalidateQueries({ queryKey: ["admin-runtime-health"] });
    } catch { setFailed(true); }
  };
  return <div data-testid="health-alarm">
    <h3 className="mt-6">{t("Outage alarm email", "అంతరాయ హెచ్చరిక ఈమెయిల్", "ಸ್ಥಗಿತ ಎಚ್ಚರಿಕೆ ಇಮೇಲ್")}</h3>
    <p className={alarm.due ? "rounded-xl bg-amber-100 p-3" : ""}>{alarm.received_at
      ? <>{t("Last confirmed to arrive:", "చివరిగా అందినట్లు నిర్ధారించింది:", "ಕೊನೆಯ ಬಾರಿ ತಲುಪಿದ್ದು ದೃಢಪಟ್ಟದ್ದು:")} <strong>{new Date(alarm.received_at).toLocaleDateString(locale, { dateStyle: "medium" })}</strong>{alarm.due && <> · {t("time to test it again", "మళ్లీ పరీక్షించే సమయం", "ಮತ್ತೆ ಪರೀಕ್ಷಿಸುವ ಸಮಯ")}</>}</>
      : t("Nobody has confirmed yet that this email arrives.", "ఈ ఈమెయిల్ అందుతుందని ఇంకా ఎవరూ నిర్ధారించలేదు.", "ಈ ಇಮೇಲ್ ತಲುಪುತ್ತದೆ ಎಂದು ಇನ್ನೂ ಯಾರೂ ದೃಢಪಡಿಸಿಲ್ಲ.")}</p>
    <details><summary>{t("How to test it", "ఎలా పరీక్షించాలి", "ಪರೀಕ್ಷಿಸುವುದು ಹೇಗೆ")}</summary>
      <ol>
        <li><a href={ALARM_PAGE} target="_blank" rel="noopener noreferrer">{t("Open the alarm's page on GitHub", "GitHubలో అలారం పేజీ తెరవండి", "GitHub ನಲ್ಲಿ ಎಚ್ಚರಿಕೆಯ ಪುಟ ತೆರೆಯಿರಿ")}</a> {t("and press Run workflow.", "Run workflow నొక్కండి.", "Run workflow ಒತ್ತಿ.")}</li>
        <li>{t("Tick “Test the alarm”, then press the green Run workflow button. The run fails on purpose; the site is not touched.", "“Test the alarm” టిక్ చేసి, ఆకుపచ్చ Run workflow బటన్ నొక్కండి. అది కావాలనే విఫలమవుతుంది; సైట్‌కు ఏమీ కాదు.", "“Test the alarm” ಟಿಕ್ ಮಾಡಿ, ಹಸಿರು Run workflow ಬಟನ್ ಒತ್ತಿ. ಅದು ಉದ್ದೇಶಪೂರ್ವಕವಾಗಿ ವಿಫಲವಾಗುತ್ತದೆ; ತಾಣಕ್ಕೆ ಏನೂ ಆಗುವುದಿಲ್ಲ.")}</li>
        <li>{t("When GitHub's email arrives, press the button below. No email in 10 minutes? On GitHub open Settings → Notifications → Actions and tick Email.", "GitHub ఈమెయిల్ వచ్చాక కింది బటన్ నొక్కండి. 10 నిమిషాల్లో రాలేదా? GitHubలో Settings → Notifications → Actions తెరిచి Email టిక్ చేయండి.", "GitHub ಇಮೇಲ್ ಬಂದ ಮೇಲೆ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ. 10 ನಿಮಿಷದಲ್ಲಿ ಬರಲಿಲ್ಲವೇ? GitHub ನಲ್ಲಿ Settings → Notifications → Actions ತೆರೆದು Email ಟಿಕ್ ಮಾಡಿ.")}</li>
      </ol>
      <button type="button" className="btn" onClick={() => void received()}>{t("The email reached me", "ఈమెయిల్ నాకు అందింది", "ಇಮೇಲ್ ನನಗೆ ತಲುಪಿತು")}</button>
      {failed && <p role="alert">{t("Not saved. Try again.", "సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.", "ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    </details>
  </div>;
}
