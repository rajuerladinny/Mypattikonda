import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { formatDate, telHref, useTitle } from "../util";

export function Emergency() {
  const { t, pick, lang, locale } = useLang();
  useTitle(t("emg.title"));
  const numbers = useQuery({ queryKey: ["numbers"], queryFn: api.numbers });
  const pharmacies = useQuery({ queryKey: ["places", { category: ["pharmacies"], open: true }],
    queryFn: () => api.places({ category: ["pharmacies"], open_now: "true", limit: 20 }) });
  const local = useQuery({ queryKey: ["places", { category: ["hospitals", "police"] }],
    queryFn: () => api.places({ category: ["hospitals", "police"], limit: 30 }) });
  const emergency = numbers.data?.filter((n) => n.is_emergency) ?? [];
  const helplines = numbers.data?.filter((n) => !n.is_emergency) ?? [];
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.emergency")}</nav>
      <h1>{t("emg.title")}</h1>
      <p style={{ fontSize: "1.0625rem", maxWidth: 720 }}>{t("emg.intro")}</p>
      {numbers.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      <ul className="dial-grid">
        {emergency.map((n) => (
          <li key={n.id}>
            <a className="dial dial-emergency" href={telHref(n.number)} aria-label={`${t("emg.call", { n: n.number })}: ${pick(n.label_en, n.label_te)}`}>
              <span className="dial-num">{n.number}</span>
              <span className="dial-label" lang={lang === "te" && n.label_te ? "te" : undefined}>{pick(n.label_en, n.label_te)}</span>
            </a>
          </li>
        ))}
      </ul>
      {helplines.length > 0 && (
        <section className="section" aria-labelledby="help-h">
          <h2 id="help-h">{t("emg.helplines")}</h2>
          <ul className="dial-list">
            {helplines.map((n) => (
              <li key={n.id}>
                <div>
                  <strong>{pick(n.label_en, n.label_te)}</strong>
                  {(n.note_en || n.note_te) && <p className="small muted" style={{ margin: 0 }}>{pick(n.note_en ?? "", n.note_te)}</p>}
                  {n.checked_on && <p className="small muted" style={{ margin: 0 }}>✓ {t("emg.checked", { d: formatDate(n.checked_on, locale) })}</p>}
                </div>
                <a className="btn" href={telHref(n.number)} aria-label={t("emg.call", { n: n.number })}>{n.number}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="section" aria-labelledby="ph-h">
        <h2 id="ph-h">{t("emg.pharmacyOpen")}</h2>
        {pharmacies.data && (pharmacies.data.items.length > 0
          ? <ul className="cards-grid grid-3">{pharmacies.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
          : <p className="panel panel-mist">{t("emg.noPharmacy")}</p>)}
      </section>
      {local.data && local.data.items.length > 0 && (
        <section className="section" aria-labelledby="loc-h">
          <h2 id="loc-h">{t("emg.local")}</h2>
          <ul className="cards-grid grid-3">{local.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
        </section>
      )}
      <p><Link className="btn btn-secondary" to="/doctors">{t("doc.title")}</Link></p>
      <p className="small muted">{t("emg.check")} <Link to="/contact?type=correction">{t("footer.report")}</Link></p>
    </div>
  );
}
