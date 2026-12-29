import { forApp } from "../inApp";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ApartmentPicker } from "./ApartmentPicker";
import { labels as typeLabels, localCandidates } from "./NearbyRetail";
import { ShopIcon } from "./ShopIcon";
import { ANCHOR, HERE_ID, fromOrigin, hasPosition, isAway, metresBetween, originsWith, saveArea, saveHere,
  useConfirmedRows, useMyApartment, usePositions, withPositions, CITY_CENTRE, type Origin, type Placed } from "./myApartment";
import { cityCategories, useCitySummary } from "./cityNearby";
import { useFarPlaces } from "./areaData";
import "./pilot-start.css";

/* The top of the Kodigehalli guide: where distances start (with Change), category pills with live counts,
   and, before anything is chosen, the closest place in a few everyday categories. Every number comes from
   the same lists the cards use, measured from the chosen starting point. */

// Categories offered as pills, in this order. The full set stays in the "All categories" sheet.
export const PILL_CATEGORIES = forApp(["restaurants", "kirana", "pharmacies", "schools", "bakeries", "hospitals",
  "home-hardware", "salons", "repairs-services", "cafes-juice", "fruit-veg-flowers", "apartments"] as const);
const POPULAR = forApp(["restaurants", "kirana", "pharmacies", "schools"] as const);
const SHORT: Record<string, [string, string]> = {
  restaurants: ["Food", "ಊಟ"], kirana: ["Groceries", "ದಿನಸಿ"], pharmacies: ["Medicines", "ಔಷಧ"],
  hospitals: ["Clinics", "ಕ್ಲಿನಿಕ್"], "home-hardware": ["Hardware", "ಹಾರ್ಡ್‌ವೇರ್"], "cafes-juice": ["Cafés", "ಕೆಫೆ"],
  "fruit-veg-flowers": ["Fruit & veg", "ಹಣ್ಣು ತರಕಾರಿ"], "repairs-services": ["Tailor & repairs", "ಟೈಲರ್ ದುರಸ್ತಿ"],
  // the rest as in LakeGuide.tsx, written here because every city loads this file and only Bengaluru needs that one
  apartments: ["Apartments", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು"], bakeries: ["Bakeries", "ಬೇಕರಿಗಳು"], schools: ["Schools", "ಶಾಲೆಗಳು"],
  salons: ["Salons", "ಸಲೂನ್‌ಗಳು"], "auto-repair": ["Mechanics", "ಮೆಕ್ಯಾನಿಕ್‌ಗಳು"], colleges: ["Colleges", "ಕಾಲೇಜುಗಳು"],
  "stationery-gifts": ["Gift shops", "ಉಡುಗೊರೆ ಅಂಗಡಿ"], "hotels-lodges": ["Hotels", "ಹೋಟೆಲ್‌ಗಳು"],
  "places-of-worship": ["Worship", "ಪ್ರಾರ್ಥನಾ ಸ್ಥಳಗಳು"], "malls-entertainment": ["Malls", "ಮಾಲ್‌ಗಳು"],
  "tuition-preschools": ["Preschool & tuition", "ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್"],
  "banks-atms": ["Banks & ATMs", "ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ"], "gyms-yoga": ["Fitness & yoga", "ಜಿಮ್ ಮತ್ತು ಯೋಗ"],
  "pet-care": ["Pet care", "ಸಾಕುಪ್ರಾಣಿ ಆರೈಕೆ"], "transport-stops": ["Bus, metro & rail", "ಸಾರಿಗೆ ನಿಲ್ದಾಣಗಳು"],
  parks: ["Parks", "ಉದ್ಯಾನಗಳು"],
};
// Icon kinds for category keys the shop icons don't know by that name.
const ICON: Record<string, string> = { hospitals: "pharmacy", "tuition-preschools": "school", apartments: "apartment", parks: "park" };
export const categoryIcon = (c: string) => ICON[c] ?? c;
export const categoryLabel = (c: string, kn: boolean) => label(c, kn);
const label = (c: string, kn: boolean) => {
  const s = SHORT[c];
  return s ? s[kn ? 1 : 0] : c;
};
const km = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);

/** The starting point every Kodigehalli list measures from, shared by every list on the page. */
export function useStart(): [Origin, (id: string) => void, Origin[]] {
  const positions = usePositions();
  const confirmed = useConfirmedRows();
  const origins = useMemo(() => originsWith(positions, confirmed), [positions, confirmed]);
  const [home, choose] = useMyApartment(origins);
  return [home, choose, origins];
}

type Near = { name: string; type: string; area: string; band: number; fromAnchor?: boolean };
/** Per category within the radius, measured from the starting point: how many, and the nearest. Away from
    Kodigehalli the numbers come from the whole-city list on the server. */
function useNearby(categories: readonly string[], radius: number): Record<string, { n: number; first?: Near }> {
  const positions = usePositions();
  const confirmed = useConfirmedRows();
  const [home] = useStart();
  const away = isAway(home);
  const city = useCitySummary(away ? (home as Placed) : null, radius).data;
  useFarPlaces(!away && (radius > 3 || (home.id !== ANCHOR.id && hasPosition(home))));
  return useMemo(() => Object.fromEntries(categories.map((c) => {
    if (away) {
      const cats = cityCategories(c, city?.counts ?? {});
      const first = cats.map((k) => city!.nearest[k]).sort((a, b) => a.dist - b.dist)[0];
      return [c, { n: cats.reduce((sum, k) => sum + city!.counts[k], 0), first: first && { ...first, area: first.area ?? "" } }];
    }
    const rows = fromOrigin(withPositions(localCandidates(c, "", confirmed), positions), home)
      .filter((r) => r.band <= radius * 1000).sort((a, b) => a.band - b.band);
    return [c, { n: rows.length, first: rows[0] }];
  })), [categories, radius, positions, confirmed, home, away, city]);
}

export function StartLine({ kn, radius }: { kn: boolean; radius: number }) {
  const [home, choose, origins] = useStart();
  const [msg, setMsg] = useState<{ text: string; away?: boolean }>();
  const t = (en: string, k: string) => (kn ? k : en);
  const here = home.id === HERE_ID;
  const placed = hasPosition(home);
  const locate = () => {
    if (!("geolocation" in navigator)) { setMsg({ text: t("This phone can't share its location. Pick your apartment instead.", "ಈ ಫೋನ್ ಸ್ಥಳ ಹಂಚಿಕೊಳ್ಳಲು ಆಗದು. ಬದಲಿಗೆ ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಆರಿಸಿ.") }); return; }
    setMsg({ text: t("Finding your location…", "ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…") });
    navigator.geolocation.getCurrentPosition((p) => {
      const { latitude: lat, longitude: lon } = p.coords;
      if (saveHere(lat, lon)) { setMsg(undefined); return; }
      const away = Math.max(1, Math.round(metresBetween(CITY_CENTRE, { lat, lon }) / 1000));
      setMsg({ away: true, text: t(`You're about ${away} km from Bengaluru's centre, outside the city we cover so far. Choose an area by name, or ask for your town.`,
        `ನೀವು ಬೆಂಗಳೂರು ಕೇಂದ್ರದಿಂದ ಸುಮಾರು ${away} ಕಿಮೀ ದೂರದಲ್ಲಿದ್ದೀರಿ, ನಾವು ಈಗ ಒಳಗೊಂಡಿರುವ ನಗರದ ಹೊರಗೆ. ಪ್ರದೇಶವನ್ನು ಹೆಸರಿನಿಂದ ಆರಿಸಿ, ಅಥವಾ ನಿಮ್ಮ ಊರಿಗೆ ಕೇಳಿ.`) });
    }, () => setMsg({ text: t("Location is off for this site. Allow it and try again, or pick your apartment.", "ಈ ಸೈಟ್‌ಗೆ ಸ್ಥಳ ಆಫ್ ಆಗಿದೆ. ಅನುಮತಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಆರಿಸಿ.") }),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }); // 0: a tap asks afresh, never the rough answer a background check left behind
  };
  return <>
    <ApartmentPicker kn={kn} home={home} variant="start" onHere={locate} onPick={(id) => { setMsg(undefined); choose(id); }}
      onArea={(l) => { setMsg(undefined); saveArea(l); }}
      origins={origins.filter((o) => o.id !== ANCHOR.id && (o.id === home.id || o.band <= radius * 1000))}
      title={here ? t("Your location", "ನಿಮ್ಮ ಸ್ಥಳ") : kn && home.name_kn ? home.name_kn : home.name}
      note={!placed ? t("Not on the map yet · measuring from Sowmya Sankalp", "ಇನ್ನೂ ನಕ್ಷೆಯಲ್ಲಿಲ್ಲ · ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ ಅಳತೆ")
        : isAway(home) ? t("Bengaluru-wide map data", "ಬೆಂಗಳೂರಿನಾದ್ಯಂತದ ನಕ್ಷೆ ಮಾಹಿತಿ")
 : undefined} />
    {msg && <p className="start-msg" role="status" data-testid="start-msg">{msg.text}
      {msg.away && <> <Link to="/neighbourhood">{t("Ask for your town →", "ನಿಮ್ಮ ಊರಿಗೆ ಕೇಳಿ →")}</Link></>}</p>}
  </>;
}

/** The green top block for pages other than the map: where distances start (with Change), how far,
    then whatever the page filters by (category pills, specialties). Same look and same starting point as the map. */
export function StartHead({ kn, radius, onRadius, testid, children }: {
  kn: boolean; radius: number; onRadius: (km: number) => void; testid: string; children?: React.ReactNode;
}) {
  return <section className="start-head" data-testid={testid}>
    <div className="start-top"><StartLine kn={kn} radius={radius} /></div>
    <div className="start-row">
      <div className="start-km" role="group" aria-label={kn ? "ಎಷ್ಟು ದೂರ" : "How far"}>
        {[1, 3, 5].map((k) => <button key={k} type="button" aria-pressed={k === radius} onClick={() => onRadius(k)}>{k} {kn ? "ಕಿಮೀ" : "km"}</button>)}
      </div>
    </div>
    {children}
  </section>;
}

/** One swipeable row of category pills with how many places each has within the radius. */
export function CategoryPills({ kn, radius, value, onPick, all }: {
  kn: boolean; radius: number; value: string; onPick: (id: string) => void; all: React.ReactNode;
}) {
  const near = useNearby(PILL_CATEGORIES, radius);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [value]); // the chosen one moves to the front
  const order = value && PILL_CATEGORIES.includes(value as never) ? [value, ...PILL_CATEGORIES.filter((c) => c !== value)] : PILL_CATEGORIES;
  return <div ref={row} className="start-pills" role="group" aria-label={kn ? "ವಿಭಾಗಗಳು" : "Categories"} data-tour="category">
    {all}
    {order.map((c) => <button type="button" key={c} className="start-pill" aria-pressed={c === value} data-pill={c}
      onClick={() => onPick(c === value ? "" : c)}>
      <ShopIcon kind={categoryIcon(c)} />
      <span><b>{label(c, kn)}</b><small>{near[c].n} {kn ? "ಸ್ಥಳ" : near[c].n === 1 ? "place" : "places"}</small></span>
    </button>)}
  </div>;
}

/** Before a category is chosen: the closest place in a few everyday categories. */
export function PopularNear({ kn, radius, onPick }: { kn: boolean; radius: number; onPick: (category: string) => void }) {
  const near = useNearby(POPULAR, radius);
  const picks = POPULAR.map((c) => [c, near[c].first] as const).filter((p): p is readonly [typeof POPULAR[number], Near] => !!p[1]);
  if (!picks.length) return null;
  return <section className="start-popular" data-testid="popular-near" aria-labelledby="popular-title">
    <h2 id="popular-title">{kn ? "ನಿಮ್ಮ ಹತ್ತಿರ ಜನಪ್ರಿಯ" : "Popular near you"}
      <small>{kn ? `ಪ್ರತಿಯೊಂದರಲ್ಲಿ ಅತಿ ಹತ್ತಿರದ್ದು, ${radius} ಕಿಮೀ ಒಳಗೆ` : `closest in each, within ${radius} km`}</small></h2>
    {picks.map(([c, r]) => <button type="button" key={c} className="start-pop" onClick={() => onPick(c)} data-testid="popular-pick"
      aria-label={`${label(c, kn)}: ${r.name}, ${km(r.band)}. ${kn ? "ಎಲ್ಲವನ್ನೂ ನೋಡಿ" : "See all"}`}>
      <ShopIcon kind={r.type} />
      <span className="start-pop-text"><small>{label(c, kn)}</small><b>{r.name}</b>
        <span>{typeLabels[r.type]?.[kn ? 1 : 0] ?? r.area}</span></span>
      <i>{r.fromAnchor ? "≈ " : ""}{km(r.band)}</i>
    </button>)}
  </section>;
}
