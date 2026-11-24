import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type Confidence, type HistoryEntry } from "../api";
import { Picture } from "../components/Picture";
import { useTitle } from "../util";

const CONFIDENCE: Record<Confidence, { label: string; te: string; help: string }> = {
  recorded: { label: "Recorded", te: "నమోదైనది", help: "Found in official records, gazetteers or government notifications." },
  reported: { label: "Reported", te: "ప్రచురితం", help: "From published secondary sources; not yet checked against primary records." },
  tradition: { label: "Local tradition", te: "స్థానిక కథనం", help: "A popular or oral account without a documentary source." },
};

export function About() {
  useTitle("About Us");
  const history = useQuery({ queryKey: ["history"], queryFn: api.history });
  const h = history.data;

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / About Us</nav>

      <header style={{ maxWidth: 760 }}>
        <p className="eyebrow">About Pattikonda</p>
        <h1>Pattikonda, then and now</h1>
        <p className="te" lang="te" style={{ fontSize: "1.25rem" }}>పత్తికొండ — అప్పుడు, ఇప్పుడు</p>
        <p style={{ fontSize: "1.125rem" }}>
          A town in Kurnool district, Andhra Pradesh, known today for its tomato market. Below is what we can
          document about its past. Every statement lists its sources and is labelled by how firmly it is supported.
        </p>
      </header>

      <details className="panel panel-mist" style={{ maxWidth: 760, marginTop: 16 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 44, display: "flex", alignItems: "center" }}>How we label history</summary>
        <ul className="legend">
          {(Object.keys(CONFIDENCE) as Confidence[]).map((c) => (
            <li key={c}><Badge c={c} /> {CONFIDENCE[c].help}</li>
          ))}
        </ul>
      </details>

      {history.isLoading && <div className="skeleton" style={{ height: 240, marginTop: 32 }} aria-hidden="true" />}
      {history.isError && <p className="error-box" style={{ marginTop: 32 }}>Couldn’t load the history right now.</p>}

      {h && h.name.length > 0 && (
        <section className="section" aria-labelledby="name-h">
          <h2 id="name-h">How the name came <span className="te" lang="te" style={{ fontSize: "1rem" }}>· పేరు ఎలా వచ్చింది</span></h2>
          <p className="muted" style={{ maxWidth: 760 }}>
            No source we have found settles where the name comes from. These are the accounts we know of.
          </p>
          <div className="grid" style={{ marginTop: 16 }}>
            {h.name.map((e) => <EntryCard key={e.id} e={e} />)}
          </div>
        </section>
      )}

      {h && h.timeline.length > 0 && (
        <section className="section" aria-labelledby="time-h">
          <h2 id="time-h">Through the years <span className="te" lang="te" style={{ fontSize: "1rem" }}>· కాలక్రమం</span></h2>
          <ol className="timeline">
            {h.timeline.map((e) => (
              <li key={e.id}>
                <p className="period">{e.period_label ?? "Undated"}</p>
                <EntryCard e={e} plain />
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="section" aria-labelledby="old-h">
        <h2 id="old-h">Old photographs <span className="te" lang="te" style={{ fontSize: "1rem" }}>· పాత ఫోటోలు</span></h2>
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
                      Photo: {p.credit}
                      {p.source_url && <> · <a href={p.source_url} target="_blank" rel="noopener noreferrer">source</a></>}
                    </p>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ maxWidth: 760 }}>
            We haven’t published any old photographs yet. We only show real photos whose owners have given permission.
          </p>
        )}
        <div className="merchant-cta" style={{ marginTop: 24 }}>
          <p>
            <strong>Do you have old photos of Pattikonda?</strong> The market, bus stand, temples, schools, festivals,
            family studio portraits: anything from before about 2000. We’ll credit you and return the originals.
          </p>
          <Link className="btn" to="/contact?type=photo&old=1">Share an old photo</Link>
        </div>
      </section>

      <section className="section" aria-labelledby="help-h" style={{ maxWidth: 760 }}>
        <h2 id="help-h">Help us get the history right</h2>
        <p>
          If you know the story of the name from elders, have a copy of an old record, or can point to an
          inscription or document, please tell us. An editor checks every contribution and cites it before
          anything changes here.
        </p>
        <Link className="btn btn-secondary" to="/contact?type=other&topic=history">Send a correction or source</Link>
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
  return <span className={`tag conf-${c}`} title={CONFIDENCE[c].help}>{CONFIDENCE[c].label}</span>;
}

function EntryCard({ e, plain = false }: { e: HistoryEntry; plain?: boolean }) {
  return (
    <article className={plain ? "history-entry" : "panel history-entry"}>
      {e.photo && (
        <figure style={{ margin: "0 0 12px" }}>
          <div className="card-media archive-media" style={{ borderRadius: 8, overflow: "hidden" }}>
            <Picture photo={e.photo} sizes="(min-width: 600px) 480px, 100vw" />
          </div>
          <figcaption className="credit">{e.photo.taken_label && `${e.photo.taken_label} · `}Photo: {e.photo.credit}</figcaption>
        </figure>
      )}
      <div className="btn-row" style={{ alignItems: "center", marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{e.title_en}</h3>
        <Badge c={e.confidence} />
      </div>
      {e.title_te && <p className="te" lang="te" style={{ margin: "0 0 8px" }}>{e.title_te}</p>}
      <p>{e.body_en}</p>
      {e.body_te && <p lang="te" className="te-body">{e.body_te}</p>}
      <details className="sources">
        <summary>Sources ({e.sources.length})</summary>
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
