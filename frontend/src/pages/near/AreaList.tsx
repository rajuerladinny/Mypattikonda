import { useQuery } from "@tanstack/react-query";
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { CARE } from "../../components/care";
import { CityRetail } from "../../components/CityRetail";
import { areaOf, type CityRow } from "../../components/cityNearby";
import { makeTr, TE_TYPES } from "../../components/cityText";
import { about } from "../../components/distText";
import { travelTime } from "../../components/favourites";
import { localMapUrl } from "../../components/localRetail";
import type { Placed } from "../../components/myApartment";
import { labels } from "../../components/NearbyRetail";
import { phoneOf, phoneText } from "../../components/placeDetails";
import { ShopIcon, shopTint } from "../../components/ShopIcon";
import { thisPageLink } from "../../components/shareLink";
import "./area-list.css";

/* One kind of place around an area ("Hospitals near Indiranagar"), the same page in every city: the closest one first,
   then a small map, the places by group, and the whole list on a tap. The server chooses and groups them
   (area_places.near_category), so the page and its text for search engines agree. Words to be checked by native speakers. */

type Dot = [name: string, lat: number, lon: number, kind: string, dist: number];
type Found = {
  total: number; close: number; grouped: boolean; nearest: boolean; reach: number; dots_total: number;
  kinds: { kind: string; count: number }[]; first: CityRow | null; rows: CityRow[]; dots: Dot[];
};

const GREEN = "#146145", WIDE = 350, HIGH = 200;

const Way = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" /></svg>;
const spot = (r: { id: string; name: string; area: string | null; lat: number; lon: number; pos: CityRow["pos"] }) => localMapUrl({ ...r, area: r.area ?? "" });
const kindOf = (r: CityRow) => r.kind ?? r.type;

type Props = {
  slug: string; category: string; label: string; name: string; title: string; home: Placed; lang: string;
  crumbs: ReactNode; ready: boolean;
};

export function AreaList({ slug, category, label, name, title, home, lang, crumbs, ready }: Props) {
  const t = makeTr(lang), n = lang === "kn" ? 1 : lang === "te" ? 2 : 0;
  const q = useQuery({ queryKey: ["near-list", slug, category], queryFn: () => request<Found>(`/near/${slug}/${category}`), staleTime: 10 * 60_000, enabled: ready });
  const [open, setOpen] = useState<string | null>(null); // the whole list: of one group, or of all ("")
  const [radius, setRadius] = useState(3);
  const d = q.data;
  const typeText = (k: string, all = false) => CARE[k] && category === "hospitals" ? CARE[k][all ? "all" : "one"][n] : (n === 2 ? TE_TYPES[k] : labels[k]?.[n]) ?? labels[k]?.[0] ?? k;
  const tint = (k: string) => (category === "hospitals" ? CARE[k]?.colour : undefined) ?? GREEN;
  const list = (kind: string | null) => <CityRetail key={slug + category + radius + kind} category={category} term="" radius={radius} home={home}
    kn={lang === "kn"} te={lang === "te"} hero={false} labels={labels} picker={null} first={20} noTypes={!!d} part={d ? "last" : undefined}
    only={kind ? (s) => kindOf(s) === kind : undefined} />;
  const kms = <div className="city-km" role="group" aria-label={t("How far", "ಎಷ್ಟು ದೂರ", "ఎంత దూరం")} data-testid="near-start">
    {[1, 3, 5].map((k) => <button key={k} type="button" aria-pressed={k === radius} onClick={() => setRadius(k)}>{k} {t("km", "ಕಿಮೀ", "కి.మీ.")}</button>)}</div>;
  const show = (kind: string) => {
    setOpen(kind);
    requestAnimationFrame(() => {
      const box = document.getElementById("near-kinds"), chip = box?.querySelector<HTMLElement>("button[aria-pressed=true]");
      if (box && chip) box.scrollLeft = chip.offsetLeft - box.offsetLeft - 16;
      box?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  };

  const top = <div className="area-list-top"><div className="wrap">
    {crumbs}
    <h1 data-testid="near-title">{ready ? title : "…"}</h1>
    {d && d.total > 0 && <p data-testid="near-count">{t(`${d.total} within 3 km, ${d.close} of them within 1 km`, `3 ಕಿಮೀ ಒಳಗೆ ${d.total}, ಅದರಲ್ಲಿ 1 ಕಿಮೀ ಒಳಗೆ ${d.close}`, `3 కి.మీ. లోపు ${d.total}, అందులో 1 కి.మీ. లోపు ${d.close}`)}</p>}
  </div></div>;
  if (!ready || q.isLoading) return <>{top}<div className="wrap area-list-body"><div className="skeleton" style={{ height: 420 }} aria-busy="true" /></div></>;
  // No answer from the server, or nothing left in this list: the plain list says which, and offers to add a place.
  if (!d || !d.total) return <>{top}<div className="wrap area-list-body">{kms}{list(null)}</div></>;

  const first = d.first, one = category === "hospitals" ? CARE.hospital.one[n] : ONE[category]?.[n] ?? label;
  const lead = d.nearest ? t(`Nearest ${one.toLowerCase()} on our list`, `ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಹತ್ತಿರದ ${one}`, `మా జాబితాలో దగ్గరి ${one}`) : t(`${one} close by`, `ಹತ್ತಿರದ ${one}`, `దగ్గర్లోని ${one}`);
  const share = first && [title, `${first.name} · ${about(first.dist, lang)}`, thisPageLink(lang)].join("\n");
  const row = (r: CityRow) => {
    const k = kindOf(r), phone = phoneOf(r.id), ink = category === "hospitals" ? tint(k) : shopTint(r.type).ink;
    return <li key={r.id} style={{ "--ink-kind": ink } as CSSProperties}>
      {category === "hospitals" ? <span className="care-icon"><CareIcon kind={CARE[k]?.icon ?? "clinic"} /></span> : <ShopIcon kind={r.type} />}
      <div><b lang="en">{r.name}</b><small>{[!d.grouped && d.kinds.length > 1 && typeText(k), areaOf(r, n > 0)].filter(Boolean).join(" · ")}</small></div>
      <em>{about(r.dist, lang).replace("≈ ", "")}</em>
      {phone && <a className="row-call" href={"tel:" + phone} aria-label={t("Call ", "ಕರೆ ಮಾಡಿ: ", "ఫోన్ చేయండి: ") + r.name + " · " + phoneText(phone)}>📞</a>}
      <a href={spot(r)} target="_blank" rel="noreferrer" aria-label={t("Route to ", "ದಾರಿ: ", "దారి: ") + r.name}><Way /></a>
    </li>;
  };
  const all = (count: number) => t(`All ${count}`, `ಎಲ್ಲ ${count}`, `మొత్తం ${count}`);

  return <>
    {top}
    <div className="wrap area-list-body">
      {first && <section className="area-first" data-testid="near-first">
        <p>{lead}</p>
        <h2 lang="en">{first.name}</h2>
        <p>{[areaOf(first, n > 0), about(first.dist, lang), travelTime(Math.round(first.dist * 1.3), lang === "kn", lang === "te")].filter(Boolean).join(" · ")}</p>
        <div>
          <a className="go" href={spot(first)} target="_blank" rel="noreferrer"><Way /> {t("Open the route", "ದಾರಿ ನೋಡಿ", "దారి చూడండి")}</a>
          <a href={`https://wa.me/?text=${encodeURIComponent(share!)}`} target="_blank" rel="noopener noreferrer">{t("Share", "ಹಂಚಿ", "పంచుకోండి")}</a>
        </div>
      </section>}
      {category === "hospitals" && <a className="area-108" href="tel:108"><b>{t("Emergency? Call 108", "ತುರ್ತು? 108ಕ್ಕೆ ಕರೆ ಮಾಡಿ", "అత్యవసరమా? 108కి కాల్ చేయండి")}</b>
        <small>{t("Free ambulance, day and night", "ಉಚಿತ ಆಂಬ್ಯುಲೆನ್ಸ್, ದಿನದ 24 ಗಂಟೆ", "ఉచిత అంబులెన్స్, 24 గంటలు")}</small></a>}
      {d.kinds.length > 1 && <div className="area-kinds" id="near-kinds" role="group" aria-label={t("Place type", "ಸ್ಥಳದ ಪ್ರಕಾರ", "స్థలం రకం")}>
        <button type="button" aria-pressed={!open} onClick={() => setOpen(null)}>{t("All", "ಎಲ್ಲ", "అన్నీ")} <i>{d.total}</i></button>
        {d.kinds.slice(0, 7).map((k) => <button key={k.kind} type="button" aria-pressed={open === k.kind} onClick={() => setOpen(open === k.kind ? null : k.kind)}>
          {category === "hospitals" && <u style={{ background: tint(k.kind) }} />}{typeText(k.kind, true)} <i>{k.count}</i></button>)}
      </div>}
      {open !== null ? <div className="area-whole" id={d.kinds.length > 1 ? undefined : "near-kinds"}>{kms}{list(open || null)}</div> : <>
        <DotMap d={d} home={home} lang={lang} tint={tint} typeText={typeText} />
        {(d.grouped ? d.kinds : [{ kind: "", count: d.total }]).map((k) => <section key={k.kind} className="area-group">
          <header><h2>{k.kind && <u style={{ background: tint(k.kind) }} />}{k.kind ? typeText(k.kind, true) : t("Nearest first", "ಹತ್ತಿರದವು ಮೊದಲು", "దగ్గరివి ముందు")}</h2>
            <button type="button" onClick={() => show(k.kind)} aria-label={`${all(k.count)}: ${k.kind ? typeText(k.kind, true) : label}`}>{all(k.count)} →</button></header>
          <ol>{d.rows.filter((r) => !k.kind || kindOf(r) === k.kind).map(row)}</ol>
        </section>)}
        <p className="area-note">{t(`Straight-line distances from the middle of ${name}. The list comes from open maps and we haven't visited these places, so check before you go.`,
          `${name} ಮಧ್ಯದಿಂದ ನೇರ ದೂರ. ಪಟ್ಟಿ ಮುಕ್ತ ನಕ್ಷೆಗಳಿಂದ; ನಾವು ಈ ಸ್ಥಳಗಳಿಗೆ ಭೇಟಿ ನೀಡಿಲ್ಲ, ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.`,
          `${name} మధ్య నుంచి నేరు దూరం. ఈ జాబితా ఓపెన్ మ్యాప్‌ల నుంచి; మేము ఈ స్థలాలను చూడలేదు, వెళ్లే ముందు కనుక్కోండి.`)}{" "}
          <Link to="/contact?type=correction">{t("Report a correction", "ತಿದ್ದುಪಡಿ ಸೂಚಿಸಿ", "సవరణ చెప్పండి")}</Link><br />
          <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a> (CDLA-Permissive-2.0) · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
      </>}
    </div>
  </>;
}

// One of each kind, for the line above the closest place.
const ONE: Record<string, [string, string, string]> = {
  pharmacies: ["Pharmacy", "ಔಷಧಾಲಯ", "మందుల షాపు"], schools: ["School", "ಶಾಲೆ", "బడి"], restaurants: ["Restaurant", "ಹೋಟೆಲ್", "హోటల్"],
  kirana: ["Grocery store", "ದಿನಸಿ ಅಂಗಡಿ", "కిరాణా దుకాణం"], bakeries: ["Bakery", "ಬೇಕರಿ", "బేకరీ"], salons: ["Salon", "ಸಲೂನ್", "సెలూన్"],
  "gyms-yoga": ["Gym or yoga", "ಜಿಮ್ ಅಥವಾ ಯೋಗ", "జిమ్ లేదా యోగా"], "tuition-preschools": ["Preschool or tuition", "ಪೂರ್ವಶಾಲೆ ಅಥವಾ ಟ್ಯೂಷನ್", "ప్రీస్కూల్ లేదా ట్యూషన్"],
  "banks-atms": ["Bank", "ಬ್ಯಾಂಕ್", "బ్యాంకు"],
};

const ART: Record<string, string> = {
  hospital: "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z", clinic: "M6 3v6a4 4 0 0 0 8 0V3M10 13v3a4 4 0 0 0 8 0v-3",
  dental: "M7 4c-3 0-4 3-3 6 1 3 1 9 3 10 2 0 1-6 5-6s3 6 5 6c2-1 2-7 3-10 1-3 0-6-3-6-2 0-3 1-5 1S9 4 7 4z", lab: "M9 3h6M10 3v7l-5 9h14l-5-9V3",
  pet: "M12 12c-3 0-5 3-5 5s2 3 5 3 5-1 5-3-2-5-5-5zM6 9v1M10 5v1M14 5v1M18 9v1",
};
const CareIcon = ({ kind }: { kind: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill={kind === "hospital" ? "currentColor" : "none"} stroke="currentColor"
  strokeWidth={kind === "hospital" ? 0 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ART[kind]} /></svg>;

/** Where the places are, as dots around the middle of the area: no map pictures to load. A tap names the closest dot;
 *  the same places are in the lists below, so a screen reader skips it. */
function DotMap({ d, home, lang, tint, typeText }: { d: Found; home: Placed; lang: string; tint: (k: string) => string; typeText: (k: string) => string }) {
  const t = makeTr(lang);
  const [at, setAt] = useState<number | null>(null);
  if (d.dots.length < 3) return null;
  const capped = d.dots_total > d.dots.length;
  const reach = capped ? Math.max(100, ...d.dots.map((x) => x[4])) : d.reach; // many close by: only as far as the dots go
  const scale = (HIGH / 2 - 8) / reach, east = 111320 * Math.cos(home.lat * Math.PI / 180);
  const xy = (lat: number, lon: number) => [WIDE / 2 + (lon - home.lon) * east * scale, HIGH / 2 - (lat - home.lat) * 110574 * scale] as const;
  const dots = d.dots.map(([, lat, lon]) => xy(lat, lon));
  const tap = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), k = WIDE / box.width;
    const x = (e.clientX - box.left) * k, y = (e.clientY - box.top) * k;
    const far = dots.map(([a, b]) => Math.hypot(a - x, b - y)), least = Math.min(...far);
    setAt(least < 26 ? far.indexOf(least) : null);
  };
  const picked = at === null ? null : d.dots[at];
  const pin = d.first && d.first.dist <= reach ? xy(d.first.lat, d.first.lon) : null;
  const rings = [100, 200, 300, 500, 1000, 2000, 3000].filter((x) => x <= reach && x > reach / 3).slice(-2);
  const km = d.reach / 1000;
  return <div className="dot-map" data-testid="dot-map">
    <svg viewBox={`0 0 ${WIDE} ${HIGH}`} onClick={tap} aria-hidden="true">
      {rings.map((r) => <circle key={r} className="ring" cx={WIDE / 2} cy={HIGH / 2} r={r * scale} />)}
      {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={at === i ? 8 : 4.5} fill={tint(d.dots[i][3])} stroke="#fff" strokeWidth="1.2" />).reverse()}
      {rings.map((r) => <text key={r} x={WIDE / 2} y={HIGH / 2 + r * scale - 5}>{about(r, lang).replace("≈ ", "").replace(".0", "")}</text>)}
      <circle className="middle" cx={WIDE / 2} cy={HIGH / 2} r="7" />
      {pin && <path className="pin" d="M0 0c-8-10-11-14-11-18a11 11 0 0 1 22 0c0 4-3 8-11 18z" transform={`translate(${pin[0]},${pin[1]})`} fill={tint(d.first ? kindOf(d.first) : "")} />}
    </svg>
    <p aria-live="polite">{picked ? <span className="dot-pick" data-testid="dot-pick"><span><b lang="en">{picked[0]}</b><small>{typeText(picked[3])} · {about(picked[4], lang)}</small></span>
      <a href={"https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: `${picked[1]},${picked[2]}` })} target="_blank" rel="noreferrer">{t("Route", "ದಾರಿ", "దారి")} <Way /></a></span>
      : capped ? t(`The nearest ${d.dots.length}. Tap a dot to see its name.`, `ಹತ್ತಿರದ ${d.dots.length}. ಹೆಸರು ನೋಡಲು ಚುಕ್ಕೆ ಒತ್ತಿ.`, `దగ్గరి ${d.dots.length}. పేరు కోసం చుక్కను నొక్కండి.`)
        : t(`${d.dots.length} within ${km} km. Tap a dot to see its name.`, `${km} ಕಿಮೀ ಒಳಗೆ ${d.dots.length}. ಹೆಸರು ನೋಡಲು ಚುಕ್ಕೆ ಒತ್ತಿ.`, `${km} కి.మీ. లోపు ${d.dots.length}. పేరు కోసం చుక్కను నొక్కండి.`)}</p>
  </div>;
}
