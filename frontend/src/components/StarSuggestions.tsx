import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { AREA, useFarPlaces, type LocalRow } from "./areaData";
import { toggleFavourite } from "./favourites";

function mapLink(row: LocalRow) {
  const radius = row.band > 3000 ? "5" : row.band > 1000 ? "3" : "1";
  return "/map?" + new URLSearchParams({ pilot: "kodigehalli", view: "list", radius, q: row.name });
}

// Resolve device IDs only against published pilot rows. No query history or GPS.
export default function StarSuggestions({ stars }: { stars: string[] }) {
  const { lang } = useLang();
  const t = (en: string, te: string, kn: string) => lang === "kn" ? kn : lang === "te" ? te : en;
  const rows = AREA.places.filter(row => !row.check);
  const byId = new Map(rows.map(row => [row.id, row]));
  useFarPlaces(stars.some(id => !byId.has(id)));
  const saved = stars.flatMap(id => byId.get(id) ?? []).reverse();
  if (!saved.length) return null;

  const names = new Set(saved.map(row => row.name.toLowerCase()));
  const similar: { row: LocalRow; source: string }[] = [];
  for (const star of saved) {
    const match = rows.filter(row => row.category === star.category && row.band <= 3000 &&
      !names.has(row.name.toLowerCase()))
      .sort((a, b) => Number(b.area === star.area) - Number(a.area === star.area) || a.band - b.band)[0];
    if (match) {
      similar.push({ row: match, source: star.name });
      names.add(match.name.toLowerCase());
    }
    if (similar.length === 2) break;
  }

  return <>
    <h3>{t("Starred in Kodigehalli","కొడిగేహళ్లిలో ఇష్టమైనవి","ಕೊಡಿಗೇಹಳ್ಳಿಯಲ್ಲಿ ಮೆಚ್ಚಿನವು")}</h3>
    {saved.map(row => <div className="mo-line" key={row.id}>
      <Link to={mapLink(row)}>{row.name}</Link>
      <button onClick={() => toggleFavourite(row.id)} aria-label={t("Unstar ","తీసివేయి ","ತೆಗೆದುಹಾಕಿ ") + row.name}>
        ★ {t("Unstar","తీసివేయి","ತೆಗೆದುಹಾಕಿ")}
      </button>
    </div>)}
    {!!similar.length && <div className="mo-suggest">
      <h3>{t("Similar places","ఇలాంటి ప్రదేశాలు","ಇದೇ ರೀತಿಯ ಸ್ಥಳಗಳು")}</h3>
      {similar.map(({ row, source }) => <Link key={row.id} to={mapLink(row)}>
        <small>{t("Like ","ఇలాంటివి · ","ಇದೇ ರೀತಿ · ")}{source}</small>{row.name} →
      </Link>)}
    </div>}
  </>;
}
