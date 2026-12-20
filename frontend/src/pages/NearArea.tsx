import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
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

  // Opening an area page measures from that area (once per area; the visitor can Change it back).
  useEffect(() => {
    if (area && home.id !== AREA_PREFIX + area.name.toLowerCase()) saveArea(area);
  }, [area?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isError || (area && category && !(category in area.counts))) return <NotFound />;
  return <div className="wrap near-page" style={{ maxWidth: 960 }}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("Bengaluru", "ಬೆಂಗಳೂರು")}</Link> / {category && area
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
    </>}
  </div>;
}
