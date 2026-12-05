import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import type { PlaceDetail } from "../api";
import { useLang } from "../i18n";
import { AdSlot } from "./AdSlot";
import { HoursList, TimingsSource } from "./HoursList";
import { OpenBadge } from "./OpenBadge";
import { PlaceOffers } from "../pages/Business";
import { trackTap } from "./Promo";
import { EnquiryForm, HallAvailability, WEDDING_CATEGORIES } from "../pages/Weddings";
import { Picture } from "./Picture";
import { formatDate, formatShow, isStale, telHref, waNumber } from "../util";
import { withOoru } from "../ooru";
import { request } from "../api";
import { contestDevice } from "./contest";

const SECTION = {
  shops: { key: "nav.shops", to: "/shops" },
  education: { key: "cat.education", to: "/education" },
  movies: { key: "cat.movies", to: "/cinemas" },
  landmarks: { key: "nav.home", to: "/" },
  services: { key: "nav.home", to: "/" },
  visit: { key: "nav.visit", to: "/visit" },
} as const;

/** The single listing template used by every place page and by the owner's private preview. */
export function PlaceView({ place, preview = false }: { place: PlaceDetail; preview?: boolean }) {
  const { t, pick, lang, locale } = useLang();
  const section = place.category.slug === "pattikonda-temples" ? { key: "nav.temples" as const, to: "/temples" } : SECTION[place.category.group];
  const tr = place.travel;
  const rituals = (lang === "te" && tr?.rituals_te?.length ? tr.rituals_te : tr?.rituals_en) ?? [];
  const name = pick(place.name_en, place.name_te);
  const otherName = lang === "te" ? place.name_en : place.name_te;
  const photos = place.photos;
  const [active, setActive] = useState(0);
  const swipeX = useRef<number | null>(null);
  const step = (d: number) => setActive((i) => (i + d + photos.length) % photos.length);
  const main = photos[active];
  const products = photos.filter((p) => p.kind === "product");

  const shareText = [
    place.name_en + (place.name_te ? ` (${place.name_te})` : ""),
    place.landmark && `${t("place.near")}: ${place.landmark}`,
    place.directions_url && `${t("place.directions")}: ${place.directions_url}`,
    typeof window !== "undefined" ? window.location.href.split("?")[0] : "",
  ].filter(Boolean).join("\n");

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">{t("nav.home")}</Link> / <Link to={section.to}>{t(section.key)}</Link> / {name}
      </nav>

      {place.is_fictional && (
        <div className="notice" role="note">
          <p><strong>{t("place.demo")}</strong> {t("place.demoText")}</p>
        </div>
      )}
      {preview && (
        <div className="notice notice-info" role="note">
          <p><strong>{t("place.preview")}</strong> {t("place.previewText")}</p>
        </div>
      )}

      <header className="place-head">
        <p className="eyebrow">{pick(place.category.name_en, place.category.name_te)}</p>
        <h1 lang={lang === "te" && place.name_te ? "te" : undefined}>{name}</h1>
        {otherName && otherName !== name && <p className="te" lang={lang === "te" ? "en" : "te"}>{otherName}</p>}
        <div className="btn-row" style={{ alignItems: "center" }}>
          <OpenBadge status={place.open_status} />
          {place.verified && <span className="tag tag-ok">{t("place.checked")}</span>}
          {place.is_fictional && <span className="tag tag-demo">{t("place.sampleListing")}</span>}
        </div>
        {!preview && <PlaceOffers slug={place.slug} />}
        {!preview && WEDDING_CATEGORIES.includes(place.category.slug) && <EnquiryForm slug={place.slug} name={pick(place.name_en, place.name_te)} />}
        {!preview && place.category.slug === "function-halls" && <HallAvailability slug={place.slug} />}
      </header>

      <div className="place-layout">
        <div>
          {main ? (
            <>
              <figure style={{ margin: 0 }}>
                <div className="gallery-main" onPointerDown={(e) => { swipeX.current = e.clientX; }}
                  onPointerUp={(e) => { if (swipeX.current === null || photos.length < 2) return; const dx = e.clientX - swipeX.current; swipeX.current = null; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); }}
                  style={{ touchAction: "pan-y" }}>
                  <div className="fade" key={main.id} style={{ position: "absolute", inset: 0 }}><Picture photo={main} priority={active === 0} sizes="(min-width: 1024px) 760px, 100vw" /></div>
                  {photos.length > 1 && (
                    <>
                      <button type="button" className="gallery-nav prev" onClick={() => step(-1)} aria-label={t("place.prevPhoto")}><span aria-hidden="true">‹</span></button>
                      <button type="button" className="gallery-nav next" onClick={() => step(1)} aria-label={t("place.nextPhoto")}><span aria-hidden="true">›</span></button>
                      <span className="gallery-count" aria-live="polite">{active + 1} / {photos.length}</span>
                    </>
                  )}
                </div>
                <figcaption className="credit" style={{ marginTop: 8 }}>
                  {main.caption && <>{main.caption} · </>}{t("place.photo")}: {main.credit} {main.source_url && <>· <a href={main.source_url} target="_blank" rel="noopener noreferrer">{t("place.photoSource")}</a></>}
                </figcaption>
              </figure>
              {photos.length > 1 && (
                <div className="thumbs" role="group" aria-label={t("place.photos")}>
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

          {tr?.deity_en && <p style={{ fontSize: "1.0625rem" }}><strong>{t("visit.deity")}:</strong> {pick(tr.deity_en, tr.deity_te)}</p>}
          {rituals.length > 0 && (
            <section style={{ marginTop: 24 }} aria-labelledby="rit-h">
              <h2 id="rit-h">{t("tmp.rituals")}</h2>
              <ul className="visit-list">{rituals.map((r) => <li key={r}>{r}</li>)}</ul>
            </section>
          )}
          {tr?.festivals && tr.festivals.length > 0 && (
            <section style={{ marginTop: 24 }} aria-labelledby="fes-h">
              <h2 id="fes-h">{t("visit.festivals")}</h2>
              <ul className="visit-list">{tr.festivals.map((f) => <li key={f.name_en}><strong>{pick(f.name_en, f.name_te)}</strong>{f.when && <span className="muted"> · {f.when}</span>}</li>)}</ul>
            </section>
          )}
          {place.offerings.length > 0 && (
            <section style={{ marginTop: 32 }} aria-labelledby="offer-h">
              <h2 id="offer-h">{t("place.find")}</h2>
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
              <h2 id="shows-h">{t("place.shows")}</h2>
              {place.upcoming_screenings.length > 0 ? (
                <ul className="show-list">
                  {place.upcoming_screenings.map((s) => (
                    <li key={s.id}>
                      <span><strong>{s.film_title}</strong> <span className="muted small">· {s.language}</span></span>
                      <time dateTime={s.starts_at}>{formatShow(s.starts_at, locale)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{t("place.noShows")}</p>
              )}
            </section>
          )}
        </div>

        <aside className="visit" aria-labelledby="visit-h">
          <h2 id="visit-h" style={{ fontSize: "1.25rem" }}>{t("place.visit")}</h2>
          <dl>
            {place.landmark && (<div><dt>{t("place.landmark")}</dt><dd>{place.landmark}</dd></div>)}
            {place.address && (<div><dt>{t("place.address")}</dt><dd>{place.address}</dd></div>)}
            {place.hours.length > 0 && (
              <div>
                <dt>{t("place.hours")}</dt>
                <dd><OpenBadge status={place.open_status} /><div style={{ marginTop: 4 }}><HoursList rows={place.hours} /></div>
                  <TimingsSource travel={tr} temple={place.category.slug === "pattikonda-temples"} /></dd>
              </div>
            )}
            {place.phone && (<div><dt>{t("place.phone")}</dt><dd>{place.phone}</dd></div>)}
            {place.last_checked && (<div><dt>{t("place.lastChecked")}</dt><dd>{formatDate(place.last_checked, locale)}
              {place.confirmed_by_residents && <span className="small block muted">✅ {lang === "kn" ? "ನಿವಾಸಿಗಳು ದೃಢಪಡಿಸಿದ್ದಾರೆ" : pick("Confirmed by residents", "నివాసితులు ధృవీకరించారు")}</span>}
              {isStale(place.last_checked) && <span className="small block" style={{ color: "var(--color-tomato-700, #b91c1c)" }}>⚠️ {t("place.stale")}</span>}</dd></div>)}
          </dl>
          {place.source?.includes("openstreetmap.org/") && (
            <p className="small muted" style={{ marginTop: 8 }}>🗺️ <a href={place.source.slice(place.source.indexOf("https://"))} target="_blank" rel="noopener noreferrer">
              Map data © OpenStreetMap contributors</a></p>)}
          <ContactActions place={place} />
          <div style={{ marginTop: 16 }}>
            <a
              className="btn btn-quiet"
              style={{ width: "100%" }}
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("place.share")}
            </a>
          </div>
          {!preview && <StillRight place={place} />}
          {!preview && (
            <p className="small" style={{ marginTop: 16, marginBottom: 0 }}>
              {t("place.wrong")} <Link to={`/contact?type=correction&place=${encodeURIComponent(place.slug)}`}>{t("footer.report")}</Link>
            </p>
          )}
        </aside>
      </div>
      {!preview && <AdSlot placement="listing" />}
    </div>
  );
}

/** Call, WhatsApp and Directions appear only when the business has supplied those details. */
function ContactActions({ place }: { place: PlaceDetail }) {
  const { t } = useLang();
  const actions = [
    place.phone && { label: t("place.call"), href: telHref(place.phone) },
    place.whatsapp && { label: t("place.whatsapp"), href: `https://wa.me/${waNumber(place.whatsapp)}`, external: true },
    place.directions_url && { label: t("place.directions"), href: place.directions_url, external: true },
  ].filter(Boolean) as { label: string; href: string; external?: boolean }[];

  if (actions.length === 0) {
    return (
      <>
        <div className="btn-row">
          {place.is_fictional && [t("place.call"), t("place.whatsapp"), t("place.directions")].map((l) => (
            <span key={l} className="btn btn-secondary" aria-disabled="true">{l}</span>
          ))}
        </div>
        <p className="disabled-note">
          {place.is_fictional ? t("place.demoButtons") : t("place.noContact")}
        </p>
      </>
    );
  }
  return (
    <>
      <div className="btn-row">
        {actions.map((a, i) => (
          <a key={a.label} className={`btn${i === 0 ? "" : " btn-secondary"}`} href={a.href}
            onClick={() => trackTap("place", place.id)}
            {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {a.label}
          </a>
        ))}
      </div>
      <UpiPay place={place} />
    </>
  );
}

/** "Pay by UPI": opens any UPI app on a phone; the QR code is for paying from another phone. */
function UpiPay({ place }: { place: PlaceDetail }) {
  const { pick } = useLang();
  if (!place.upi_link || !place.upi_id) return null;
  return (
    <details className="upi-pay">
      <summary>₹ {pick("Pay by UPI", "UPI తో చెల్లించండి")}</summary>
      <div className="upi-body">
        <a className="btn" href={place.upi_link}>{pick("Open UPI app", "UPI యాప్ తెరవండి")}</a>
        <img src={withOoru(`/api/places/${encodeURIComponent(place.slug)}/upi.svg`)} width={180} height={180} loading="lazy"
          alt={pick(`UPI QR code for ${place.name_en}`, `${place.name_te ?? place.name_en} UPI QR కోడ్`)} />
        <p className="small">UPI ID: <strong>{place.upi_id}</strong></p>
        <p className="small muted">{pick("Check the shop's name in your UPI app before you pay. The site doesn't handle the money; it goes straight to the shop.",
          "చెల్లించే ముందు మీ UPI యాప్‌లో దుకాణం పేరు సరిచూసుకోండి. డబ్బు నేరుగా దుకాణానికే వెళ్తుంది; సైట్ దాన్ని తాకదు.")}</p>
      </div>
    </details>
  );
}

/* "Is this still right?": shown on listings not checked for 90 days. Three phones confirming renew the
   last-checked date (server rules in app/routers/confirm.py); "No" leads to the correction form. */
function StillRight({ place }: { place: PlaceDetail }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const key = `mana-ooru-confirmed:${place.slug}`;
  const [done, setDone] = useState<null | "thanks" | "renewed">(() => { try { return localStorage.getItem(key) ? "thanks" : null; } catch { return null; } });
  const old = !place.last_checked || Date.now() - new Date(`${place.last_checked}T12:00:00+05:30`).getTime() > 90 * 86_400_000;
  if (!old && done !== "renewed") return null;
  if (done) return (
    <p className="small still-right done" role="status">✅ {done === "renewed"
      ? say("Thank you! Enough neighbours confirmed it: marked as checked today.", "ధన్యవాదాలు! సరిపడా మంది ధృవీకరించారు: ఈరోజు సరిచూసినట్లు గుర్తించాం.", "ಧನ್ಯವಾದ! ಸಾಕಷ್ಟು ಜನ ದೃಢಪಡಿಸಿದರು: ಇಂದು ಪರಿಶೀಲಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.")
      : say("Thank you for checking.", "సరిచూసినందుకు ధన్యవాదాలు.", "ಪರಿಶೀಲಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ.")}</p>);
  const yes = async () => {
    try {
      const r = await request<{ renewed: boolean }>(`/places/${encodeURIComponent(place.slug)}/confirm`, { body: { device: contestDevice() } });
      try { localStorage.setItem(key, "1"); } catch { /* private mode */ }
      setDone(r.renewed ? "renewed" : "thanks");
    } catch { setDone("thanks"); }
  };
  return (
    <div className="still-right">
      <p className="small"><strong>{say("Is this still right?", "ఇది ఇంకా సరైనదేనా?", "ಇದು ಇನ್ನೂ ಸರಿಯೇ?")}</strong>{" "}
        {say("Phone, timings and place: tell your neighbours it's correct.", "ఫోన్, సమయాలు, స్థలం: సరైనదేనని పొరుగువారికి చెప్పండి.", "ಫೋನ್, ಸಮಯ, ಸ್ಥಳ: ಸರಿಯಿದೆ ಎಂದು ನೆರೆಹೊರೆಯವರಿಗೆ ತಿಳಿಸಿ.")}</p>
      <div className="btn-row">
        <button type="button" className="btn btn-quiet" onClick={yes}>✅ {say("Yes, still right", "అవును, సరైనదే", "ಹೌದು, ಸರಿಯಿದೆ")}</button>
        <Link className="btn btn-quiet" to={`/contact?type=correction&place=${encodeURIComponent(place.slug)}`}>✏️ {say("Something changed", "ఏదో మారింది", "ಏನೋ ಬದಲಾಗಿದೆ")}</Link>
      </div>
    </div>);
}
