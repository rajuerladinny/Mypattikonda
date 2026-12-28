import { appCut, appWords } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { NearbyRetail } from "../components/NearbyRetail";
import { StartHead } from "../components/PilotStart";
import { ShopIcon } from "../components/ShopIcon";
import { categoryIcon } from "../components/PilotStart";
import "../components/near-area.css";
import { AreaAnswers, about, type Answer, type Travel } from "../components/AreaAnswers";
import { AREA_PREFIX, saveArea, useMyApartment } from "../components/myApartment";
import { CityRetail } from "../components/CityRetail";
import { POPULAR_BY_CITY, exampleArea, makeTr, teIn } from "../components/cityText";
import { labels } from "../components/NearbyRetail";
import { useOoru } from "../ooru";
import type { Placed } from "../components/myApartment";
import { LoadFailed, isMissing, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";

/* Area pages of the whole-city list (B3), the pages search engines list: "Pharmacies near Hoodi". Opening one starts
   distances from that area (the same as choosing it in "Choose your area"); Change in the green block undoes it.
   The server decides which pages exist (enough real places) and writes the same list as text for search engines.
   Bengaluru's pages are in Kannada and English, Hyderabad's in Telugu and English (name_local: the area's name in the
   city's language). */

type Near = {
  slug: string; name: string; name_local: string | null; lat: number; lon: number; radius: number;
  counts: Record<string, number>; neighbours: { slug: string; name: string; name_local: string | null; dist?: number }[];
  answers?: Answer[]; travel?: Travel[];
};

export const NEAR_LABELS: Record<string, [string, string, string]> = {
  pharmacies: ["Pharmacies", "ಔಷಧಾಲಯಗಳು", "మందుల షాపులు"], hospitals: ["Hospitals and clinics", "ಆಸ್ಪತ್ರೆ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗಳು", "ఆసుపత్రులు, క్లినిక్‌లు"],
  schools: ["Schools", "ಶಾಲೆಗಳು", "బడులు"], restaurants: ["Restaurants", "ಹೋಟೆಲ್‌ಗಳು", "హోటళ్లు"], kirana: ["Grocery stores", "ದಿನಸಿ ಅಂಗಡಿಗಳು", "కిరాణా దుకాణాలు"],
  bakeries: ["Bakeries", "ಬೇಕರಿಗಳು", "బేకరీలు"], salons: ["Salons", "ಸಲೂನ್‌ಗಳು", "సెలూన్లు"], "gyms-yoga": ["Gyms and yoga", "ಜಿಮ್ ಮತ್ತು ಯೋಗ", "జిమ్, యోగా"],
  "tuition-preschools": ["Preschools and tuition", "ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್", "ప్రీస్కూళ్లు, ట్యూషన్"], "banks-atms": ["Banks and ATMs", "ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ", "బ్యాంకులు, ఏటీఎంలు"],
};
const L = (lang: string) => (lang === "kn" ? 1 : lang === "te" ? 2 : 0);

export function NearArea() {
  const { slug = "", category } = useParams();
  const { lang } = useLang();
  const town = useOoru().town;
  const blr = town.slug === "bengaluru";
  const kn = lang === "kn", te = lang === "te", local = kn || te;
  const t = makeTr(lang);
  const city = local ? town.name_te : town.name_en;
  const q = useQuery({ queryKey: ["near", slug], queryFn: () => request<Near>(`/near/${slug}`), retry: unlessMissing, staleTime: 10 * 60_000 });
  const [home] = useMyApartment();
  const [radius, setRadius] = useState(3);
  const navigate = useNavigate();
  const area = q.data;
  const name = area ? (local && area.name_local ? area.name_local : area.name) : "";
  const label = category ? NEAR_LABELS[category]?.[L(lang)] : undefined;
  const title = label ? t(`${label} near ${name}`, `${name} ಬಳಿಯ ${label}`, `${name} దగ్గరి ${label}`) : t(`Near ${name}`, `${name} ಬಳಿ`, `${name} దగ్గర`);
  useTitle(area ? title : "");

  // Another spelling of an area ("Bellanduru") answers with the area's page ("bellandur"): show its own address.
  useEffect(() => {
    if (area && area.slug !== slug) navigate(`/near/${area.slug}${category ? "/" + category : ""}`, { replace: true });
  }, [area?.slug, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening an area page measures from that area (once per area; the visitor can Change it back).
  useEffect(() => {
    if (area && home.id !== AREA_PREFIX + area.name.toLowerCase()) saveArea({ ...area, name_kn: town.second_lang === "kn" ? area.name_local : null });
  }, [area?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isError && !area && !isMissing(q.error)) return <LoadFailed again={() => void q.refetch()} />;
  if ((q.isError && !area) || (area && category && !(category in area.counts))) return <NotFound />;
  return <div className="wrap near-page" style={{ maxWidth: 960 }}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{city}</Link> /{" "}
      <Link to="/near">{t("All areas", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು", "అన్ని ప్రాంతాలు")}</Link> / {category && area
      ? <><Link to={`/near/${slug}`}>{name}</Link> / {label}</> : name}</nav>
    <h1 data-testid="near-title">{area ? title : "…"}</h1>
    {area && !category && <AreaAnswers slug={area.slug} name={name} answers={area.answers ?? []} travel={area.travel ?? []} lang={lang} />}
    {area && <>
      {!category ? null : blr ? <StartHead kn={kn} radius={radius} onRadius={setRadius} testid="near-start" />
        : <div className="city-km" role="group" aria-label={t("How far", "ಎಷ್ಟು ದೂರ", "ఎంత దూరం")} data-testid="near-start">
          {[1, 3, 5].map((k) => <button key={k} type="button" aria-pressed={k === radius} onClick={() => setRadius(k)}>{k} {t("km", "ಕಿಮೀ", "కి.మీ.")}</button>)}
        </div>}
      {category ? (blr ? <NearbyRetail key={slug + category + radius} category={category} radius={radius} verified={[]} picker={false} />
        : <CityRetail key={slug + category + radius} category={category} term="" radius={radius} kn={false} te={te} hero={false} labels={labels} picker={null}
          home={{ id: AREA_PREFIX + area.name.toLowerCase(), name: area.name, name_local: area.name_local ?? undefined, band: 0, lat: area.lat, lon: area.lon } as Placed} />)
        : <section className="near-all-kinds">
          <h2>{t(`Everything near ${name}`, `${name} ಬಳಿ ಎಲ್ಲವೂ`, `${name} దగ్గర అన్నీ`)}</h2>
          <div className="near-cats" data-testid="near-cats">
            {Object.entries(area.counts).sort((a, b) => b[1] - a[1]).map(([c, n]) => <Link key={c} to={`/near/${slug}/${c}`} className="near-cat">
              <ShopIcon kind={categoryIcon(c)} /><span><b>{NEAR_LABELS[c]?.[L(lang)] ?? c}</b>
                <small>{n} {t(`within ${area.radius / 1000} km`, `· ${area.radius / 1000} ಕಿಮೀ ಒಳಗೆ`, `· ${area.radius / 1000} కి.మీ. లోపు`)}</small></span></Link>)}
          </div>
        </section>}
      {area.neighbours.length > 0 && <section className="near-areas" data-testid="near-areas">
        <h2>{t("Nearby areas", "ಹತ್ತಿರದ ಪ್ರದೇಶಗಳು", "దగ్గరి ప్రాంతాలు")}</h2>
        <div>{area.neighbours.map((n) => <Link key={n.slug} to={`/near/${n.slug}${category ? "/" + category : ""}`}>{local && n.name_local ? n.name_local : n.name}{n.dist !== undefined && <small>{about(n.dist, lang)}</small>}</Link>)}</div>
      </section>}
      <p className="near-all"><Link to="/near" data-testid="near-all">{t(`All areas of ${town.name_en}, A to Z →`, "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು →", `${teIn(town.name_te)} అన్ని ప్రాంతాలు →`)}</Link></p>
    </>}
  </div>;
}

/* "All areas" (/near): every area page, A to Z, with a search box and popular areas first. Only areas with enough
   real places have pages (the server decides); tapping one opens its page, which starts distances from there. */

type AreaLink = { slug: string; name: string; name_local: string | null };
type NearIndex = { groups: { letter: string; areas: AreaLink[] }[] };

const foldName = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[\s.\-'’]+/g, "");

export function NearAll() {
  const { lang } = useLang();
  const town = useOoru().town;
  const kn = lang === "kn", local = kn || lang === "te";
  const t = makeTr(lang);
  const q = useQuery({ queryKey: ["near-index"], queryFn: () => request<NearIndex>("/near"), retry: unlessMissing, staleTime: 30 * 60_000 });
  const [term, setTerm] = useState("");
  const heading = t(`All areas of ${town.name_en}`, "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು", `${teIn(town.name_te)} అన్ని ప్రాంతాలు`);
  useTitle(heading);
  const groups = q.data?.groups ?? [];
  const all = useMemo(() => groups.flatMap((g) => g.areas), [groups]);
  const popular = useMemo(() => (POPULAR_BY_CITY[town.slug] ?? []).map((n) => all.find((a) => a.name.toLowerCase() === n.toLowerCase())).filter((a): a is AreaLink => !!a), [all, town.slug]);
  const f = foldName(term);
  const shown = f ? groups.map((g) => ({ ...g, areas: g.areas.filter((a) => foldName(a.name).includes(f) || (!!a.name_local && foldName(a.name_local).includes(f))) }))
    .filter((g) => g.areas.length) : groups;
  const name = (a: AreaLink) => (local && a.name_local ? a.name_local : a.name);
  const other = (a: AreaLink) => (local ? (a.name_local ? a.name : null) : a.name_local);
  const otherLang = local ? "en" : town.second_lang ?? "te";
  if (q.isError && !q.data && !isMissing(q.error)) return <LoadFailed again={() => void q.refetch()} />;
  if ((q.isError && !q.data) || (q.data && !groups.length)) return <NotFound />;
  return <div className="wrap near-page near-all-page" style={{ maxWidth: 960 }}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{local ? town.name_te : town.name_en}</Link> / {t("All areas", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು", "అన్ని ప్రాంతాలు")}</nav>
    <h1 data-testid="near-all-title">{heading}</h1>
    <p className="near-all-intro">{q.data ? t(appWords(`${all.length} neighbourhoods. Open yours to see pharmacies, hospitals, schools, groceries and more around it, nearest first.`, `${all.length} neighbourhoods. Open yours to see schools, groceries, restaurants and more around it, nearest first.`),
      appCut(`${all.length} ಪ್ರದೇಶಗಳು. ನಿಮ್ಮ ಪ್ರದೇಶ ತೆರೆಯಿರಿ: ಹತ್ತಿರದ ಔಷಧಾಲಯ, ಆಸ್ಪತ್ರೆ, ಶಾಲೆ, ದಿನಸಿ ಮತ್ತು ಇನ್ನಷ್ಟು, ಹತ್ತಿರದವು ಮೊದಲು.`, " ಔಷಧಾಲಯ, ಆಸ್ಪತ್ರೆ,"),
      appCut(`${all.length} ప్రాంతాలు. మీ ప్రాంతం తెరవండి: దగ్గరి మందుల షాపులు, ఆసుపత్రులు, బడులు, కిరాణా ఇంకా చాలా, దగ్గరివి ముందు.`, " మందుల షాపులు, ఆసుపత్రులు,")) : "…"}</p>
    <input className="near-all-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} data-testid="near-all-search"
      placeholder={town.slug === "bengaluru" ? t("Search an area: Hoodi, ಹೂಡಿ…", "ಪ್ರದೇಶ ಹುಡುಕಿ: ಹೂಡಿ, Hoodi…")
        : t(`Search an area: ${exampleArea(town.slug)[0]}, ${exampleArea(town.slug)[1]}…`, "", `ప్రాంతం వెతకండి: ${exampleArea(town.slug)[1]}, ${exampleArea(town.slug)[0]}…`)}
      aria-label={t("Search an area", "ಪ್ರದೇಶ ಹುಡುಕಿ", "ప్రాంతం వెతకండి")} />
    {!f && popular.length > 0 && <section className="near-areas near-popular">
      <h2>{t("Popular areas", "ಜನಪ್ರಿಯ ಪ್ರದೇಶಗಳು", "ప్రసిద్ధ ప్రాంతాలు")}</h2>
      <div>{popular.map((a) => <Link key={a.slug} to={`/near/${a.slug}`}>{name(a)}</Link>)}</div>
    </section>}
    {!f && groups.length > 1 && <nav className="near-letters" aria-label={t("Jump to a letter", "ಅಕ್ಷರಕ್ಕೆ ಹೋಗಿ", "అక్షరానికి వెళ్లండి")}>
      {groups.map((g) => <a key={g.letter} href={`#letter-${g.letter}`} onClick={(e) => { e.preventDefault(); document.getElementById(`letter-${g.letter}`)?.scrollIntoView({ behavior: "smooth" }); }}>{g.letter}</a>)}
    </nav>}
    {q.data && !shown.length && <p className="near-all-none">{t("No area by that name has a page yet. Try another spelling, or choose it in “Where are you?” on the home page.",
      "ಆ ಹೆಸರಿನ ಪ್ರದೇಶಕ್ಕೆ ಇನ್ನೂ ಪುಟವಿಲ್ಲ. ಬೇರೆ ಕಾಗುಣಿತ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಮುಖಪುಟದ “ನೀವು ಎಲ್ಲಿದ್ದೀರಿ?” ಯಲ್ಲಿ ಆರಿಸಿ.",
      "ఆ పేరుతో ప్రాంతానికి ఇంకా పేజీ లేదు. వేరే స్పెల్లింగ్ ప్రయత్నించండి, లేదా హోమ్ పేజీలో “మీరు ఎక్కడ ఉన్నారు?” లో ఎంచుకోండి.")}</p>}
    <div data-testid="near-all-list">{shown.map((g) => <section key={g.letter} id={`letter-${g.letter}`} className="near-letter">
      <h2>{g.letter}</h2>
      <ul>{g.areas.map((a) => <li key={a.slug}><Link to={`/near/${a.slug}`}>{name(a)}{other(a) && <small lang={otherLang}>{other(a)}</small>}</Link></li>)}</ul>
    </section>)}</div>
  </div>;
}
