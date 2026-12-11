import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useLang, type Key } from "../i18n";
import { useTitle } from "../util";
import { ReportStatus } from "../components/ReportStatus";

const KINDS = ["other", "new_listing", "correction", "photo"].map((value) => ({ value, key: `contact.k.${value}` as Key }));

export function Contact() {
  const { t, pick } = useLang();
  useTitle(t("nav.contact"));
  const [params] = useSearchParams();
  const initialKind = KINDS.some((k) => k.value === params.get("type")) ? params.get("type")! : "other";
  const place = params.get("place") ?? undefined;
  const history = params.get("topic") === "history";
  const [kind, setKind] = useState(initialKind);
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [hp, setHp] = useState("");
  const [touched, setTouched] = useState(false);
  const m = useMutation({ mutationFn: api.submit });
  const tooShort = message.trim().length < 10;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (tooShort) return;
    m.mutate({ kind, place_slug: place, message, reply_contact: reply || undefined, website: hp || undefined });
  };

  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>{t("contact.thanks")}</h1>
          <p>{t("contact.ref")}</p>
          <p className="ref">{m.data.reference}</p>
          <p>{t("contact.next")}</p>
          <p><Link to={`/contact?ref=${m.data.reference}`}>{pick("Check what happened to it later", "తర్వాత ఏమైందో ఇక్కడ చూడండి")} →</Link></p>
          <Link className="btn" to="/">{t("back.home")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.contact")}</nav>
      <h1>{t("contact.title")}</h1>
      <p className="muted" style={{ maxWidth: 640 }}>{t("contact.intro")}</p>
      <form className="form" onSubmit={submit} noValidate>
        <fieldset className="field radio-group">
          <legend>{t("contact.what")}</legend>
          {KINDS.map((k) => (
            <label key={k.value} className="check">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} />
              {t(k.key)}
            </label>
          ))}
        </fieldset>
        {place && <p className="small muted" style={{ margin: 0 }}>{t("contact.about")} <strong>{place}</strong></p>}
        {kind === "photo" && <p className="notice notice-info" style={{ margin: 0 }}><Link to="/share-photos">{t("contact.oldPhotoLink")}</Link></p>}
        <div className="field">
          <label htmlFor="msg">{t("contact.details")}</label>
          <p className="help" id="msg-help">
            {kind === "photo" ? t("contact.help.photo") : history ? t("contact.help.history")
              : kind === "correction" ? t("contact.help.correction")
              : kind === "other" ? pick("Write your message. Add your name and phone below if you'd like a reply.", "మీ సందేశం రాయండి. జవాబు కావాలంటే కింద మీ పేరు, ఫోన్ రాయండి.") : t("contact.help.default")}
          </p>
          <textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)}
            aria-describedby={`msg-help${touched && tooShort ? " msg-err" : ""}`} aria-invalid={touched && tooShort} required />
          {touched && tooShort && <p className="field-error" id="msg-err">{t("contact.tooShort")}</p>}
        </div>
        <div className="field">
          <label htmlFor="reply">{t("contact.reply")} <span className="muted">{t("optional")}</span></label>
          <input id="reply" className="input" value={reply} onChange={(e) => setReply(e.target.value)} autoComplete="tel" />
          <p className="help">{t("contact.replyHelp")}</p>
        </div>
        <div className="hp" aria-hidden="true">
          <label>Leave empty <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label>
        </div>
        {m.isError && <p className="error-box" role="alert">{t("contact.error")} {m.error.message}</p>}
        <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? t("contact.sending") : t("contact.send")}</button></div>
      </form>
      <ReportStatus key={params.get("ref") ?? ""} initial={params.get("ref") ?? ""} />
    </div>
  );
}
