import { distanceOf, JobLandmarks, useJobArea, type JobArea } from "../components/JobLandmarks";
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
  return useOoru().town.slug==="bengaluru"?<CityJobs/>:<JobList/>;
}
function CityJobs(){
  const area=useJobArea();
  return <JobList nearby={area}/>;
}
const storeKey="mana.bengaluru.job-watch.v1";
type Watch={text:string;kind:string;km:number;ids:number[]};
function readWatch():Watch|null{
  try{
    const w=JSON.parse(localStorage.getItem(storeKey)||"null");
    if(w&&typeof w.text==="string"&&typeof w.kind==="string"&&[0,1,3,5].includes(w.km)&&Array.isArray(w.ids))return w;
  }catch{/* Storage may be disabled. */}
  return null;
}
function JobList({nearby}:{nearby?:JobArea}) {
  const { t, locale, pick, lang } = useLang();
  const city = !!nearby;
  const [area] = useMyArea();
  const local = useAreas().find(a => a.slug === area);
  const [near, setNear] = useState(false);
  const [watch,setWatch]=useState(()=>city?readWatch():null);
  const [filter,setFilter]=useState(watch?.text??"");
  const [kind,setKind]=useState(watch?.kind??"");
  const [km,setKm]=useState(watch?.km??0);
  const [failed,setFailed]=useState(false);
  const active=watch&&watch.text===filter&&watch.kind===kind&&watch.km===km&&!near;
  const kn = lang === "kn";
  useTitle(t("jobs.title"));
  const q = useQuery({ queryKey: ["jobs"], queryFn: api.jobs });
  const normalized = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");
  const rows = q.data?.filter(j => {
    if (!city) return true;
    const where = normalized(j.location ?? "");
    const terms = [j.title, j.employer, j.job_type, j.location, j.description].join(" ");
    if(kind&&kind!==j.job_type)return false;
    if(km&&(distanceOf(nearby,j.location)??Infinity)>km*1000)return false;
    return normalized(terms).includes(normalized(filter))
      && (!near || !local || [local.name_en, local.name_te, local.slug].some(n => n && where.includes(normalized(n))));
  });
  const fresh=active?rows?.filter(j=>!watch.ids.includes(j.id))??[]:[];
  const persist=(value:Watch|null)=>{
    try{
      if(value)localStorage.setItem(storeKey,JSON.stringify(value));else localStorage.removeItem(storeKey);
      setWatch(value);setFailed(false);
    }catch{setFailed(true);}
  };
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
        <select aria-label={kn?"ಕೆಲಸದ ಪ್ರಕಾರ":"Job type"} className="input my-3" value={kind} onChange={e=>setKind(e.target.value)}>
          <option value="">{kn?"ಎಲ್ಲಾ ಕೆಲಸಗಳು":"All job types"}</option>
          {TYPES.map(k=><option key={k} value={k}>{t(`jobs.t.${k}` as Key)}</option>)}
        </select>
        <p className="mb-2 font-bold">{kn?"ದೂರ":"Distance from"} {nearby.origin}</p>
        <div className="flex flex-wrap gap-2">
          {[0,1,3,5].map(n=><button key={n} className={"rounded-full border px-4 py-2 font-bold "+(n===km?"bg-leaf-700 text-white":"bg-white text-leaf-700")} aria-pressed={n===km} onClick={()=>setKm(n)}>{n?n+" km":kn?"ಎಲ್ಲ":"All"}</button>)}
        </div>
        <small className="mt-2 block">{kn?"ದೂರವು ಅಂದಾಜು. ನಕ್ಷೆಯಲ್ಲಿ ಗುರುತಿಸಿದ ಕೆಲಸದ ಸ್ಥಳಗಳು ಮಾತ್ರ.":"Radius results use approximate straight-line distances. Only unique workplace matches are included. Choose All for other jobs."}</small>
        {local && <label><input type="checkbox" checked={near} onChange={e => setNear(e.target.checked)} /> {kn ? local.name_te : local.name_en}</label>}
        <div className="btn-row mt-3">
          {!near&&(!active||fresh.length>0)&&<button className="btn" disabled={!rows||!!km&&!nearby.loaded} onClick={()=>persist({km,kind,text:filter,ids:rows!.map(j=>j.id)})}>
            {active?(kn?"ಓದಿದೆ":"Mark seen"):watch?(kn?"ಹುಡುಕಾಟ ಬದಲಿಸಿ":"Replace saved search"):(kn?"ಹುಡುಕಾಟ ಉಳಿಸಿ":"Save search")}</button>}
          {watch&&<button className="btn btn-ghost" onClick={()=>persist(null)}>{kn?"ಉಳಿಸಿದ್ದು ತೆಗೆಯಿರಿ":"Remove saved search"}</button>}
        </div>
        <small>{near?(kn?"ಉಳಿಸಲು ಪ್ರದೇಶದ ಆಯ್ಕೆ ತೆಗೆಯಿರಿ.":"Clear the area checkbox to save this search."):kn?"ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ. ಮತ್ತೆ ಬಂದಾಗ ಹೊಸ ಕೆಲಸಗಳು ಕಾಣುತ್ತವೆ.":"Saved on this browser. New matches appear when you return."}</small>
        {failed&&<p role="alert">{kn?"ಉಳಿಸಲು ಆಗಲಿಲ್ಲ":"Could not update browser storage."}</p>}
        <p role="status" className="mt-3 font-bold">{km&&!nearby.loaded?(kn?"ಸ್ಥಳಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ":"Loading workplaces…"):rows&&<>{rows.length} {kn?"ಕೆಲಸಗಳು":"matches"}{active&&(" · "+fresh.length+(kn?" ಹೊಸ":" new"))}</>}</p>
      </div>}
      {q.isError&&<button className="btn" onClick={()=>q.refetch()}>{kn?"ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ":"Retry loading jobs"}</button>}
      {(!km||nearby?.loaded)&&rows?.length === 0 && <p className="panel panel-mist">{t("jobs.none")}</p>}
      <ul className="job-list">
        {rows?.map((j) => (
          <li key={j.id} className={`panel${boosted(j) ? " !border-turmeric-400 ring-2 ring-turmeric-200" : ""}`}>
            {fresh.some(x=>x.id===j.id)&&<span className="tag">{kn?"ಹೊಸ":"New match"}</span>}
            {km>0&&<span className="tag">{kn?"ಒಳಗೆ":"Within"} {Math.max(100,distanceOf(nearby,j.location)??0)} m</span>}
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
  const city=useOoru().town.slug==="bengaluru";
  const { t,lang } = useLang();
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
      <input id={`jp-${k}`} list={city&&k==="location"?"job-landmarks":undefined} className="input" type={opts.type ?? "text"} value={f[k]} onChange={set(k)} required={opts.required}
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
        {city&&<JobLandmarks kn={lang==="kn"}/>}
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
