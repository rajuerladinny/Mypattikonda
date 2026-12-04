import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { useTitle } from "../util";

/* The advertiser's private report: views and clicks of their banner, per town and month. The key is in
   the address after "#", so it never reaches server logs; it is kept for this tab only. Counts only:
   nothing about visitors is stored. */

interface Report {
  advertiser: string; title: string; starts_on: string; ends_on: string; views: number; clicks: number;
  towns: { town: string; running: boolean }[];
  months: { month: string; views: number; clicks: number; towns: { town: string; views: number; clicks: number }[] }[];
}

export function AdReport() {
  const { pick, locale } = useLang();
  useTitle(pick("Advertiser report", "ప్రకటనదారుల నివేదిక"));
  const [key, setKey] = useState("");
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) { sessionStorage.setItem("ptk-ad-report", h); history.replaceState(null, "", window.location.pathname); }
    setKey(h || sessionStorage.getItem("ptk-ad-report") || "");
  }, []);
  const q = useQuery({ queryKey: ["ad-report", key], enabled: !!key, retry: false, queryFn: async () => {
    const r = await fetch("/api/ad-report", { headers: { "X-Report-Key": key, "X-Location": ooruSlug() } });
    if (!r.ok) throw new Error((await r.json()).detail);
    return r.json() as Promise<Report>;
  } });
  const r = q.data;
  const n = (v: number) => v.toLocaleString(locale);
  const monthName = (m: string) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(`${m}-15T12:00:00`));
  const rate = (v: number, c: number) => (v ? `${((c / v) * 100).toFixed(1)}%` : "–");
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <h1>{pick("Advertiser report", "ప్రకటనదారుల నివేదిక")}</h1>
      {!key && <p className="panel panel-mist">{pick("Open the private link we sent you.", "మేము పంపిన ప్రైవేట్ లింక్ తెరవండి.")}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {r && (
        <>
          <p><strong>{r.advertiser}</strong> · {r.title} · {r.starts_on} → {r.ends_on}</p>
          <ul className="chips" aria-label={pick("Towns", "ఊళ్లు")}>{r.towns.map((t) => (
            <li key={t.town}><span className="chip">{t.running ? "🟢" : "⏸️"} {t.town}</span></li>))}</ul>
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", margin: "16px 0" }}>
            <div className="panel"><div className="small muted">{pick("Times shown", "చూపిన సార్లు")}</div><div className="text-2xl font-bold">{n(r.views)}</div></div>
            <div className="panel"><div className="small muted">{pick("Taps", "నొక్కిన సార్లు")}</div><div className="text-2xl font-bold">{n(r.clicks)}</div></div>
            <div className="panel"><div className="small muted">{pick("Tap rate", "నొక్కిన శాతం")}</div><div className="text-2xl font-bold">{rate(r.views, r.clicks)}</div></div>
          </div>
          {r.months.length === 0 && <p className="panel panel-mist">{pick("No views yet. Counts appear here from the first day the banner is shown.", "ఇంకా వీక్షణలు లేవు.")}</p>}
          {r.months.map((m) => (
            <section key={m.month} style={{ marginTop: 16 }}>
              <h2>{monthName(m.month)}</h2>
              <div className="table-scroll"><table className="admin-table"><thead><tr><th>{pick("Town", "ఊరు")}</th><th>{pick("Times shown", "చూపిన సార్లు")}</th><th>{pick("Taps", "నొక్కిన సార్లు")}</th><th>{pick("Tap rate", "నొక్కిన శాతం")}</th></tr></thead>
                <tbody>{m.towns.map((t) => <tr key={t.town}><td>{t.town}</td><td>{n(t.views)}</td><td>{n(t.clicks)}</td><td>{rate(t.views, t.clicks)}</td></tr>)}
                  {m.towns.length > 1 && <tr><td><strong>{pick("All towns", "అన్ని ఊళ్లు")}</strong></td><td><strong>{n(m.views)}</strong></td><td><strong>{n(m.clicks)}</strong></td><td>{rate(m.views, m.clicks)}</td></tr>}</tbody>
              </table></div>
            </section>))}
          <p className="small muted" style={{ marginTop: 24 }}>{pick("Counts only: we don't track who saw or tapped the banner. Keep this link private; ask us for a new one if it was shared by mistake.", "లెక్కలు మాత్రమే: బ్యానర్ ఎవరు చూశారో మేము నమోదు చేయము. ఈ లింక్‌ను ప్రైవేట్‌గా ఉంచండి.")}</p>
        </>
      )}
    </div>
  );
}
