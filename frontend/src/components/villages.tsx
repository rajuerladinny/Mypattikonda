import "./villages.css";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { forApp } from "../inApp";

/* The villages around a town: the cards on its home page, on "Nearby towns" and under each village's page. What is known
   about a village comes from the server (backend villages.py), so a town with villages in its list needs nothing here. */

export interface Village {
  slug: string; name_en: string; name_te: string | null; kind: string; mandal: string | null; mandal_te?: string | null; district_en?: string | null; district_te?: string | null;
  summary_en: string | null; summary_te: string | null; road_km: number | null; latitude: number | null; longitude: number | null;
  kinds?: string[]; site?: string | null; stories?: boolean; near?: boolean;
}

/** The same question "Town or village" lists ask (TownSelect.tsx), so the home page asks it once. */
export const useVillages = () => useQuery({ queryKey: ["towns"], queryFn: () => request<Village[]>("/towns"), staleTime: 10 * 60_000 });

export const KIND_ICON: Record<string, [icon: string, tint: string]> = {
  hospital: ["🏥", "#fde6e2"], clinic: ["🩺", "#e3effc"], pharmacy: ["💊", "#fde6e2"], school: ["🎓", "#fdf0d2"], temple: ["🛕", "#fdf0d2"],
  worship: ["🙏", "#fdf0d2"], heritage: ["🪨", "#efe9df"], train: ["🚉", "#e3effc"], bus: ["🚌", "#e3effc"], bank: ["🏦", "#efe8fb"],
  atm: ["🏧", "#efe8fb"], loan: ["🪙", "#fdf0d2"], fuel: ["⛽", "#e2f3ea"], gas: ["🔥", "#fde6e2"], grocery: ["🛒", "#e2f3ea"],
  food: ["🍛", "#fdf0d2"], vehicles: ["🏍️", "#e3effc"], hall: ["🎊", "#efe8fb"], office: ["🏛️", "#e2f3ea"],
};
// What a card names, the most telling first: a village with a station is known by it.
const TELL: [kind: string, en: string, te: string][] = [
  ["heritage", "historic place", "చారిత్రక స్థలం"], ["bank", "banks", "బ్యాంకులు"], ["train", "railway station", "రైల్వే స్టేషన్"],
  ["hospital", "hospital", "ఆసుపత్రి"], ["school", "school", "పాఠశాల"], ["temple", "temples", "గుళ్లు"], ["worship", "place of worship", "ప్రార్థనా స్థలం"],
  ["bus", "bus stop", "బస్ స్టాప్"], ["office", "public office", "ప్రజా కార్యాలయం"], ["fuel", "petrol bunk", "పెట్రోల్ బంకు"],
];

export const kmText = (km: number, lang: string) => `${km} ${lang === "te" ? "కి.మీ." : lang === "kn" ? "ಕಿ.ಮೀ." : "km"}`;

function Card({ v }: { v: Village }) {
  const { pick, lang } = useLang();
  const there = forApp(TELL).filter(([k]) => v.kinds?.includes(k));
  const [icon, tint] = KIND_ICON[there[0]?.[0]] ?? ["🏘️", "#e2f3ea"];
  const words = there.slice(0, 3).map(([, en, te]) => pick(en, te)).join(", ");
  const other = lang === "en" ? v.name_te : v.name_en;
  return (
    <Link to={`/towns/${v.slug}`}>
      <i style={{ background: tint }} aria-hidden="true">{icon}</i>
      <b>{pick(v.name_en, v.name_te)}</b>{other && <em>{other}</em>}
      {v.road_km && <strong>{kmText(v.road_km, lang)} <small>{pick("by road", "రోడ్డు దూరం")}</small></strong>}
      {v.site ? <span>{pick("Has its own Mana Ooru site", "సొంత మన ఊరు సైట్ ఉంది")}</span> : words && <span>{words.charAt(0).toUpperCase() + words.slice(1)}</span>}
    </Link>
  );
}

const byRoad = (a: Village, b: Village) => (a.road_km ?? 999) - (b.road_km ?? 999);

/** A row to swipe: the near villages, closest first. */
export function VillageRow({ rows }: { rows: Village[] }) {
  return <ul className="village-row" data-testid="village-row">{[...rows].sort(byRoad).map((v) => <li key={v.slug}><Card v={v} /></li>)}</ul>;
}

export function VillageGrid({ rows }: { rows: Village[] }) {
  return <ul className="village-grid">{[...rows].sort(byRoad).map((v) => <li key={v.slug}><Card v={v} /></li>)}</ul>;
}

/** The home page's part; it leaves itself out in a town without villages on the map. */
export function VillagesNear() {
  const { pick } = useLang();
  const near = (useVillages().data ?? []).filter((v) => v.near);
  if (near.length < 2) return null;
  return (
    <section className="town-part" aria-labelledby="villages-h">
      <div className="wrap town-head"><h2 id="villages-h">{pick("Villages near {town}", "{townTe} దగ్గరి ఊళ్లు")}</h2>
        <Link to="/towns">{pick("See all", "అన్నీ చూడండి")} →</Link></div>
      <VillageRow rows={near} />
    </section>
  );
}
