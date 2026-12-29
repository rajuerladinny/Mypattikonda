import { useEffect, useMemo, useRef, type ReactNode } from "react";
import type { PlaceCard } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { CityRetail } from "./CityRetail";
import { useCityStart } from "./cityStart";
import { useCitySummary, type CityRow } from "./cityNearby";
import { makeTr } from "./cityText";
import { shopKey } from "./localRetail";
import { metresBetween, type Placed } from "./myApartment";
import { labels } from "./NearbyRetail";
import { categoryIcon } from "./categoryIcon";
import { ShopIcon } from "./ShopIcon";
import { SHOP_KINDS } from "./shopKinds";
import "./near-area.css";

/* A town's places from its open map list on its Shops, Doctors, Education and Services pages, under the ones owners
   and editors added (Bengaluru has its own Kodigehalli lists there instead). */

type Kinds = readonly [string, string, string][]; // category, English, Telugu
const SAME_PLACE_M = 300;
const RADIUS_KM = 10; // a town from its centre to its edge; the server looks 5 km in a big city

/** Whether this town's pages carry its map list. */
export function useOnMap(): boolean {
  const { town } = useOoru();
  return !!town.city_list && town.slug !== "bengaluru";
}

/** Buttons for the kinds of places this town has. */
export function TownKinds({ kinds, selected, onPick, from }: { from?: Placed | null; kinds: Kinds; selected: string[]; onPick: (category: string) => void }) {
  const { lang } = useLang();
  const t = makeTr(lang);
  const { chosen } = useCityStart(true);
  const summary = useCitySummary(from ?? chosen, RADIUS_KM), counts = summary.data?.counts ?? {};
  const row = useRef<HTMLDivElement>(null);
  const picked = selected.length === 1 ? selected[0] : "", ready = !!counts[picked];
  const opened = useRef(!!picked); // the address asked for one kind, not a tap here
  useEffect(() => { // opened by a link to one kind: its button may be past the edge of the row
    const box = row.current, on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!picked || !box || !on) return;
    box.scrollLeft += on.getBoundingClientRect().left - box.getBoundingClientRect().left - 16;
    // The page's own entries can push the whole list below the screen: go to it, once, and never after a tap on a button.
    if (opened.current && ready && box.getBoundingClientRect().top > window.innerHeight * 0.8) (box.closest("section") ?? box).scrollIntoView({ block: "start" });
    if (ready) opened.current = false;
  }, [picked, ready]);
  const here = kinds.filter(([c]) => counts[c] || selected.includes(c));
  if (!summary.data && !summary.isError) return <div className="city-cats one-row min-h-[58px]" aria-hidden="true" />; // its place, so the list doesn't jump
  if (here.length < 2) return null;
  const now = selected.length === 1 ? selected[0] : selected.length ? null : "";
  return <div ref={row} className="city-cats one-row" role="group" aria-label={t("Which kind?", "ಯಾವ ಬಗೆ?", "ఏ రకం?")} data-testid="town-kinds">
    <button type="button" aria-pressed={now === ""} onClick={() => onPick("")}><ShopIcon kind="general" />{t("All", "ಎಲ್ಲ", "అన్నీ")}</button>
    {here.map(([c, en, te]) => <button type="button" key={c} aria-pressed={now === c} onClick={() => onPick(now === c ? "" : c)}>
      <ShopIcon kind={categoryIcon(c)} />{t(en, SHOP_KINDS[c]?.name[2] ?? en, te)}</button>)}
  </div>;
}

/** One list. A place with a page of its own (``own``) is not repeated. */
export function TownList({ start, category, term = "", own = [], first = 12, noTypes = false, part }: {
  start: Placed; category: string; term?: string; own?: readonly PlaceCard[]; first?: number; noTypes?: boolean; part?: "first" | "middle" | "last";
}) {
  const { lang } = useLang(), te = lang === "te";
  const pages = JSON.stringify(own.map((p) => [shopKey(p.name_en), p.latitude ?? null, p.longitude ?? null]));
  const only = useMemo(() => {
    const known = JSON.parse(pages) as [string, number | null, number | null][];
    // The same name far from the page's own spot is another place: a town has several "Hindu Temple"s.
    return (s: CityRow) => !known.some(([name, lat, lon]) => name === shopKey(s.name)
      && (lat === null || lon === null || metresBetween({ lat, lon }, s) < SAME_PLACE_M));
  }, [pages]);
  return <CityRetail key={start.id + category + term} category={category} term={term} radius={RADIUS_KM} home={start} kn={lang === "kn"}
    te={te} hero={false} labels={labels} only={only} picker={null} first={first} noTypes={noTypes} part={part} />;
}

/** Several lists under each other, one per category, leaving out those with nothing on the map. */
export function TownLists({ start, of }: { start: Placed; of: readonly { category: string; title: string; own?: readonly PlaceCard[]; first?: number }[] }) {
  const summary = useCitySummary(start, RADIUS_KM), counts = summary.data?.counts;
  // Until the counts are in, only the first list: the others come under it, and none shows just to disappear.
  const some = counts ? of.filter((l) => counts[l.category]) : summary.isError ? of : of.slice(0, 1);
  const shown = some.length ? some : of.slice(0, 1); // nothing at all: one list says so
  return <>{shown.map((l, i) => <section key={l.category} className="town-group" aria-labelledby={`c-${l.category}`}>
    <h3 id={`c-${l.category}`}>{l.title}</h3>
    <TownList start={start} category={l.category} own={l.own} first={l.first}
      part={shown.length === 1 ? undefined : i === 0 ? "first" : i === shown.length - 1 ? "last" : "middle"} />
  </section>)}</>;
}

/** "On the map in Kurnool", where distances start, then the page's list or lists. */
export function TownPlaces({ more, children, from }: { from?: Placed | null; more: boolean; children: (start: Placed) => ReactNode }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const t = makeTr(lang);
  const { chosen, picking, picker, line, cancel } = useCityStart(true);
  if (!chosen) return null;
  return <section className="mt-6 scroll-mt-24" aria-labelledby="town-places-title" data-testid="town-places">
    <h2 id="town-places-title" className="m-0 mb-2">{more
      ? t(`More on the map in ${town.name_en}`, `${town.name_te}: ನಕ್ಷೆಯಲ್ಲಿರುವ ಇನ್ನಷ್ಟು`, `${town.name_te}: మ్యాప్‌లో ఉన్న మరిన్ని`)
      : t(`On the map in ${town.name_en}`, `${town.name_te}: ನಕ್ಷೆಯಲ್ಲಿರುವವು`, `${town.name_te}: మ్యాప్‌లో ఉన్నవి`)}</h2>
    {from ? null : picking ? <>{picker}{cancel}</> : line}
    {children(from ?? chosen)}
  </section>;
}
