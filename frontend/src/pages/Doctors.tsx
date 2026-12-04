import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Doctor } from "../api";
import { AreaBar, useMyArea } from "../components/AreaBar";
import { HoursList } from "../components/HoursList";
import { useLang, type Key } from "../i18n";
import { formatDate, isStale, telHref, useTitle } from "../util";

const SPECIALTIES = ["general", "paediatrics", "gynaecology", "orthopaedics", "dental", "eye", "ent", "skin", "cardiology", "surgery", "psychiatry", "ayush"];

export function Doctors() {
  const { t } = useLang();
  useTitle(t("doc.title"));
  const [params, setParams] = useSearchParams();
  const sp = params.get("s") ?? "";
  const now = params.get("now") === "1";
  const [area] = useMyArea();
  const q = useQuery({ queryKey: ["doctors", sp, now, area], queryFn: () => api.doctors(sp || undefined, now, area) });
  const set = (next: { s?: string; now?: boolean }) => {
    const p = new URLSearchParams();
    const s = next.s ?? sp;
    if (s) p.set("s", s);
    if (next.now ?? now) p.set("now", "1");
    setParams(p, { replace: true });
  };
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("doc.short")}</nav>
      <h1>{t("doc.title")}</h1>
      <p style={{ maxWidth: 720 }}>{t("doc.intro")} <Link to="/emergency">{t("emg.button")}</Link></p>
      <AreaBar />
      <ul className="chips" aria-label={t("shops.filters")} style={{ marginBottom: 12 }}>
        <li><button type="button" className={`chip${!sp ? " chip-on" : ""}`} aria-pressed={!sp} onClick={() => set({ s: "" })}>{t("doc.all")}</button></li>
        {SPECIALTIES.map((s) => (
          <li key={s}><button type="button" className={`chip${sp === s ? " chip-on" : ""}`} aria-pressed={sp === s} onClick={() => set({ s })}>{t(`sp.${s}` as Key)}</button></li>
        ))}
      </ul>
      <label className="check" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={now} onChange={() => set({ now: !now })} />
        <span><strong>{t("doc.nowOnly")}</strong> <span className="muted small">{t("doc.nowNote")}</span></span>
      </label>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.length === 0 && (now || area) && <p className="panel panel-mist">{t(now ? "doc.noneNow" : "doc.noneArea")}</p>}
      {q.data?.length === 0 && !now && !area && <p className="panel panel-mist">{t("doc.none")} <Link to="/contact?type=new_listing">{t("doc.suggest")}</Link></p>}
      <ul className="cards-grid">{q.data?.map((d) => <li key={d.id}><DoctorCard d={d} /></li>)}</ul>
      <p style={{ marginTop: 24 }}><Link to="/contact?type=correction">{t("doc.suggest")}</Link></p>
    </div>
  );
}

function DoctorCard({ d }: { d: Doctor }) {
  const { t, pick, lang, locale } = useLang();
  const name = pick(d.name, d.name_te);
  const open = d.open_status?.is_open;
  return (
    <article className="card">
      <div className="card-body" style={{ gap: 6 }}>
        <p className="topic">{t(`sp.${d.specialty}` as Key)}</p>
        <h2 style={{ fontSize: "1.1875rem", margin: 0 }} lang={lang === "te" && d.name_te ? "te" : undefined}>{name}</h2>
        {d.qualification && <p className="small muted" style={{ margin: 0 }}>{d.qualification}</p>}
        <p className="small" style={{ margin: 0 }}>📍 {d.clinic ? <Link to={d.clinic.path}>{pick(d.clinic.name_en, d.clinic.name_te)}</Link> : d.clinic_text}</p>
        {d.open_status && (
          <span className={`open-badge ${open ? "is-open" : "is-closed"}`}><span className="dot" aria-hidden="true" /><strong>{open ? t("doc.inOpd") : t("doc.notOpd")}</strong></span>
        )}
        {d.opd_rows.length > 0 && <HoursList rows={d.opd_rows} />}
        {d.languages && <p className="small muted" style={{ margin: 0 }}>{t("doc.languages")}: {d.languages}</p>}
        {pick(d.notes_en ?? "", d.notes_te) && <p className="small" style={{ margin: 0 }}>{pick(d.notes_en ?? "", d.notes_te)}</p>}
        {d.verified_at && <p className="small muted" style={{ margin: 0 }}>{t("doc.checked", { d: formatDate(d.verified_at, locale) })}</p>}
        {d.verified_at && isStale(d.verified_at) && <p className="small" style={{ margin: 0, color: "var(--color-tomato-700, #b91c1c)" }}>⚠️ {t("place.stale")}</p>}
        {d.is_fictional && <span className="tag tag-demo">{t("sample")}</span>}
        {d.phone && <div style={{ marginTop: "auto", paddingTop: 8 }}><a className="btn" href={telHref(d.phone)}>{t("doc.call")}</a></div>}
      </div>
    </article>
  );
}
