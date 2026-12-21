import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { NearbyRetail } from "../components/NearbyRetail";
import { PopularNear, StartHead } from "../components/PilotStart";
import { ShopIcon } from "../components/ShopIcon";
import { categoryIcon } from "../components/PilotStart";
import "../components/near-area.css";
import { AREA_PREFIX, saveArea, useMyApartment } from "../components/myApartment";
import { POPULAR_AREAS } from "../components/cityNearby";
import { NotFound } from "./NotFound";

/* Area pages of the whole-city list (B3), the pages search engines list: "Pharmacies near Hoodi". Opening one starts
   distances from that area (the same as choosing it in "Choose your area"); Change in the green block undoes it.
   The server decides which pages exist (enough real places) and writes the same list as text for search engines. */

type Near = {
  slug: string; name: string; name_kn: string | null; lat: number; lon: number; radius: number;
  counts: Record<string, number>; neighbours: { slug: string; name: string; name_kn: string | null }[];
};

export const NEAR_LABELS: Record<string, [string, string]> = {
  pharmacies: ["Pharmacies", "ಔಷಧಾಲಯಗಳು"], hospitals: ["Hospitals and clinics", "ಆಸ್ಪತ್ರೆ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗಳು"],
  schools: ["Schools", "ಶಾಲೆಗಳು"], restaurants: ["Restaurants", "ಹೋಟೆಲ್‌ಗಳು"], kirana: ["Grocery stores", "ದಿನಸಿ ಅಂಗಡಿಗಳು"],
  bakeries: ["Bakeries", "ಬೇಕರಿಗಳು"], salons: ["Salons", "ಸಲೂನ್‌ಗಳು"], "gyms-yoga": ["Gyms and yoga", "ಜಿಮ್ ಮತ್ತು ಯೋಗ"],
  "tuition-preschools": ["Preschools and tuition", "ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್"], "banks-atms": ["Banks and ATMs", "ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ"],
};

export function NearArea() {
  const { slug = "", category } = useParams();
  const kn = useLang().lang === "kn";
  const t = (en: string, k: string) => (kn ? k : en);
  const q = useQuery({ queryKey: ["near", slug], queryFn: () => request<Near>(`/near/${slug}`), retry: false, staleTime: 10 * 60_000 });
  const [home] = useMyApartment();
  const [radius, setRadius] = useState(3);
  const navigate = useNavigate();
  const area = q.data;
  const name = area ? (kn && area.name_kn ? area.name_kn : area.name) : "";
  const label = category ? NEAR_LABELS[category]?.[kn ? 1 : 0] : undefined;
  useTitle(area ? (label ? (kn ? `${name} ಬಳಿಯ ${label}` : `${label} near ${name}`) : (kn ? `${name} ಬಳಿ` : `Near ${name}`)) : "");

  // Another spelling of an area ("Bellanduru") answers with the area's page ("bellandur"): show its own address.
  useEffect(() => {
    if (area && area.slug !== slug) navigate(`/near/${area.slug}${category ? "/" + category : ""}`, { replace: true });
  }, [area?.slug, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening an area page measures from that area (once per area; the visitor can Change it back).
  useEffect(() => {
    if (area && home.id !== AREA_PREFIX + area.name.toLowerCase()) saveArea(area);
  }, [area?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isError || (area && category && !(category in area.counts))) return <NotFound />;
  return <div className="wrap near-page" style={{ maxWidth: 960 }}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("Bengaluru", "ಬೆಂಗಳೂರು")}</Link> /{" "}
      <Link to="/near">{t("All areas", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು")}</Link> / {category && area
      ? <><Link to={`/near/${slug}`}>{name}</Link> / {label}</> : name}</nav>
    <h1 data-testid="near-title">{area ? (label ? (kn ? `${name} ಬಳಿಯ ${label}` : `${label} near ${name}`) : (kn ? `${name} ಬಳಿ` : `Near ${name}`)) : "…"}</h1>
    {area && <>
      <StartHead kn={kn} radius={radius} onRadius={setRadius} testid="near-start" />
      {category ? <NearbyRetail key={slug + category + radius} category={category} radius={radius} verified={[]} picker={false} />
        : <>
          <div className="near-cats" data-testid="near-cats">
            {Object.entries(area.counts).sort((a, b) => b[1] - a[1]).map(([c, n]) => <Link key={c} to={`/near/${slug}/${c}`} className="near-cat">
              <ShopIcon kind={categoryIcon(c)} /><span><b>{NEAR_LABELS[c]?.[kn ? 1 : 0] ?? c}</b>
                <small>{n} {t(`within ${area.radius / 1000} km`, `${area.radius / 1000} ಕಿಮೀ ಒಳಗೆ`)}</small></span></Link>)}
          </div>
          <PopularNear kn={kn} radius={radius} onPick={(c) => { if (c in area.counts) navigate(`/near/${slug}/${c}`); }} />
        </>}
      {area.neighbours.length > 0 && <section className="near-areas" data-testid="near-areas">
        <h2>{t("Nearby areas", "ಹತ್ತಿರದ ಪ್ರದೇಶಗಳು")}</h2>
        <div>{area.neighbours.map((n) => <Link key={n.slug} to={`/near/${n.slug}${category ? "/" + category : ""}`}>{kn && n.name_kn ? n.name_kn : n.name}</Link>)}</div>
      </section>}
      <p className="near-all"><Link to="/near" data-testid="near-all">{t("All areas of Bengaluru, A to Z →", "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು →")}</Link></p>
    </>}
  </div>;
}

/* "All areas" (/near): every area page, A to Z, with a search box and popular areas first. Only areas with enough
   real places have pages (the server decides); tapping one opens its page, which starts distances from there. */

type AreaLink = { slug: string; name: string; name_kn: string | null };
type NearIndex = { groups: { letter: string; areas: AreaLink[] }[] };

const foldName = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[\s.\-'’]+/g, "");

export function NearAll() {
  const kn = useLang().lang === "kn";
  const t = (en: string, k: string) => (kn ? k : en);
  const q = useQuery({ queryKey: ["near-index"], queryFn: () => request<NearIndex>("/near"), retry: false, staleTime: 30 * 60_000 });
  const [term, setTerm] = useState("");
  useTitle(t("All areas of Bengaluru", "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು"));
  const groups = q.data?.groups ?? [];
  const all = useMemo(() => groups.flatMap((g) => g.areas), [groups]);
  const popular = useMemo(() => POPULAR_AREAS.map((n) => all.find((a) => a.name.toLowerCase() === n.toLowerCase())).filter((a): a is AreaLink => !!a), [all]);
  const f = foldName(term);
  const shown = f ? groups.map((g) => ({ ...g, areas: g.areas.filter((a) => foldName(a.name).includes(f) || (!!a.name_kn && foldName(a.name_kn).includes(f))) }))
    .filter((g) => g.areas.length) : groups;
  const name = (a: AreaLink) => (kn && a.name_kn ? a.name_kn : a.name);
  const other = (a: AreaLink) => (kn ? a.name : a.name_kn);
  if (q.isError || (q.data && !groups.length)) return <NotFound />;
  return <div className="wrap near-page near-all-page" style={{ maxWidth: 960 }}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("Bengaluru", "ಬೆಂಗಳೂರು")}</Link> / {t("All areas", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು")}</nav>
    <h1 data-testid="near-all-title">{t("All areas of Bengaluru", "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು")}</h1>
    <p className="near-all-intro">{q.data ? t(`${all.length} neighbourhoods. Open yours to see pharmacies, hospitals, schools, groceries and more around it, nearest first.`,
      `${all.length} ಪ್ರದೇಶಗಳು. ನಿಮ್ಮ ಪ್ರದೇಶ ತೆರೆಯಿರಿ: ಹತ್ತಿರದ ಔಷಧಾಲಯ, ಆಸ್ಪತ್ರೆ, ಶಾಲೆ, ದಿನಸಿ ಮತ್ತು ಇನ್ನಷ್ಟು, ಹತ್ತಿರದವು ಮೊದಲು.`) : "…"}</p>
    <input className="near-all-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} data-testid="near-all-search"
      placeholder={t("Search an area: Hoodi, ಹೂಡಿ…", "ಪ್ರದೇಶ ಹುಡುಕಿ: ಹೂಡಿ, Hoodi…")} aria-label={t("Search an area", "ಪ್ರದೇಶ ಹುಡುಕಿ")} />
    {!f && popular.length > 0 && <section className="near-areas near-popular">
      <h2>{t("Popular areas", "ಜನಪ್ರಿಯ ಪ್ರದೇಶಗಳು")}</h2>
      <div>{popular.map((a) => <Link key={a.slug} to={`/near/${a.slug}`}>{name(a)}</Link>)}</div>
    </section>}
    {!f && groups.length > 1 && <nav className="near-letters" aria-label={t("Jump to a letter", "ಅಕ್ಷರಕ್ಕೆ ಹೋಗಿ")}>
      {groups.map((g) => <a key={g.letter} href={`#letter-${g.letter}`} onClick={(e) => { e.preventDefault(); document.getElementById(`letter-${g.letter}`)?.scrollIntoView({ behavior: "smooth" }); }}>{g.letter}</a>)}
    </nav>}
    {q.data && !shown.length && <p className="near-all-none">{t("No area by that name has a page yet. Try another spelling, or choose it in “Where are you?” on the home page.",
      "ಆ ಹೆಸರಿನ ಪ್ರದೇಶಕ್ಕೆ ಇನ್ನೂ ಪುಟವಿಲ್ಲ. ಬೇರೆ ಕಾಗುಣಿತ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಮುಖಪುಟದ “ನೀವು ಎಲ್ಲಿದ್ದೀರಿ?” ಯಲ್ಲಿ ಆರಿಸಿ.")}</p>}
    <div data-testid="near-all-list">{shown.map((g) => <section key={g.letter} id={`letter-${g.letter}`} className="near-letter">
      <h2>{g.letter}</h2>
      <ul>{g.areas.map((a) => <li key={a.slug}><Link to={`/near/${a.slug}`}>{name(a)}{other(a) && <small lang={kn ? "en" : "kn"}>{other(a)}</small>}</Link></li>)}</ul>
    </section>)}</div>
  </div>;
}
