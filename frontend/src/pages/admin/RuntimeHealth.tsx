import { useQuery } from "@tanstack/react-query";
import { useLang } from "../../i18n";
import { kept, readAndKeep } from "./healthCache";

type Run = { last_success: string | null; last_failure: string | null; failures: number };
type Health = {
  samples: number; p95_ms: number | null; errors: number; connections: number; capacity: number;
  db_used_pct: number; size_ok: boolean; backup_ok: boolean; backup_age_hours: number | null;
  jobs: Record<string, Run>; alerts: string[];
};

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
      <h3>{t("Worker cycles since restart", "పునఃప్రారంభం తర్వాత పనులు", "ಮರುಪ್ರಾರಂಭದ ನಂತರದ ಕೆಲಸಗಳು")}</h3>
      {!Object.keys(d.jobs).length && <p>{t("No cycles recorded yet", "ఇంకా పనులు నమోదు కాలేదు", "ಇನ್ನೂ ಕೆಲಸಗಳು ದಾಖಲಾಗಿಲ್ಲ")}</p>}
      {Object.entries(d.jobs).map(([name, job]) => <div key={name} className="border-t border-stone-200 py-2 text-sm">
        <strong>{labels[name] ?? name}</strong> · {t("Last success", "చివరి విజయం", "ಕೊನೆಯ ಯಶಸ್ಸು")} {stamp(job.last_success)}
        {job.last_failure && <> · {t("Last failure", "చివరి వైఫల్యం", "ಕೊನೆಯ ವೈಫಲ್ಯ")} {stamp(job.last_failure)}</>}
        {job.failures > 0 && <strong className="text-amber-900"> · {warning} ({job.failures})</strong>}
      </div>)}
    </>}
  </section>;
}
