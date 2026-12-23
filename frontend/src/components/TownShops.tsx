import { useMemo } from "react";
import type { PlaceCard } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { CityRetail } from "./CityRetail";
import { useCityStart } from "./cityStart";
import { useCitySummary, type CityRow } from "./cityNearby";
import { SHOP_CATS, makeTr } from "./cityText";
import { shopKey } from "./localRetail";
import { labels } from "./NearbyRetail";
import { categoryIcon } from "./PilotStart";
import { ShopIcon } from "./ShopIcon";
import "./near-area.css";

/* A town's shops, places to eat and places to stay from its open map list, on the Shops page under the shops that
   owners and editors added (Bengaluru has its own Kodigehalli lists there instead). */

const ALL = SHOP_CATS.map(([c]) => c).join(",");
const RADIUS_KM = 10; // a town from its centre to its edge; the server looks 5 km in a big city

/** Buttons for the kinds of shops this town has. */
export function TownShopKinds({ selected, onPick }: { selected: string[]; onPick: (category: string) => void }) {
  const { lang } = useLang();
  const t = makeTr(lang);
  const { chosen } = useCityStart(true);
  const counts = useCitySummary(chosen, RADIUS_KM).data?.counts ?? {};
  const kinds = SHOP_CATS.filter(([c]) => counts[c] || selected.includes(c));
  if (kinds.length < 2) return null;
  const now = selected.length === 1 ? selected[0] : selected.length ? null : "";
  return <div className="city-cats one-row" role="group" aria-label={t("Kind of shop", "", "దుకాణం రకం")} data-testid="town-shop-kinds">
    <button type="button" aria-pressed={now === ""} onClick={() => onPick("")}><ShopIcon kind="general" />{t("All", "", "అన్నీ")}</button>
    {kinds.map(([c, en, te]) => <button type="button" key={c} aria-pressed={now === c} onClick={() => onPick(now === c ? "" : c)}>
      <ShopIcon kind={categoryIcon(c)} />{t(en, "", te)}</button>)}
  </div>;
}

/** The list itself. A shop with a page of its own (``own``) is not repeated. */
export function TownShops({ category, term, own }: { category: string; term: string; own: readonly PlaceCard[] }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const t = makeTr(lang);
  const { chosen, picking, picker, line, cancel } = useCityStart(true);
  const names = own.map((p) => shopKey(p.name_en)).join(" ");
  const only = useMemo(() => {
    const known = new Set(names.split(" "));
    return (s: CityRow) => !known.has(shopKey(s.name));
  }, [names]);
  if (!chosen) return null;
  return <section className="mt-6" aria-labelledby="town-shops-title" data-testid="town-shops">
    <h2 id="town-shops-title" className="m-0 mb-2">{own.length
      ? t(`More on the map in ${town.name_en}`, "", `${town.name_te}: మ్యాప్‌లో ఉన్న మరిన్ని`)
      : t(`On the map in ${town.name_en}`, "", `${town.name_te}: మ్యాప్‌లో ఉన్నవి`)}</h2>
    {picking ? <>{picker}{cancel}</> : line}
    <CityRetail key={chosen.id + category + term} category={category || ALL} term={term} radius={RADIUS_KM} home={chosen} kn={false}
      te={lang === "te"} hero={false} labels={labels} only={only} picker={null} first={12} noTypes />
  </section>;
}
