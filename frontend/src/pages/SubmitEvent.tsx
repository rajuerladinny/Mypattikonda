import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang, type Key } from "../i18n";
import { useTitle } from "../util";

const KINDS = ["festival", "school", "market", "sports", "community", "other"];

export function SubmitEvent() {
  const { t } = useLang();
  useTitle(t("evs.title"));
  const [f, setF] = useState({ kind: "festival", title: "", when: "", venue: "", description: "", contact: "", website: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: api.submitEvent });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate({ kind: f.kind, title: f.title, starts_at: `${f.when}:00+05:30`, venue: f.venue,
      description: f.description || null, contact: f.contact, website: f.website || null });
  };
  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status"><h1 style={{ fontSize: "1.75rem" }}>{t("evs.thanks")}</h1>
          <p>{t("contact.ref")}</p><p className="ref">{m.data.reference}</p><Link className="btn" to="/events">{t("evt.title")}</Link></div>
      </div>
    );
  }
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/events">{t("evt.title")}</Link> / {t("evs.title")}</nav>
      <h1>{t("evs.title")}</h1>
      <p style={{ maxWidth: 640 }}>{t("evs.intro")}</p>
      <form className="form" onSubmit={submit}>
        <div className="field"><label htmlFor="es-title">{t("evs.what")}</label><input id="es-title" className="input" value={f.title} onChange={set("title")} required minLength={5} /></div>
        <div className="field"><label htmlFor="es-kind">{t("evs.kind")}</label>
          <select id="es-kind" value={f.kind} onChange={set("kind")}>{KINDS.map((k) => <option key={k} value={k}>{t(`evt.k.${k}` as Key)}</option>)}</select></div>
        <div className="field"><label htmlFor="es-when">{t("evs.when")}</label><input id="es-when" className="input" type="datetime-local" value={f.when} onChange={set("when")} required /></div>
        <div className="field"><label htmlFor="es-where">{t("evs.where")}</label><input id="es-where" className="input" value={f.venue} onChange={set("venue")} required minLength={3} /></div>
        <div className="field"><label htmlFor="es-desc">{t("evs.details")} <span className="muted">{t("optional")}</span></label><textarea id="es-desc" value={f.description} onChange={set("description")} style={{ minHeight: 96 }} /></div>
        <div className="field"><label htmlFor="es-contact">{t("evs.contact")}</label><input id="es-contact" className="input" value={f.contact} onChange={set("contact")} required minLength={6} aria-describedby="es-ch" /><p className="help" id="es-ch">{t("evs.contactHelp")}</p></div>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{t("evs.send")}</button></div>
      </form>
    </div>
  );
}
