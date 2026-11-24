import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type Confidence, type HistoryEntry } from "../api";
import { Picture } from "../components/Picture";
import { useLang } from "../i18n";
import { useTitle } from "../util";

const CONFIDENCE: Confidence[] = ["recorded", "reported", "tradition"];

export function About() {
  const { t, lang } = useLang();
  useTitle(t("nav.about"));
  const history = useQuery({ queryKey: ["history"], queryFn: api.history });
  const h = history.data;

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.about")}</nav>

      <header style={{ maxWidth: 760 }}>
        <p className="eyebrow">{t("about.eyebrow")}</p>
        <h1>{t("about.title")}</h1>
        {lang === "en" && <p className="te" lang="te" style={{ fontSize: "1.25rem" }}>పత్తికొండ — అప్పుడు, ఇప్పుడు</p>}
        <p style={{ fontSize: "1.125rem" }}>{t("about.intro")}</p>
      </header>

      <details className="panel panel-mist" style={{ maxWidth: 760, marginTop: 16 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 44, display: "flex", alignItems: "center" }}>{t("about.labels")}</summary>
        <ul className="legend">
          {CONFIDENCE.map((c) => (
            <li key={c}><Badge c={c} /> {t(`conf.${c}.help`)}</li>
          ))}
        </ul>
      </details>

      {history.isLoading && <div className="skeleton" style={{ height: 240, marginTop: 32 }} aria-hidden="true" />}
      {history.isError && <p className="error-box" style={{ marginTop: 32 }}>{t("err.load")}</p>}

      {h && h.name.length > 0 && (
        <section className="section" aria-labelledby="name-h">
          <h2 id="name-h">{t("about.name")}</h2>
          <p className="muted" style={{ maxWidth: 760 }}>{t("about.nameIntro")}</p>
          <div className="grid" style={{ marginTop: 16 }}>
            {h.name.map((e) => <EntryCard key={e.id} e={e} />)}
          </div>
        </section>
      )}

      {h && h.timeline.length > 0 && (
        <section className="section" aria-labelledby="time-h">
          <h2 id="time-h">{t("about.timeline")}</h2>
          <ol className="timeline">
            {h.timeline.map((e) => (
              <li key={e.id}>
                <p className="period">{e.period_label ?? t("about.undated")}</p>
                <EntryCard e={e} plain />
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="section" aria-labelledby="old-h">
        <h2 id="old-h">{t("about.oldPhotos")}</h2>
        {h && h.archive_photos.length > 0 ? (
          <ul className="grid grid-3 archive">
            {h.archive_photos.map((p) => (
              <li key={p.id}>
                <figure>
                  <div className="card-media archive-media"><Picture photo={p} sizes="(min-width: 1024px) 380px, (min-width: 600px) 50vw, 100vw" /></div>
                  <figcaption>
                    {p.taken_label && <strong>{p.taken_label}</strong>}
                    {p.caption && <p style={{ margin: "4px 0" }}>{p.caption}</p>}
                    <p className="credit">
                      {t("place.photo")}: {p.credit}
                      {p.source_url && <> · <a href={p.source_url} target="_blank" rel="noopener noreferrer">source</a></>}
                    </p>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ maxWidth: 760 }}>{t("about.noPhotos")}</p>
        )}
        <div className="merchant-cta" style={{ marginTop: 24 }}>
          <p><strong>{t("about.havePhotos")}</strong> {t("about.havePhotosText")}</p>
          <Link className="btn" to="/share-photos">{t("about.sharePhoto")}</Link>
        </div>
      </section>

      <section className="section" aria-labelledby="help-h" style={{ maxWidth: 760 }}>
        <h2 id="help-h">{t("about.help")}</h2>
        <p>{t("about.helpText")}</p>
        <Link className="btn btn-secondary" to="/contact?type=other&topic=history">{t("about.sendSource")}</Link>
      </section>

      <section className="section" aria-labelledby="us-h" style={{ maxWidth: 760 }}>
        <h2 id="us-h">About this guide</h2>
        <h3>Who maintains it</h3>
        <p>A small team of local volunteers and editors. Editors review every listing and every suggestion before anything is published.</p>
        <h3>Area covered</h3>
        <p>Pattikonda town and the roads leading into it. Nearby villages are added when residents suggest places and an editor can check them.</p>
        <h3>How listings are checked</h3>
        <ul>
          <li>An editor confirms each listing against a local source — a visit, a phone call to the business, or a public notice.</li>
          <li>Each page shows a <strong>last checked</strong> date. “Checked by editors” appears only after that review.</li>
          <li>Shop owners can pay for a maintained page. Payment never earns a “checked” label on its own.</li>
          <li>Photos appear only with the photographer’s recorded permission and credit.</li>
        </ul>
        <h3>How to contribute</h3>
        <div className="btn-row">
          <Link className="btn" to="/contact?type=new_listing">Suggest a listing</Link>
          <Link className="btn btn-secondary" to="/contact?type=correction">Correct a location</Link>
          <Link className="btn btn-secondary" to="/contact?type=photo">Offer a landmark photo</Link>
        </div>
      </section>
    </div>
  );
}

function Badge({ c }: { c: Confidence }) {
  const { t } = useLang();
  return <span className={`tag conf-${c}`} title={t(`conf.${c}.help`)}>{t(`conf.${c}`)}</span>;
}

function EntryCard({ e, plain = false }: { e: HistoryEntry; plain?: boolean }) {
  const { t, lang, pick } = useLang();
  const title = pick(e.title_en, e.title_te);
  const body = pick(e.body_en, e.body_te);
  const otherTitle = lang === "te" ? e.title_en : e.title_te;
  const otherBody = lang === "te" ? e.body_en : e.body_te;
  return (
    <article className={plain ? "history-entry" : "panel history-entry"}>
      {e.photo && (
        <figure style={{ margin: "0 0 12px" }}>
          <div className="card-media archive-media" style={{ borderRadius: 8, overflow: "hidden" }}>
            <Picture photo={e.photo} sizes="(min-width: 600px) 480px, 100vw" />
          </div>
          <figcaption className="credit">{e.photo.taken_label && `${e.photo.taken_label} · `}{t("place.photo")}: {e.photo.credit}</figcaption>
        </figure>
      )}
      <div className="btn-row" style={{ alignItems: "center", marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <Badge c={e.confidence} />
      </div>
      {otherTitle && otherTitle !== title && <p className="te" lang={lang === "te" ? "en" : "te"} style={{ margin: "0 0 8px" }}>{otherTitle}</p>}
      <p>{body}</p>
      {otherBody && otherBody !== body && <p lang={lang === "te" ? "en" : "te"} className="te-body">{otherBody}</p>}
      <details className="sources">
        <summary>{t("about.sources")} ({e.sources.length})</summary>
        <ol>
          {e.sources.map((s) => (
            <li key={s.title}>
              {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}
              {s.note && <span className="muted"> — {s.note}</span>}
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}
