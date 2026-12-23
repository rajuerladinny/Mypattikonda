import { Img } from "./lowData";
import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import type { PlaceDetail } from "../api";
import { useLang } from "../i18n";
import { AdSlot } from "./AdSlot";
import { HoursList, TimingsSource } from "./HoursList";
import { OpenBadge } from "./OpenBadge";
import { PlaceOffers } from "../pages/Business";
import { ShopItems } from "./ShopStock";
import { trackTap } from "./Promo";
import { EnquiryForm, HallAvailability, WEDDING_CATEGORIES } from "../pages/Weddings";
import { Picture } from "./Picture";
import { formatDate, formatShow, isStale, telHref, waNumber } from "../util";
import { withOoru } from "../ooru";
import { ConfirmedByResidents, StillRight } from "./stillRight";
import { ApartmentOverview } from "./ApartmentOverview";
import { request } from "../api";
import { contestDevice } from "./contest";
import { thisPageLink } from "./shareLink";

const SECTION = {
  shops: { key: "nav.shops", to: "/shops" },
  education: { key: "cat.education", to: "/education" },
  movies: { key: "cat.movies", to: "/cinemas" },
  landmarks: { key: "nav.home", to: "/" },
  services: { key: "nav.home", to: "/" },
  visit: { key: "nav.visit", to: "/visit" },
} as const;

/** Public offices: nobody owns them, so there is no "Is this your business?" (the server refuses such claims too). */
const PUBLIC_OFFICES = new Set(["government-offices", "police", "post-offices", "sachivalayam"]);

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
    thisPageLink(lang),
  ].filter(Boolean).join("\n");

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">{t("nav.home")}</Link> / {section.to === "/"
          ? <Link to="/directory">{pick("Directory", "డైరెక్టరీ")}</Link>
          : <Link to={section.to}>{t(section.key)}</Link>} / {name}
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
        {!!place.field_checks?.length && <section className="my-3 rounded-xl border border-stone-200 bg-white p-3 text-sm">
          <strong>{lang === "kn" ? "ವಿವರಗಳ ಪರಿಶೀಲನೆ" : pick("Listing checks", "వివరాల తనిఖీ")}</strong>
          {place.field_checks.map(check => {
            const labels: Record<string, string[]> = {
              name: ["Name", "పేరు", "ಹೆಸರು"], contact: ["Contact", "సంప్రదింపు", "ಸಂಪರ್ಕ"],
              hours: ["Hours", "పని వేళలు", "ಸಮಯ"], pin: ["Map pin", "మ్యాప్ పిన్", "ನಕ್ಷೆ ಪಿನ್"],
              editor: ["Editor", "ఎడిటర్", "ಸಂಪಾದಕ"], owner: ["Owner", "యజమాని", "ಮಾಲೀಕ"],
              resident: ["Resident", "నివాసి", "ನಿವಾಸಿ"], review: ["Needs review", "తనిఖీ అవసరం", "ಪರಿಶೀಲನೆ ಅಗತ್ಯ"],
            };
            const label = (key: string) => labels[key]?.[lang === "kn" ? 2 : lang === "te" ? 1 : 0] ?? key;
            return <div key={check.field} className="mt-1 flex flex-wrap justify-between gap-2">
              <span>{label(check.field)}</span>
              {check.state === "checked" && check.source && check.date
                ? <span>{label(check.source)} · {formatDate(check.date, locale)}</span>
                : <strong className="text-amber-800">{label("review")}</strong>}
            </div>;
          })}
        </section>}
        {!preview && <PlaceOffers slug={place.slug} />}
        {!preview && <ShopItems slug={place.slug} pilot={!!place.stock_pilot} name={pick(place.name_en, place.name_te)} whatsapp={place.whatsapp} />}
        {!preview && place.takes_enquiries && <EnquiryForm wedding={WEDDING_CATEGORIES.includes(place.category.slug)} slug={place.slug} name={pick(place.name_en, place.name_te)} />}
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
                      <Img src={p.variants[0]?.url ?? p.src} alt="" width={88} height={66} loading="lazy" />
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
          {place.category.slug === "apartments" && <ApartmentOverview place={place} preview={preview} />}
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
            {(place.phone || place.residents_fix_phone) && (<div><dt>{t("place.phone")}</dt><dd>{place.phone ?? "—"}
              {!preview && place.residents_fix_phone && <PhoneFix slug={place.slug} hasPhone={!!place.phone} />}</dd></div>)}
            {place.last_checked && (<div><dt>{t("place.lastChecked")}</dt><dd>{formatDate(place.last_checked, locale)}
              {place.confirmed_by_residents && <span className="small block muted"><ConfirmedByResidents /></span>}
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
          {!preview && <PlaceStillRight place={place} />}
          {!preview && (
            <p className="small" style={{ marginTop: 16, marginBottom: 0 }}>
              {t("place.wrong")} <Link to={`/contact?type=correction&place=${encodeURIComponent(place.slug)}`}>{t("footer.report")}</Link>
            </p>
          )}
          {!preview && !place.is_fictional && !PUBLIC_OFFICES.has(place.category.slug) && <div id="claim-listing"><ClaimListing slug={place.slug} /></div>}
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
/** "Number wrong?" Three residents giving the same right number change it (shops and ordinary services only). */
function PhoneFix({ slug, hasPhone }: { slug: string; hasPhone: boolean }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (value: string | null) => {
    setBusy(true);
    try {
      const r = await request<{ changed: boolean; phone: string | null; needed: number }>(`/places/${encodeURIComponent(slug)}/phone`,
        { body: { device: contestDevice(), phone: value } });
      setMsg(r.changed ? say("Thanks! Enough people agreed, so the number is updated. Reload to see it.", "ధన్యవాదాలు! తగినంత మంది ఒప్పుకున్నారు, నంబర్ మారింది. చూడటానికి రీలోడ్ చేయండి.", "ಧನ್ಯವಾದ! ಸಾಕಷ್ಟು ಜನ ಒಪ್ಪಿದರು, ಸಂಖ್ಯೆ ಬದಲಾಗಿದೆ. ನೋಡಲು ರೀಲೋಡ್ ಮಾಡಿ.")
        : say(`Thanks! It changes when ${r.needed} more ${r.needed === 1 ? "person says" : "people say"} the same.`, `ధన్యవాదాలు! మరో ${r.needed} మంది ఇదే చెబితే మారుతుంది.`, `ಧನ್ಯವಾದ! ಇನ್ನೂ ${r.needed} ಜನ ಇದನ್ನೇ ಹೇಳಿದರೆ ಬದಲಾಗುತ್ತದೆ.`));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (msg) return <p className="small" role="status" style={{ margin: "6px 0 0" }}>{msg}</p>;
  if (!open) return <button type="button" className="linkish small" style={{ display: "block", marginTop: 4 }} onClick={() => setOpen(true)}>
    {hasPhone ? say("Number wrong?", "నంబర్ తప్పా?", "ಸಂಖ್ಯೆ ತಪ್ಪೇ?") : say("Know their number?", "వారి నంబర్ తెలుసా?", "ಅವರ ಸಂಖ್ಯೆ ಗೊತ್ತೇ?")}</button>;
  return (
    <form className="phone-fix" onSubmit={(e) => { e.preventDefault(); if (phone.trim()) send(phone); }}>
      <label htmlFor={`pf-${slug}`} className="small">{say("The right number", "సరైన నంబర్", "ಸರಿಯಾದ ಸಂಖ್ಯೆ")}</label>
      <input id={`pf-${slug}`} className="input" type="tel" inputMode="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn btn-small" disabled={busy || !phone.trim()}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button>
        {hasPhone && <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => send(null)}>{say("It doesn't work, and I don't know the new one", "పని చేయడం లేదు, కొత్తది తెలియదు", "ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ, ಹೊಸದು ಗೊತ್ತಿಲ್ಲ")}</button>}
      </div>
      <p className="small muted" style={{ margin: "6px 0 0" }}>{say("When 3 people give the same number, it changes by itself.", "ముగ్గురు ఒకే నంబర్ ఇస్తే, అది తనంతట తానే మారుతుంది.", "ಮೂವರು ಒಂದೇ ಸಂಖ್ಯೆ ಕೊಟ್ಟರೆ, ಅದು ತಾನಾಗಿಯೇ ಬದಲಾಗುತ್ತದೆ.")}</p>
    </form>
  );
}

function PlaceStillRight({ place }: { place: PlaceDetail }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const old = !place.last_checked || Date.now() - new Date(`${place.last_checked}T12:00:00+05:30`).getTime() > 90 * 86_400_000;
  return (
    <StillRight path={`/places/${encodeURIComponent(place.slug)}/confirm`} storeKey={place.slug} show={old}
      hint={say("Phone, timings and place: tell your neighbours it's correct.", "ఫోన్, సమయాలు, స్థలం: సరైనదేనని పొరుగువారికి చెప్పండి.", "ಫೋನ್, ಸಮಯ, ಸ್ಥಳ: ಸರಿಯಿದೆ ಎಂದು ನೆರೆಹೊರೆಯವರಿಗೆ ತಿಳಿಸಿ.")}
      wrong={<Link className="btn btn-quiet" to={`/contact?type=correction&place=${encodeURIComponent(place.slug)}`}>✏️ {say("Something changed", "ఏదో మారింది", "ಏನೋ ಬದಲಾಗಿದೆ")}</Link>} />);
}

/** "Is this your business?": the owner asks to manage the listing. An editor calls them before anything changes. */
function ClaimListing({ slug }: { slug: string }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", role: "owner", phone: "", note: "", website: "" });
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (done) return <p className="small" role="status" style={{ marginTop: 8 }}>{say("Thanks. An editor will call you to check, then send you a private link to update this page.", "ధన్యవాదాలు. ఎడిటర్ మీకు ఫోన్ చేసి తనిఖీ చేస్తారు, తర్వాత ఈ పేజీ మార్చడానికి ప్రైవేట్ లింక్ పంపుతారు.", "ಧನ್ಯವಾದ. ಸಂಪಾದಕರು ನಿಮಗೆ ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸುತ್ತಾರೆ, ನಂತರ ಈ ಪುಟ ಬದಲಿಸಲು ಖಾಸಗಿ ಲಿಂಕ್ ಕಳುಹಿಸುತ್ತಾರೆ.")}</p>;
  if (!open) return <p className="small" style={{ marginTop: 8, marginBottom: 0 }}>
    {say("Is this your business?", "ఇది మీ వ్యాపారమా?", "ಇದು ನಿಮ್ಮ ವ್ಯಾಪಾರವೇ?")}{" "}
    <button type="button" className="linkish small" onClick={() => setOpen(true)}>{say("Claim it for free", "ఉచితంగా క్లెయిమ్ చేయండి", "ಉಚಿತವಾಗಿ ಕ್ಲೈಮ್ ಮಾಡಿ")}</button></p>;
  const send = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await request(`/places/${encodeURIComponent(slug)}/claim`, { body: { ...f, note: f.note || null } });
      setDone(true);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="panel panel-mist" style={{ marginTop: 10 }} onSubmit={send}>
      <p className="small" style={{ marginTop: 0 }}><strong>{say("Claim this listing", "ఈ లిస్టింగ్ క్లెయిమ్ చేయండి", "ಈ ಪಟ್ಟಿಯನ್ನು ಕ್ಲೈಮ್ ಮಾಡಿ")}</strong><br />
        {say("Free. Your number is seen only by editors, never on the site. A payment never buys a ✓ badge.", "ఉచితం. మీ నంబర్ ఎడిటర్లకు మాత్రమే కనిపిస్తుంది, సైట్‌లో ఎప్పుడూ కాదు. డబ్బు కట్టినా ✓ గుర్తు రాదు.", "ಉಚಿತ. ನಿಮ್ಮ ಸಂಖ್ಯೆ ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ, ಸೈಟ್‌ನಲ್ಲಿ ಎಂದೂ ಇಲ್ಲ. ಹಣ ಕೊಟ್ಟರೆ ✓ ಗುರುತು ಸಿಗುವುದಿಲ್ಲ.")}</p>
      <div className="field"><label htmlFor={`cl-name-${slug}`}>{say("Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು")}</label>
        <input id={`cl-name-${slug}`} className="input" required minLength={2} maxLength={80} value={f.name} onChange={set("name")} /></div>
      <div className="field"><label htmlFor={`cl-role-${slug}`}>{say("You are the", "మీరు", "ನೀವು")}</label>
        <select id={`cl-role-${slug}`} className="input" value={f.role} onChange={set("role")}>
          <option value="owner">{say("Owner", "యజమాని", "ಮಾಲೀಕರು")}</option>
          <option value="manager">{say("Manager", "మేనేజర్", "ವ್ಯವಸ್ಥಾಪಕರು")}</option>
          <option value="family">{say("Owner's family", "యజమాని కుటుంబం", "ಮಾಲೀಕರ ಕುಟುಂಬ")}</option>
          <option value="staff">{say("Staff", "సిబ్బంది", "ಸಿಬ್ಬಂದಿ")}</option>
        </select></div>
      <div className="field"><label htmlFor={`cl-phone-${slug}`}>{say("Mobile number", "మొబైల్ నంబర్", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ")}</label>
        <input id={`cl-phone-${slug}`} className="input" type="tel" inputMode="tel" required maxLength={20} value={f.phone} onChange={set("phone")} /></div>
      <div className="field"><label htmlFor={`cl-note-${slug}`}>{say("Anything we should know (optional)", "మాకు తెలియాల్సింది (ఐచ్ఛికం)", "ನಮಗೆ ತಿಳಿಯಬೇಕಾದದ್ದು (ಐಚ್ಛಿಕ)")}</label>
        <textarea id={`cl-note-${slug}`} className="input" rows={2} maxLength={500} value={f.note} onChange={set("note")} /></div>
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp" value={f.website} onChange={set("website")} />
      {err && <p className="error-box" role="alert">{err}</p>}
      <div className="btn-row"><button className="btn btn-small" disabled={busy}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{say("Cancel", "రద్దు", "ರದ್ದು")}</button></div>
    </form>
  );
}
