import { useOoru } from "../ooru";
import { useAreas, useMyArea } from "../components/AreaBar";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang, type Key } from "../i18n";
import { formatDate, telHref, useTitle } from "../util";
import { HighlightOffer, trackTap } from "../components/Promo";
import { ReportButton, ShareButton } from "../components/Share";

const TYPES = ["full-time", "part-time", "daily-wage", "contract", "internship"] as const;

const boosted = (j: { boosted_until?: string | null }) => !!j.boosted_until && j.boosted_until >= new Date().toISOString().slice(0, 10);

export function Jobs() {
  const { t, locale, pick, lang } = useLang();
  const city = useOoru().town.slug === "bengaluru";
  const [area] = useMyArea();
  const local = useAreas().find(a => a.slug === area);
  const [near, setNear] = useState(false);
  const [filter, setFilter] = useState("");
  const kn = lang === "kn";
  useTitle(t("jobs.title"));
  const q = useQuery({ queryKey: ["jobs"], queryFn: api.jobs });
  const normalized = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");
  const rows = q.data?.filter(j => {
    if (!city) return true;
    const where = normalized(j.location ?? "");
    const terms = [j.title, j.employer, j.job_type, j.location, j.description].join(" ");
    return normalized(terms).includes(normalized(filter))
      && (!near || !local || [local.name_en, local.name_te, local.slug].some(n => n && where.includes(normalized(n))));
  });
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("jobs.title")}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>{t("jobs.title")}</h1><Link className="btn" to="/jobs/post">{t("jobs.post")}</Link></div>
      <p>{t("jobs.intro")}</p>
      <p className="notice" role="note">{t("jobs.safety")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {city && <div className="panel mb-4">
        <label htmlFor="jobs-keywords">{kn ? "ಕೆಲಸ ಅಥವಾ ಪ್ರದೇಶ ಹುಡುಕಿ" : "Search jobs by skill, employer or area"}</label>
        <input className="input" id="jobs-keywords" type="search" value={filter} onChange={e => setFilter(e.target.value)} placeholder="React, internship, walk-in" />
        {local && <label><input type="checkbox" checked={near} onChange={e => setNear(e.target.checked)} /> {kn ? local.name_te : local.name_en}</label>}
      </div>}
      {rows?.length === 0 && <p className="panel panel-mist">{t("jobs.none")}</p>}
      <ul className="job-list">
        {rows?.map((j) => (
          <li key={j.id} className={`panel${boosted(j) ? " !border-turmeric-400 ring-2 ring-turmeric-200" : ""}`}>
            {boosted(j) && <span className="tag !bg-turmeric-400 !text-ink" style={{ marginBottom: 6 }}>★ {pick("Highlighted", "హైలైట్")}</span>}
            <h2 style={{ fontSize: "1.1875rem", margin: 0 }}>{j.title}</h2>
            <p style={{ margin: "2px 0 8px" }}><strong>{j.employer}</strong>{j.location && <> · 📍 {j.location}</>}</p>
            <div className="btn-row" style={{ marginBottom: 8 }}>
              {j.job_type && <span className="tag">{t(`jobs.t.${j.job_type}` as Key)}</span>}
              {j.pay && <span className="tag">{t("jobs.pay")}: {j.pay}</span>}
            </div>
            <p style={{ whiteSpace: "pre-wrap" }}>{j.description}</p>
            <div className="btn-row" style={{ alignItems: "center" }}>
              <a className="btn" href={telHref(j.contact_phone)} onClick={() => boosted(j) && trackTap("job", j.id)}>{t("jobs.call", { n: j.contact_phone })}</a>
              <span className="small muted">{t("jobs.until", { d: formatDate(j.expires_on, locale) })}</span>
            </div>
            <div className="post-actions"><ShareButton text={`💼 ${j.title} · ${j.employer}`} path="/jobs" /><ReportButton kind="job" id={j.id} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PostJob() {
  const { t } = useLang();
  useTitle(t("jobs.post"));
  const [f, setF] = useState({ title: "", employer: "", description: "", location: "", pay: "", job_type: "", contact_phone: "", days_open: "30", website: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: api.postJob });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate({ ...f, location: f.location || null, pay: f.pay || null, job_type: f.job_type || null,
      days_open: Number(f.days_open), website: f.website || null });
  };
  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>{t("jobs.thanks")}</h1>
          <p>{t("jobs.thanksText")}</p><p className="ref">{m.data.reference}</p>
          <Link className="btn" to="/jobs">{t("jobs.title")}</Link>
          <HighlightOffer kind="job" reference={m.data.reference} />
        </div>
      </div>
    );
  }
  const field = (k: keyof typeof f, label: string, opts: { required?: boolean; type?: string; help?: string } = {}) => (
    <div className="field">
      <label htmlFor={`jp-${k}`}>{label} {!opts.required && <span className="muted">{t("optional")}</span>}</label>
      {opts.help && <p className="help" id={`jp-${k}-h`}>{opts.help}</p>}
      <input id={`jp-${k}`} className="input" type={opts.type ?? "text"} value={f[k]} onChange={set(k)} required={opts.required}
        aria-describedby={opts.help ? `jp-${k}-h` : undefined} />
    </div>
  );
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/jobs">{t("jobs.title")}</Link> / {t("jobs.post")}</nav>
      <h1>{t("jobs.post")}</h1>
      <form className="form" onSubmit={submit}>
        {field("title", t("jobs.f.title"), { required: true })}
        {field("employer", t("jobs.f.employer"), { required: true })}
        <div className="field">
          <label htmlFor="jp-description">{t("jobs.f.description")}</label>
          <textarea id="jp-description" value={f.description} onChange={set("description")} required minLength={20} />
        </div>
        {field("location", t("jobs.f.location"))}
        {field("pay", t("jobs.f.pay"))}
        <div className="field">
          <label htmlFor="jp-type">{t("jobs.f.type")} <span className="muted">{t("optional")}</span></label>
          <select id="jp-type" value={f.job_type} onChange={set("job_type")}>
            <option value="">—</option>
            {TYPES.map((ty) => <option key={ty} value={ty}>{t(`jobs.t.${ty}` as Key)}</option>)}
          </select>
        </div>
        {field("contact_phone", t("jobs.f.phone"), { required: true, type: "tel", help: t("jobs.f.phoneHelp") })}
        <div className="field">
          <label htmlFor="jp-days">{t("jobs.f.days")}</label>
          <select id="jp-days" value={f.days_open} onChange={set("days_open")}>{[7, 15, 30, 60].map((d) => <option key={d} value={d}>{d}</option>)}</select>
        </div>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        <p className="small muted" style={{ margin: 0 }}>{t("jobs.safety")}</p>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{t("jobs.f.submit")}</button></div>
      </form>
    </div>
  );
}
