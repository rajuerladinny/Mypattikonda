import { useState } from "react";
import { Link } from "react-router-dom";
import type { PlaceDetail } from "../api";
import { Picture } from "./Picture";
import { formatDate, formatShow, telHref, waNumber } from "../util";

const SECTION: Record<string, { label: string; to: string }> = {
  shops: { label: "Shop Listings", to: "/shops" },
  education: { label: "Education", to: "/education" },
  movies: { label: "Movies", to: "/cinemas" },
  landmarks: { label: "Places", to: "/search" },
  services: { label: "Places", to: "/search" },
};

/** The single listing template used by every place page and by the owner's private preview. */
export function PlaceView({ place, preview = false }: { place: PlaceDetail; preview?: boolean }) {
  const section = SECTION[place.category.group];
  const photos = place.photos;
  const [active, setActive] = useState(0);
  const main = photos[active];
  const products = photos.filter((p) => p.kind === "product");

  const shareText = [
    place.name_en + (place.name_te ? ` (${place.name_te})` : ""),
    place.landmark && `Near: ${place.landmark}`,
    place.directions_url && `Directions: ${place.directions_url}`,
    typeof window !== "undefined" ? window.location.href.split("?")[0] : "",
  ].filter(Boolean).join("\n");

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to={section.to}>{section.label}</Link> / {place.name_en}
      </nav>

      {place.is_fictional && (
        <div className="notice" role="note">
          <p><strong>Demo — this shop is fictional.</strong> It shows what a shop owner’s page looks like. Hours, landmark and products are sample content.</p>
        </div>
      )}
      {preview && (
        <div className="notice notice-info" role="note">
          <p><strong>Private preview.</strong> Only people with this link can see the draft. It is not in the directory yet.</p>
        </div>
      )}

      <header className="place-head">
        <p className="eyebrow">{place.category.name_en}{place.category.name_te && <span lang="te"> · {place.category.name_te}</span>}</p>
        <h1>{place.name_en}</h1>
        {place.name_te && <p className="te" lang="te">{place.name_te}</p>}
        <div className="btn-row" style={{ alignItems: "center" }}>
          {place.verified && <span className="tag tag-ok">Checked by editors</span>}
          {place.is_fictional && <span className="tag tag-demo">Sample listing</span>}
        </div>
      </header>

      <div className="place-layout">
        <div>
          {main ? (
            <>
              <figure style={{ margin: 0 }}>
                <div className="gallery-main">
                  <Picture photo={main} priority sizes="(min-width: 1024px) 760px, 100vw" />
                </div>
                <figcaption className="credit" style={{ marginTop: 8 }}>
                  {main.caption && <>{main.caption} · </>}Photo: {main.credit}
                </figcaption>
              </figure>
              {photos.length > 1 && (
                <div className="thumbs" role="group" aria-label="Photos">
                  {photos.map((p, i) => (
                    <button key={p.id} type="button" aria-pressed={i === active} aria-label={`Show photo ${i + 1}: ${p.alt}`} onClick={() => setActive(i)}>
                      <img src={p.variants[0]?.url ?? p.src} alt="" width={88} height={66} loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : null}

          {place.summary && <p style={{ fontSize: "1.125rem", marginTop: main ? 24 : 0 }}>{place.summary}</p>}
          {place.description && <p>{place.description}</p>}

          {place.offerings.length > 0 && (
            <section style={{ marginTop: 32 }} aria-labelledby="offer-h">
              <h2 id="offer-h">What you’ll find</h2>
              <ul className="offerings">
                {place.offerings.map((o, i) => {
                  const photo = products[i];
                  return (
                    <li key={o.title} className="offering">
                      {photo && (
                        <div className="card-media" style={{ borderRadius: 8, overflow: "hidden", marginBottom: 12 }}>
                          <Picture photo={photo} sizes="(min-width: 600px) 240px, 100vw" />
                        </div>
                      )}
                      <h3>{o.title}</h3>
                      {o.description && <p className="muted" style={{ margin: 0 }}>{o.description}</p>}
                      {o.items.length > 0 && <ul>{o.items.map((it) => <li key={it}>{it}</li>)}</ul>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {place.category.group === "movies" && (
            <section style={{ marginTop: 32 }} aria-labelledby="shows-h">
              <h2 id="shows-h">Upcoming shows</h2>
              {place.upcoming_screenings.length > 0 ? (
                <ul className="show-list">
                  {place.upcoming_screenings.map((s) => (
                    <li key={s.id}>
                      <span><strong>{s.film_title}</strong> <span className="muted small">· {s.language}</span></span>
                      <time dateTime={s.starts_at}>{formatShow(s.starts_at)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No confirmed shows listed. Check at the theatre.</p>
              )}
            </section>
          )}
        </div>

        <aside className="visit" aria-labelledby="visit-h">
          <h2 id="visit-h" style={{ fontSize: "1.25rem" }}>Plan your visit</h2>
          <dl>
            {place.landmark && (<div><dt>Nearby landmark</dt><dd>{place.landmark}</dd></div>)}
            {place.address && (<div><dt>Address</dt><dd>{place.address}</dd></div>)}
            {place.hours.length > 0 && (
              <div>
                <dt>Hours</dt>
                <dd><ul className="hours">{place.hours.map((h) => <li key={h.label}><span>{h.label}</span><span>{h.value}</span></li>)}</ul></dd>
              </div>
            )}
            {place.phone && (<div><dt>Phone</dt><dd>{place.phone}</dd></div>)}
            {place.last_checked && (<div><dt>Last checked</dt><dd>{formatDate(place.last_checked)}</dd></div>)}
          </dl>
          <ContactActions place={place} />
          <div style={{ marginTop: 16 }}>
            <a
              className="btn btn-quiet"
              style={{ width: "100%" }}
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Share on WhatsApp
            </a>
          </div>
          {!preview && (
            <p className="small" style={{ marginTop: 16, marginBottom: 0 }}>
              Something wrong? <Link to={`/contact?type=correction&place=${encodeURIComponent(place.slug)}`}>Report a change</Link>
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Call, WhatsApp and Directions appear only when the business has supplied those details. */
function ContactActions({ place }: { place: PlaceDetail }) {
  const actions = [
    place.phone && { label: "Call", href: telHref(place.phone) },
    place.whatsapp && { label: "WhatsApp", href: `https://wa.me/${waNumber(place.whatsapp)}`, external: true },
    place.directions_url && { label: "Directions", href: place.directions_url, external: true },
  ].filter(Boolean) as { label: string; href: string; external?: boolean }[];

  if (actions.length === 0) {
    return (
      <>
        <div className="btn-row">
          {place.is_fictional && ["Call", "WhatsApp", "Directions"].map((l) => (
            <span key={l} className="btn btn-secondary" aria-disabled="true">{l}</span>
          ))}
        </div>
        <p className="disabled-note">
          {place.is_fictional
            ? "On a live page these buttons work once the shop supplies a phone number, WhatsApp number and map location."
            : "Contact details haven’t been supplied yet."}
        </p>
      </>
    );
  }
  return (
    <div className="btn-row">
      {actions.map((a, i) => (
        <a key={a.label} className={`btn${i === 0 ? "" : " btn-secondary"}`} href={a.href}
          {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {a.label}
        </a>
      ))}
    </div>
  );
}
