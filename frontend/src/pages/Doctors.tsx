import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api, type ClinicTokenNow, type Doctor } from "../api";
import { AreaBar, useMyArea } from "../components/AreaBar";
import { PlaceCard } from "../components/PlaceCard";
import { HoursList } from "../components/HoursList";
import { NearbyRetail } from "../components/NearbyRetail";
import { StartHead } from "../components/PilotStart";
import { forSpecialty, onlyMulti } from "../components/localDoctors";
import { localRetail } from "../components/localRetail";
import { useOoru } from "../ooru";
import { TownLists, TownPlaces, useOnMap } from "../components/TownPlaces";
import { useLang, type Key } from "../i18n";
import { formatDate, isStale, telHref, useTitle } from "../util";

const SPECIALTIES = ["general", "paediatrics", "gynaecology", "orthopaedics", "dental", "eye", "ent", "skin", "cardiology", "surgery", "psychiatry", "ayush"];

export function Doctors() {
  const { t, lang, pick } = useLang();
  const onMap = useOnMap();
  const bengaluru = useOoru().town.slug === "bengaluru";
  const kn = lang === "kn";
  const [params, setParams] = useSearchParams();
  const sp = params.get("s") ?? "";
  const now = params.get("now") === "1";
  const radius = [1, 3, 5].includes(Number(params.get("km"))) ? Number(params.get("km")) : 5;
  const [area] = useMyArea();
  const q = useQuery({ queryKey: ["doctors", sp, now, area], queryFn: () => api.doctors(sp || undefined, now, area),
    // While any clinic shows a live token, refresh every minute.
    refetchInterval: (query) => (query.state.data?.some((d) => d.token && d.token.state !== "closed") ? 60_000 : false) });
  // A town with no doctor's entry yet: its hospitals, clinics and pharmacies are the page.
  const placesOnly = onMap && !q.data?.length && !sp && !now && !area;
  const title = placesOnly ? pick("Hospitals, clinics and pharmacies", "ఆసుపత్రులు, క్లినిక్‌లు, మందుల షాపులు") : t("doc.title");
  useTitle(title);
  const health = useQuery({ queryKey: ["places", { group: "services" }], enabled: onMap, queryFn: () => api.places({ group: "services", limit: 100 }) });
  const own = health.data?.items.filter((p) => ["hospitals", "pharmacies", "diagnostic-labs"].includes(p.category.slug)) ?? [];
  const set = (next: { s?: string; now?: boolean; km?: number }) => {
    const p = new URLSearchParams();
    const s = next.s ?? sp;
    if (s) p.set("s", s);
    if (next.now ?? now) p.set("now", "1");
    const k = next.km ?? radius;
    if (bengaluru && k !== 5) p.set("km", String(k));
    setParams(p, { replace: true });
  };
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("doc.short")}</nav>
      <h1>{title}</h1>
      <p style={{ maxWidth: 720 }}>{placesOnly ? pick("Doctors’ names and OPD timings are not added yet. Call or ask at the clinic before you go. In an emergency, call 108.",
        "డాక్టర్ల పేర్లు, ఓపీడీ సమయాలు ఇంకా చేర్చలేదు. వెళ్లే ముందు క్లినిక్‌లో అడగండి. అత్యవసరమైతే 108కు ఫోన్ చేయండి.") : t("doc.intro")} <Link to="/emergency">{t("emg.button")}</Link></p>
      {bengaluru ? <StartHead kn={kn} radius={radius} onRadius={(km) => set({ km })} testid="doctors-start">
        <div className="start-chips" role="group" aria-label={t("shops.filters")}>
          <button type="button" aria-pressed={!sp} onClick={() => set({ s: "" })}>{t("doc.all")}</button>
          {SPECIALTIES.map((s) => <button type="button" key={s} aria-pressed={sp === s} onClick={() => set({ s })}>{t(`sp.${s}` as Key)}</button>)}
        </div>
      </StartHead> : placesOnly ? <AreaBar share="/doctors" /> : <>
      <AreaBar share="/doctors" />
      <ul className="chips" aria-label={t("shops.filters")} style={{ marginBottom: 12 }}>
        <li><button type="button" className={`chip${!sp ? " chip-on" : ""}`} aria-pressed={!sp} onClick={() => set({ s: "" })}>{t("doc.all")}</button></li>
        {SPECIALTIES.map((s) => (
          <li key={s}><button type="button" className={`chip${sp === s ? " chip-on" : ""}`} aria-pressed={sp === s} onClick={() => set({ s })}>{t(`sp.${s}` as Key)}</button></li>
        ))}
      </ul>
      <label className="check" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={now} onChange={() => set({ now: !now })} />
        <span><strong>{t("doc.nowOnly")}</strong> <span className="muted small">{t("doc.nowNote")}</span></span>
      </label>
      </>}
      {q.isLoading && !placesOnly && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {!bengaluru && q.data?.length === 0 && (now || area) && <p className="panel panel-mist">{t(now ? "doc.noneNow" : "doc.noneArea")}</p>}
      {!bengaluru && q.data?.length === 0 && !now && !area && !placesOnly && <p className="panel panel-mist">{t("doc.none")} <Link to="/contact?type=new_listing">{t("doc.suggest")}</Link></p>}
      <ul className="cards-grid">{q.data?.map((d) => <li key={d.id}><DoctorCard d={d} /></li>)}</ul>
      {onMap && !now && health.data && <>
        {own.length > 0 && <ul className="cards-grid grid-3" style={{ marginTop: 16 }}>{own.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>}
        <TownPlaces more={own.length > 0}>{(start) => <TownLists start={start} of={[
          { category: "hospitals", title: pick("Hospitals and clinics", "ఆసుపత్రులు, క్లినిక్‌లు"), own },
          { category: "pharmacies", title: pick("Pharmacies", "మందుల షాపులు"), own, first: 6 }]} />}</TownPlaces>
      </>}
      {bengaluru && (
        /* Bengaluru has no doctor entries yet; until clinics send names and OPD times, list the clinics, hospitals and
           pharmacies near Kodigehalli from the local reference lists (no timings, no doctor names). */
        <section className="section" aria-labelledby="doc-local" data-testid="doctors-local">
          <h2 id="doc-local">{kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಕ್ಲಿನಿಕ್‌ಗಳು ಮತ್ತು ಆಸ್ಪತ್ರೆಗಳು" : "Clinics and hospitals near Kodigehalli"}</h2>
          <p className="muted small">{kn ? "ವೈದ್ಯರ ಹೆಸರು ಮತ್ತು ಒಪಿಡಿ ಸಮಯ ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ. ಹೋಗುವ ಮೊದಲು ಕ್ಲಿನಿಕ್‌ಗೆ ಕರೆ ಮಾಡಿ."
            : "Doctor names and OPD timings are not added yet. Call the clinic before you go."}</p>
          {onlyMulti(sp, localRetail) && <p className="panel panel-mist" data-testid="doctors-multi-note">{kn
            ? "ಈ ವಿಭಾಗಕ್ಕೆ ಪ್ರತ್ಯೇಕ ಕ್ಲಿನಿಕ್ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ. ಹತ್ತಿರದ ಬಹು-ವಿಶೇಷ ಆಸ್ಪತ್ರೆಗಳು ಕೆಳಗಿವೆ; ಈ ವಿಭಾಗ ಇದೆಯೇ ಎಂದು ಕರೆ ಮಾಡಿ ಕೇಳಿ."
            : "No clinic just for this is in our list yet. The multi-speciality hospitals nearby are below; call to check they have this department."}</p>}
          <NearbyRetail key={sp + radius} picker={false} category="hospitals" radius={radius} verified={[]} only={forSpecialty(sp)} />
          {!sp && <>
            <h3>{kn ? "ಔಷಧ ಅಂಗಡಿಗಳು" : "Pharmacies"}</h3>
            <NearbyRetail key={radius} picker={false} category="pharmacies" radius={radius} verified={[]} />
          </>}
        </section>
      )}
      <p style={{ marginTop: 24 }}><Link to="/send-timings?kind=clinic">{kn ? "ನೀವು ವೈದ್ಯರೇ? ಕ್ಲಿನಿಕ್ ನಡೆಸುತ್ತೀರಾ? ಒಪಿಡಿ ಸಮಯ ಕಳುಹಿಸಿ"
        : pick("Are you a doctor, or do you run a clinic? Send the OPD timings", "మీరు డాక్టరా? క్లినిక్ నడుపుతున్నారా? ఓపీడీ సమయాలు పంపండి")}</Link></p>
      <p><Link to="/contact?type=correction">{t("doc.suggest")}</Link></p>
    </div>
  );
}

function DoctorCard({ d }: { d: Doctor }) {
  const { t, pick, lang, locale } = useLang();
  const name = pick(d.name, d.name_te);
  const open = d.open_status?.is_open;
  return (
    <article className="card">
      <div className="card-body" style={{ gap: 6 }}>
        <p className="topic">{t(`sp.${d.specialty}` as Key)}</p>
        <h2 style={{ fontSize: "1.1875rem", margin: 0 }} lang={lang === "te" && d.name_te ? "te" : undefined}>{name}</h2>
        {d.qualification && <p className="small muted" style={{ margin: 0 }}>{d.qualification}</p>}
        <p className="small" style={{ margin: 0 }}>📍 {d.clinic ? <Link to={d.clinic.path}>{pick(d.clinic.name_en, d.clinic.name_te)}</Link> : d.clinic_text}</p>
        {d.open_status && (
          <span className={`open-badge ${open ? "is-open" : "is-closed"}`}><span className="dot" aria-hidden="true" /><strong>{open ? t("doc.inOpd") : t("doc.notOpd")}</strong></span>
        )}
        {d.token && <TokenNow t={d.token} />}
        {d.opd_rows.length > 0 && <HoursList rows={d.opd_rows} />}
        {d.languages && <p className="small muted" style={{ margin: 0 }}>{t("doc.languages")}: {d.languages}</p>}
        {pick(d.notes_en ?? "", d.notes_te) && <p className="small" style={{ margin: 0 }}>{pick(d.notes_en ?? "", d.notes_te)}</p>}
        {d.verified_at && <p className="small muted" style={{ margin: 0 }}>{t("doc.checked", { d: formatDate(d.verified_at, locale) })}</p>}
        {d.verified_at && isStale(d.verified_at) && <p className="small" style={{ margin: 0, color: "var(--color-tomato-700, #b91c1c)" }}>⚠️ {t("place.stale")}</p>}
        {d.is_fictional && <span className="tag tag-demo">{t("sample")}</span>}
        {d.phone && <div style={{ marginTop: "auto", paddingTop: 8 }}><a className="btn" href={telHref(d.phone)}>{t("doc.call")}</a></div>}
      </div>
    </article>
  );
}

type T3 = [string, string, string];

/** "Now seeing token 14", with how long ago the clinic updated it. */
function TokenNow({ t }: { t: ClinicTokenNow }) {
  const { lang, locale } = useLang();
  const T = (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
  const at = t.at ? new Date(t.at) : null;
  const mins = at ? Math.max(0, Math.round((Date.now() - at.getTime()) / 60000)) : null;
  const time = at ? new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(at) : "";
  const ago = mins === null ? "" : mins < 1 ? T(["just now", "ఇప్పుడే", "ಈಗಷ್ಟೇ"])
    : mins < 60 ? T([`${mins} min ago`, `${mins} నిమి. క్రితం`, `${mins} ನಿಮಿಷ ಹಿಂದೆ`]) : T([`at ${time}`, `${time}కి`, `${time}ಕ್ಕೆ`]);
  const label = t.state === "closed" ? T(["OPD closed for today", "ఈరోజు ఓపీడీ ముగిసింది", "ಇಂದು ಒಪಿಡಿ ಮುಗಿದಿದೆ"])
    : t.state === "paused" ? T(["Doctor away for now", "డాక్టర్ ప్రస్తుతం లేరు", "ವೈದ್ಯರು ಈಗ ಇಲ್ಲ"])
    : T(["Now seeing token", "ఇప్పుడు టోకెన్", "ಈಗ ಟೋಕನ್"]);
  return (
    <div className="panel panel-mist" role="status" style={{ padding: "8px 12px", display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <span aria-hidden="true">🎫</span>
      <strong>{label}</strong>
      {t.state !== "closed" && t.now !== null && <strong style={{ fontSize: "1.5rem", lineHeight: 1 }}>{t.now}</strong>}
      <span className="small muted">· {T(["updated by the clinic", "క్లినిక్ తెలిపింది", "ಕ್ಲಿನಿಕ್ ತಿಳಿಸಿದೆ"])} {ago}</span>
    </div>
  );
}
