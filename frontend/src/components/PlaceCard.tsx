import { Link } from "react-router-dom";
import type { PlaceCard as Place } from "../api";
import { useLang } from "../i18n";
import { OpenBadge } from "./OpenBadge";
import { PaidLabel } from "./Paid";
import { Picture } from "./Picture";
import { placePath } from "../util";

export function PlaceCard({ place }: { place: Place }) {
  const { pick, lang } = useLang();
  const primary = pick(place.name_en, place.name_te);
  const secondary = lang === "te" ? place.name_en : place.name_te;
  const body = (
    <div className="card-body">
      {place.featured && <p className="m-0 mb-1.5"><PaidLabel /></p>}
      <h3><Link to={placePath(place)} lang={lang === "te" && place.name_te ? "te" : undefined}>{primary}</Link></h3>
      {secondary && secondary !== primary && <p className="te" lang={lang === "te" ? "en" : "te"}>{secondary}</p>}
      <OpenBadge status={place.open_status} compact />
      <CardMeta place={place} />
    </div>
  );
  if (!place.cover) {
    // No photos yet: compact text listing until photos are supplied.
    return <article className={`card card-compact${place.featured ? " ring-2 ring-turmeric-400" : ""}`}>{body}</article>;
  }
  return (
    <article className={`card${place.featured ? " ring-2 ring-turmeric-400" : ""}`}>
      <div className="card-media">
        <Picture photo={place.cover} sizes="(min-width: 1024px) 380px, (min-width: 600px) 50vw, 100vw" alt="" />
      </div>
      {body}
    </article>
  );
}

function CardMeta({ place }: { place: Place }) {
  const { t, pick, lang } = useLang();
  const dl = place.delivers_to ?? [];
  const name = (a: { name_en: string; name_te: string | null }) => (lang === "en" ? a.name_en : a.name_te ?? a.name_en);
  return (
    <div className="meta">
      <span>{pick(place.category.name_en, place.category.name_te)}</span>
      {(place.landmark || place.locality || place.area) && (
        <span className="break-words">📍 {Array.from(new Set([
          place.landmark?.trim(), place.locality?.trim(), place.area && name(place.area).trim(),
        ].filter(Boolean))).join(" · ")}</span>
      )}
      {dl.length > 0 && <span>🛵 {t("place.deliversTo")} {dl.slice(0, 3).map(name).join(", ")}{dl.length > 3 && ` +${dl.length - 3}`}</span>}
      {place.is_fictional && <span className="tag tag-demo">{t("sample")}</span>}
    </div>
  );
}
