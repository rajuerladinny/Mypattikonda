import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { about } from "./distText";
import { AreaLinks, useNearScreen } from "./AreaLinks";
import { useWords } from "./stockText";
import "./area-foot.css";

/* Under the lists and places of a city with area pages: the way to its areas. The server writes the same links for search
   engines (BY_AREA, _by_area and _around in backend/app/seo.py). */
type Area = { slug: string; name: string; name_local: string | null; count?: number; dist?: number };
type T3 = [string, string, string];

const KINDS: Record<string, { kind: string; title: T3; count: (n: number) => T3 }> = {
  "/doctors": { kind: "hospitals", title: ["Hospitals by area", "ప్రాంతాల వారీగా ఆసుపత్రులు", "ಪ್ರದೇಶವಾರು ಆಸ್ಪತ್ರೆಗಳು"],
    count: (n) => [`${n} hospitals and clinics within 3 km`, `3 కి.మీ. లోపు ${n} ఆసుపత్రులు, క్లినిక్‌లు`, `3 ಕಿಮೀ ಒಳಗೆ ${n} ಆಸ್ಪತ್ರೆ, ಕ್ಲಿನಿಕ್‌ಗಳು`] },
  "/education": { kind: "schools", title: ["Schools by area", "ప్రాంతాల వారీగా బడులు", "ಪ್ರದೇಶವಾರು ಶಾಲೆಗಳು"],
    count: (n) => [`${n} schools within 3 km`, `3 కి.మీ. లోపు ${n} బడులు`, `3 ಕಿಮೀ ಒಳಗೆ ${n} ಶಾಲೆಗಳು`] },
  "/banks": { kind: "banks-atms", title: ["Banks and ATMs by area", "ప్రాంతాల వారీగా బ్యాంకులు, ఏటీఎంలు", "ಪ್ರದೇಶವಾರು ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂಗಳು"],
    count: (n) => [`${n} banks and ATMs within 3 km`, `3 కి.మీ. లోపు ${n} బ్యాంకులు, ఏటీఎంలు`, `3 ಕಿಮೀ ಒಳಗೆ ${n} ಬ್ಯಾಂಕ್, ಎಟಿಎಂಗಳು`] },
};
const TOP = new Set(["/shops", "/metro", "/about", "/visit"]);
const PLACE = /^\/(?:shops|education|cinemas|places|visit|temples)\/([a-z0-9-]+)$/;

export default function AreaFoot() {
  const path = useLocation().pathname.replace(/\/$/, "");
  const { town } = useOoru();
  if (!town.city_list) return null;
  const place = PLACE.exec(path)?.[1];
  if (KINDS[path]) return <ByArea key={path} path={path} />;
  if (TOP.has(path)) return <div className="area-foot"><AreaLinks /></div>;
  return place ? <Around key={place} slug={place} /> : null;
}

function ByArea({ path }: { path: string }) {
  const { w } = useWords();
  const { lang } = useLang();
  const { kind, title, count } = KINDS[path];
  const [box, near] = useNearScreen();
  const q = useQuery({ queryKey: ["near-kinds", kind], queryFn: () => request<{ areas: Area[] }>(`/near-kinds/${kind}`), enabled: near, staleTime: 30 * 60_000 });
  const areas = q.data?.areas ?? [];
  if (!areas.length) return <div ref={box} className="min-h-px" />;
  const name = (a: Area) => (lang === "en" ? a.name : a.name_local ?? a.name);
  return (
    <section className="wrap area-foot" aria-labelledby="by-area-h" data-testid="by-area">
      <h2 id="by-area-h">{w(...title)}</h2>
      <ul className="area-rows">{areas.slice(0, 6).map((a) => <li key={a.slug}><Link to={`/near/${a.slug}/${kind}`}>
        <span><b>{name(a)}</b>{!!a.count && <small>{w(...count(a.count))}</small>}</span><b aria-hidden="true">→</b></Link></li>)}</ul>
      <ul className="area-chips">{areas.slice(6).map((a) => <li key={a.slug}><Link to={`/near/${a.slug}/${kind}`}>{name(a)}</Link></li>)}
        <li><Link to="/near">{w("All areas, A to Z", "అన్ని ప్రాంతాలు", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು")} →</Link></li></ul>
    </section>
  );
}

function Around({ slug }: { slug: string }) {
  const { w } = useWords();
  const { lang } = useLang();
  const [box, near] = useNearScreen();
  const q = useQuery({ queryKey: ["near-place", slug], queryFn: () => request<{ areas: Area[]; temple: boolean }>(`/near-place/${slug}`), enabled: near, staleTime: 30 * 60_000 });
  const areas = q.data?.areas ?? [];
  if (!areas.length) return <div ref={box} className="min-h-px" />;
  return (
    <section className="wrap area-foot" aria-labelledby="around-h" data-testid="around-place">
      <h2 id="around-h">{q.data!.temple ? w("Around this temple", "ఈ ఆలయం చుట్టుపక్కల", "ಈ ದೇವಸ್ಥಾನದ ಸುತ್ತಮುತ್ತ")
        : w("Around this place", "ఈ చోటు చుట్టుపక్కల", "ಈ ಸ್ಥಳದ ಸುತ್ತಮುತ್ತ")}</h2>
      <p>{w("Food, medical shops, ATMs and more in the nearest areas", "దగ్గరి ప్రాంతాల్లో హోటళ్లు, మందుల షాపులు, ఏటీఎంలు, ఇంకా ఎన్నో", "ಹತ್ತಿರದ ಪ್ರದೇಶಗಳಲ್ಲಿ ಹೋಟೆಲ್, ಔಷಧ ಅಂಗಡಿ, ಎಟಿಎಂ ಮತ್ತು ಇನ್ನಷ್ಟು")}</p>
      <ul className="area-rows">{areas.map((a) => <li key={a.slug}><Link to={`/near/${a.slug}`}>
        <span><b>{lang === "en" ? a.name : a.name_local ?? a.name}</b><small>{about(a.dist!, lang)}</small></span><b aria-hidden="true">→</b></Link></li>)}</ul>
    </section>
  );
}
