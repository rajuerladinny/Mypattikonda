import { appCut, appWords } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { ShopIcon } from "../components/ShopIcon";
import { categoryIcon } from "../components/categoryIcon";
import "../components/near-area.css";
import { AreaAnswers, type Answer, type Travel } from "../components/AreaAnswers";
import { about } from "../components/distText";
import { AreaMap, type Neighbour } from "../components/AreaMap";
import { AREA_PREFIX, viewArea } from "../components/myApartment";
import { exampleOf, makeTr, popularOf, teIn } from "../components/cityText";
import { AreaList } from "./near/AreaList";
import { useOoru } from "../ooru";
import type { Placed } from "../components/myApartment";
import { LoadFailed, isMissing, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";

/* Area pages of the whole-city list (B3), the pages search engines list: "Pharmacies near Hoodi". Opening one measures
   from that area while it is open, without changing where the visitor's own lists start.
   The server decides which pages exist (enough real places) and writes the same list as text for search engines.
   Bengaluru's pages are in Kannada and English, Hyderabad's in Telugu and English (name_local: the area's name in the
   city's language). */

type Near = {
  slug: string; name: string; name_local: string | null; lat: number; lon: number; radius: number;
  counts: Record<string, number>; neighbours: Neighbour[];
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
  const kn = lang === "kn", te = lang === "te", local = kn || te;
  const t = makeTr(lang);
  const city = local ? town.name_te : town.name_en;
  const q = useQuery({ queryKey: ["near", slug], queryFn: () => request<Near>(`/near/${slug}`), retry: unlessMissing, staleTime: 10 * 60_000 });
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

  // An area page measures from its area while it is open; the visitor's own starting point is left as it was.
  useEffect(() => {
    if (area) return viewArea({ ...area, name_kn: town.second_lang === "kn" ? area.name_local : null });
  }, [area?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isError && !area && !isMissing(q.error)) return <LoadFailed again={() => void q.refetch()} />;
  if ((q.isError && !area) || (area && category && !(category in area.counts))) return <>
    <NotFound />
    <div className="wrap btn-row">
      <Link className="btn" to="/near">{t("All areas", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು", "అన్ని ప్రాంతాలు")} · {city}</Link>
      <Link className="btn btn-secondary" to="/shops">{t("Shops", "ಅಂಗಡಿಗಳು", "దుకాణాలు")}</Link>
    </div>
  </>;
  const crumbs = <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{city}</Link> /{" "}
    <Link to="/near">{t("All areas", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು", "అన్ని ప్రాంతాలు")}</Link> / {category && area
    ? <><Link to={`/near/${slug}`}>{name}</Link> / {label}</> : name}</nav>;
  const kinds = area ? Object.entries(area.counts).sort((a, b) => b[1] - a[1]) : [];
  const near = (c: string) => area?.answers?.find((a) => a.category === c)?.dist;
  const below = area && <>
      {area.neighbours.length > 0 && <section className="near-areas" data-testid="near-areas">
        <h2>{category ? t(`${label} in nearby areas`, `ಹತ್ತಿರದ ಪ್ರದೇಶಗಳ ${label}`, `దగ్గరి ప్రాంతాల ${label}`) : t(`Around ${name}`, `${name} ಸುತ್ತಮುತ್ತ`, `${name} చుట్టుపక్కల`)}</h2>
        {!category && <AreaMap lat={area.lat} lon={area.lon} name={name} areas={area.neighbours} lang={lang} />}
        <div>{area.neighbours.filter((n) => !category || !n.kinds || n.kinds.includes(category)).map((n) => <Link key={n.slug} to={`/near/${n.slug}${category ? "/" + category : ""}`}>{local && n.name_local ? n.name_local : n.name}{n.dist !== undefined && <small>{about(n.dist, lang)}</small>}</Link>)}</div>
      </section>}
      <p className="near-all"><Link to="/near" data-testid="near-all">{t(`All areas of ${town.name_en}, A to Z →`, "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು →", `${teIn(town.name_te)} అన్ని ప్రాంతాలు →`)}</Link></p>
  </>;
  // One kind of place: the same page in every city (near/AreaList.tsx).
  if (category) return <div className="near-page area-list-page">
    <AreaList key={slug + category} slug={area?.slug ?? slug} category={category} label={label ?? ""} name={name} title={title} lang={lang} crumbs={crumbs} ready={!!area}
      home={{ id: AREA_PREFIX + (area?.name ?? "").toLowerCase(), name: area?.name ?? "", name_kn: town.second_lang === "kn" ? area?.name_local ?? undefined : undefined,
        name_local: area?.name_local ?? undefined, band: 0, lat: area?.lat ?? 0, lon: area?.lon ?? 0 } as Placed} />
    {area && <div className="wrap" style={{ maxWidth: 960 }}>
      {kinds.length > 1 && <section className="area-also" data-testid="near-also">
        <h2>{t(`Also near ${name}`, `${name} ಬಳಿ ಇನ್ನಷ್ಟು`, `${name} దగ్గర ఇంకా`)}</h2>
        <div>{kinds.filter(([c]) => c !== category).map(([c, n]) => <Link key={c} to={`/near/${slug}/${c}`}><b>{NEAR_LABELS[c]?.[L(lang)] ?? c}</b>
          <small>{n}{near(c) !== undefined && ` · ${about(near(c)!, lang)}`}</small></Link>)}</div>
      </section>}
      {below}</div>}
  </div>;
  return <div className="wrap near-page" style={{ maxWidth: 960 }}>
    {crumbs}
    <h1 data-testid="near-title">{area ? title : "…"}</h1>
    {area && <AreaAnswers slug={area.slug} name={name} answers={area.answers ?? []} travel={area.travel ?? []} lang={lang} />}
    {area && <section className="near-all-kinds">
          <h2>{t(`Everything near ${name}`, `${name} ಬಳಿ ಎಲ್ಲವೂ`, `${name} దగ్గర అన్నీ`)}</h2>
          <div className="near-cats" data-testid="near-cats">
            {kinds.map(([c, n]) => <Link key={c} to={`/near/${slug}/${c}`} className="near-cat">
              <ShopIcon kind={categoryIcon(c)} /><span><b>{NEAR_LABELS[c]?.[L(lang)] ?? c}</b>
                <small>{n} {t(`within ${area.radius / 1000} km`, `· ${area.radius / 1000} ಕಿಮೀ ಒಳಗೆ`, `· ${area.radius / 1000} కి.మీ. లోపు`)}</small></span></Link>)}
          </div>
        </section>}
    {below}
  </div>;
}

/* "All areas" (/near): every area page, A to Z, with a search box and popular areas first. Only areas with enough
   real places have pages (the server decides); tapping one opens its page. */

type AreaLink = { slug: string; name: string; name_local: string | null };
type NearIndex = { groups: { letter: string; areas: AreaLink[] }[]; popular?: string[] };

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
  const popular = useMemo(() => popularOf(all, q.data?.popular), [all, q.data?.popular]);
  const ex = exampleOf(popular);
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
        : ex ? t(`Search an area: ${ex[0]}, ${ex[1]}…`, "", `ప్రాంతం వెతకండి: ${ex[1]}, ${ex[0]}…`) : t("Search an area", "", "ప్రాంతం వెతకండి")}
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
