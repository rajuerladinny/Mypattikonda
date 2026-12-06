import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { KEEP_DETAIL, useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { useTitle } from "../util";

const MAX_BYTES = 15 * 1024 * 1024;

export function SharePhotos() {
  const { t } = useLang();
  useTitle(t("photos.title"));
  const { file, choose: setFile, busy } = useShrunkPhoto(KEEP_DETAIL);
  const [preview, setPreview] = useState<string | null>(null);
  // Checked after the photo has been made smaller on the phone.
  const tooBig = !busy && !!file && file.size > MAX_BYTES;
  const m = useMutation({ mutationFn: api.contributePhoto });

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file || tooBig || busy) return;
    const form = new FormData(e.currentTarget);
    form.set("file", file);
    form.set("consent", form.get("consent") ? "true" : "false");
    for (const k of ["taken_label", "place_text", "reply_contact", "website"]) if (!form.get(k)) form.delete(k);
    m.mutate(form);
  };

  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>{t("photos.thanks")}</h1>
          <p>{t("photos.ref")}</p>
          <p className="ref">{m.data.reference}</p>
          <p>{t("photos.how1")} {t("photos.how2")}</p>
          <div className="btn-row">
            <button className="btn" onClick={() => { m.reset(); setFile(null); }}>{t("photos.another")}</button>
            <Link className="btn btn-secondary" to="/about">{t("nav.about")}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/about">{t("nav.about")}</Link> / {t("footer.oldPhotos")}</nav>
      <h1>{t("photos.title")}</h1>
      <div className="split" style={{ alignItems: "start" }}>
        <form className="form" onSubmit={submit} encType="multipart/form-data">
          <p style={{ fontSize: "1.0625rem", margin: 0 }}>{t("photos.intro")}</p>
          <div className="field">
            <label htmlFor="ph-file">{t("photos.file")}</label>
            <div className="file-drop">
              {preview && <img src={preview} alt="" />}
              <input id="ph-file" name="file" type="file" accept="image/*" required aria-describedby="ph-file-help"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <p className="help" id="ph-file-help">{t("photos.fileHelp")}</p>
              {tooBig && <p className="field-error" role="alert">{t("photos.tooBig")}</p>}
            </div>
          </div>
          <div className="field">
            <label htmlFor="ph-desc">{t("photos.description")}</label>
            <p className="help" id="ph-desc-help">{t("photos.descriptionHelp")}</p>
            <textarea id="ph-desc" name="description" required minLength={5} maxLength={1000} style={{ minHeight: 96 }} aria-describedby="ph-desc-help" />
          </div>
          <div className="field">
            <label htmlFor="ph-when">{t("photos.when")} <span className="muted">{t("optional")}</span></label>
            <p className="help" id="ph-when-help">{t("photos.whenHelp")}</p>
            <input id="ph-when" className="input" name="taken_label" maxLength={60} aria-describedby="ph-when-help" />
          </div>
          <div className="field">
            <label htmlFor="ph-where">{t("photos.where")} <span className="muted">{t("optional")}</span></label>
            <input id="ph-where" className="input" name="place_text" maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="ph-name">{t("photos.name")}</label>
            <input id="ph-name" className="input" name="contributor_name" required minLength={2} maxLength={120} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="ph-contact">{t("photos.contact")} <span className="muted">{t("optional")}</span></label>
            <input id="ph-contact" className="input" name="reply_contact" maxLength={255} autoComplete="tel" aria-describedby="ph-contact-help" />
            <p className="help" id="ph-contact-help">{t("photos.contactHelp")}</p>
          </div>
          <label className="consent">
            <input type="checkbox" name="consent" value="true" required />
            <span>{t("photos.consent")}</span>
          </label>
          <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} name="website" autoComplete="off" /></label></div>
          {m.isError && <p className="error-box" role="alert">{t("photos.error")} {m.error.message}</p>}
          <div><button className="btn" type="submit" disabled={m.isPending || tooBig || busy}>{m.isPending ? t("photos.sending") : t("photos.send")}</button></div>
        </form>
        <aside className="panel panel-mist">
          <h2 style={{ fontSize: "1.25rem" }}>{t("photos.how")}</h2>
          <ol style={{ paddingLeft: 20, margin: 0 }}>
            <li>{t("photos.how1")}</li>
            <li>{t("photos.how2")}</li>
            <li>{t("photos.how3")}</li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
