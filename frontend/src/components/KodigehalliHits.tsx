import { areaReady } from "./areaStore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

/** Bengaluru only: places from the Kodigehalli reference lists (shops, apartments, schools, temples…)
 *  that match the search. Includes bundled aliases and resident tips. The lists are loaded only for Bengaluru searches. Each result opens the Kodigehalli map. */
import { placeMatcher } from "./placeMatch";
import { alreadyShown, type SearchPoint } from "./searchPlaces";
type Row = SearchPoint & { category: string; area: string; band: number };
type Lists = { openNow: typeof import("./placeDetails").openNow; rows: readonly Row[]; aliases: (name: string) => string[]; key: (s: string) => string; types: readonly (readonly string[])[] };

export function matchLocal(q: string, lists: Lists, max = 12): Row[] {
  const whole = lists.key(q);
  if (whole.length < 2) return [];
  const words = q.split(/\s+/).map(lists.key).filter((w) => w.length >= 2);
  const smart=placeMatcher(q);
  const score = (r: Row) => {
    const names = [r.name, ...lists.aliases(r.name)].map(lists.key);
    if (names.some((n) => n === whole)) return 0;
    if (names.some((n) => n.startsWith(whole))) return 1;
    if (names.some((n) => n.includes(whole))) return 2;
    if (words.length > 1 && names.some((n) => words.every((w) => n.includes(w)))) return 3;
    return smart(r,lists.aliases(r.name)) ? 4 : -1;
  };
  return lists.rows.map((r) => [score(r), r] as const).filter(([s]) => s >= 0)
    .sort((a, b) => a[0] - b[0] || a[1].band - b[1].band || a[1].name.localeCompare(b[1].name))
    .slice(0, max).map(([, r]) => r);
}

export function KodigehalliHits({ q, onCount, openOnly, directory }: { q: string; onCount: (rows: SearchPoint[]) => void; openOnly: boolean; directory: SearchPoint[] }) {
  const { lang } = useLang();
  const city = useOoru().town.slug === "bengaluru";
  const [lists, setLists] = useState<Lists | null>(null);
  useEffect(() => {
    if (!city || lists) return;
    let live = true;
    // Search covers every place, so the far ones (see areaData) are loaded first.
    areaReady().then(() => Promise.all([import("./localRetail"), import("./LakeGuide"), import("./ResidentShops"), import("./placeDetails"), import("./areaData").then((a) => a.loadFarPlaces())])).then(([r, g, t, details]) => {
      // Resident tips (e.g. Q-Mart, opposite Sowmya Sankalp) are shown as tips, with no category of their own.
      const tips: Row[] = t.residentTips.map((x) => ({ name: x.name, category: "resident-tip", area: x.landmark, band: Infinity }));
      if (live) setLists({ openNow: details.openNow, rows: [...(r.localRetail as readonly Row[]), ...tips], aliases: r.localAliases, key: r.shopKey, types: g.lakeTypes });
    });
    return () => { live = false; };
  }, [city, lists]);
  const kn = lang === "kn";
  const hits = city && lists ? matchLocal(q, lists, lists.rows.length).filter(row =>
    (!openOnly || (row.id && lists.openNow(row.id, kn)?.open)) && !alreadyShown(row, directory)).slice(0, 12) : [];
  const ids = JSON.stringify(hits.map(({ id, name, lat, lon }) => ({ id, name, lat, lon })));
  useEffect(() => { onCount(JSON.parse(ids)); }, [ids, onCount]);
  if (!hits.length || !lists) return null;
  const label = (c: string) => { if (c === "resident-tip") return kn ? "ನಿವಾಸಿಗಳ ಮಾಹಿತಿ" : "Resident tip"; const t = lists.types.find(([id]) => id === c); return t ? (kn ? t[2] : t[1]) : c; };
  const far = (m: number) => (m <= 100 ? (kn ? "100 ಮೀ ಒಳಗೆ" : "within 100 m") : m < 1000 ? (kn ? `ಸುಮಾರು ${m} ಮೀ` : `about ${m} m`) : (kn ? `ಸುಮಾರು ${m / 1000} ಕಿಮೀ` : `about ${m / 1000} km`));
  return (
    <section className="section" aria-labelledby="kodi-h" data-testid="kodigehalli-hits">
      <h2 id="kodi-h">{kn ? "ಕೊಡಿಗೇಹಳ್ಳಿಯಲ್ಲಿ (ಸೌಮ್ಯ ಸಂಕಲ್ಪ ಹತ್ತಿರ)" : "In Kodigehalli (near Sowmya Sankalp)"}</h2>
      <p className="small muted">{kn ? "ದೂರಗಳು ಸೌಮ್ಯ ಸಂಕಲ್ಪದಿಂದ ನೇರ ಅಂದಾಜು. ಹೆಚ್ಚಿನ ಸ್ಥಳಗಳನ್ನು ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ." : "Distances are straight-line estimates from Sowmya Sankalp. Most places are not checked yet."}</p>
      <ul className="route-list">
        {hits.map((h) => (
          <li key={h.id ?? h.name + h.category}>
            <Link to={`/map?${new URLSearchParams({ pilot: "kodigehalli", view: "list", ...(h.category === "resident-tip" ? {} : { radius: h.band > 3000 ? "5" : h.band > 1000 ? "3" : "1" }), q: h.name })}`}>
              <span><strong>{h.name}</strong> <span className="small muted">· {label(h.category)}</span>
                {h.id && <span className="block small">{lists.openNow(h.id, kn)?.text}</span>}</span>
              <span className="small muted">{h.area}{h.category !== "resident-tip" && " · " + far(h.band)}</span>
            </Link>
          </li>))}
      </ul>
    </section>
  );
}
