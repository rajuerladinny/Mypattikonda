import { BusinessLookup } from "../components/LocalOnboarding";
import { useOoru } from "../ooru";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { SampleShopLink } from "../components/SampleShopLink";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function ListYourShop() {
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  useTitle(t("ls.title"));
  const navigate = useNavigate();
  const cats = useQuery({ queryKey: ["categories", "shops"], queryFn: () => api.categories("shops") });
  const [f, setF] = useState({
    owner_name: "", owner_phone: "", owner_email: "", shop_name_en: "", shop_name_te: "", category_slug: "",
    landmark: "", address: "", phone: "", whatsapp: "", summary: "", hours: "", offerings: "", website: "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: api.apply,
    onSuccess: (d) => navigate(`/list-your-shop/preview/${d.preview_token}`),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate({
      ...f,
      owner_email: f.owner_email || null,
      shop_name_te: f.shop_name_te || null,
      hours: f.hours.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const [label, ...rest] = l.split(":");
        return { label: label.trim(), value: rest.join(":").trim() || "—" };
      }),
      offerings: f.offerings.split("\n").map((l) => l.trim()).filter(Boolean).map((title) => ({ title, items: [] })),
    });
  };

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/shops">{t("nav.shops")}</Link> / {t("ls.title")}</nav>
      <h1>{t("ls.title")}</h1>
      {town.slug === "bengaluru" && <BusinessLookup/>}
      <div className="split" style={{ alignItems: "start" }}>
        <form className="form" onSubmit={submit}>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 16 }}>
            <legend><h2 style={{ fontSize: "1.25rem" }}>{t("ls.yourShop")}</h2></legend>
            <Field id="shop_name_en" label={t("ls.nameEn")} value={f.shop_name_en} onChange={set("shop_name_en")} required />
            <Field id="shop_name_te" label={town.second_lang==="kn" ? (lang==="kn" ? "ಅಂಗಡಿ ಹೆಸರು (ಕನ್ನಡ)" : "Shop name (Kannada)") : town.second_lang === "hi" ? "Shop name (Hindi)" : t("ls.nameTe")} value={f.shop_name_te} onChange={set("shop_name_te")} lang={town.second_lang ?? "te"} optional optionalLabel={t("optional")} />
            <div className="field">
              <label htmlFor="category_slug">{t("ls.type")}</label>
              <select id="category_slug" value={f.category_slug} onChange={set("category_slug")} required>
                <option value="">{t("ls.choose")}</option>
                {cats.data?.map((c) => <option key={c.slug} value={c.slug}>{pick(c.name_en, c.name_te)}</option>)}
              </select>
            </div>
            <Field id="landmark" label={t("ls.landmark")} help={t("ls.landmarkHelp")} value={f.landmark} onChange={set("landmark")} required />
            <Field id="address" label={t("ls.address")} value={f.address} onChange={set("address")} optional optionalLabel={t("optional")} />
            <Field id="phone" label={t("ls.phone")} value={f.phone} onChange={set("phone")} type="tel" optional optionalLabel={t("optional")} />
            <Field id="whatsapp" label={t("ls.whatsapp")} value={f.whatsapp} onChange={set("whatsapp")} type="tel" optional optionalLabel={t("optional")} />
            <Field id="summary" label={t("ls.summary")} value={f.summary} onChange={set("summary")} optional optionalLabel={t("optional")} />
            <div className="field">
              <label htmlFor="hours">{t("ls.hours")} <span className="muted">{t("optional")}</span></label>
              <p className="help">{t("ls.hoursHelp")}</p>
              <textarea id="hours" value={f.hours} onChange={set("hours")} style={{ minHeight: 96 }} />
            </div>
            <div className="field">
              <label htmlFor="offerings">{t("ls.sell")} <span className="muted">{t("optional")}</span></label>
              <p className="help">{t("ls.sellHelp")}</p>
              <textarea id="offerings" value={f.offerings} onChange={set("offerings")} style={{ minHeight: 96 }} />
            </div>
          </fieldset>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 16 }}>
            <legend><h2 style={{ fontSize: "1.25rem" }}>{t("ls.aboutYou")}</h2></legend>
            <p className="help">{t("ls.aboutYouHelp")}</p>
            <Field id="owner_name" label={t("ls.yourName")} value={f.owner_name} onChange={set("owner_name")} required autoComplete="name" />
            <Field id="owner_phone" label={t("ls.yourPhone")} value={f.owner_phone} onChange={set("owner_phone")} type="tel" required autoComplete="tel" />
            <Field id="owner_email" label={t("ls.yourEmail")} value={f.owner_email} onChange={set("owner_email")} type="email" optional optionalLabel={t("optional")} autoComplete="email" />
          </fieldset>
          <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
          {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
          <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? t("ls.saving") : t("ls.save")}</button></div>
        </form>
        <aside className="panel panel-mist">
          <h2 style={{ fontSize: "1.25rem" }}>{t("ls.how")}</h2>
          <ol style={{ paddingLeft: 20 }}>
            <li>{t("ls.how1")}</li>
            <li>{t("ls.how2")}</li>
            <li>{t("ls.how3")}</li>
          </ol>
          <p>{t("ls.offer")}</p>
          <p className="small muted">{t("ls.noBadge")}</p>
          <SampleShopLink>{t("ls.seeDemo")}</SampleShopLink>
        </aside>
      </div>
    </div>
  );
}

function Field(props: {
  id: string; label: string; value: string; onChange: (e: { target: { value: string } }) => void;
  required?: boolean; optional?: boolean; optionalLabel?: string; help?: string; type?: string; lang?: string; autoComplete?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label} {props.optional && <span className="muted">{props.optionalLabel}</span>}</label>
      {props.help && <p className="help" id={`${props.id}-help`}>{props.help}</p>}
      <input id={props.id} className="input" type={props.type ?? "text"} value={props.value} onChange={props.onChange}
        required={props.required} lang={props.lang} autoComplete={props.autoComplete}
        aria-describedby={props.help ? `${props.id}-help` : undefined} />
    </div>
  );
}
