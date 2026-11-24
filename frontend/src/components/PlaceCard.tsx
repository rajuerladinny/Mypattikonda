import { Link } from "react-router-dom";
import type { PlaceCard as Place } from "../api";
import { Picture } from "./Picture";
import { placePath } from "../util";

export function PlaceCard({ place }: { place: Place }) {
  const href = placePath(place);
  const name = (
    <h3>
      <Link to={href}>{place.name_en}</Link>
    </h3>
  );
  if (!place.cover) {
    // No photos yet: compact text listing until photos are supplied.
    return (
      <article className="card card-compact">
        <div className="card-body">
          {name}
          {place.name_te && <p className="te" lang="te">{place.name_te}</p>}
          <CardMeta place={place} />
        </div>
      </article>
    );
  }
  return (
    <article className="card">
      <div className="card-media">
        <Picture photo={place.cover} sizes="(min-width: 1024px) 380px, (min-width: 600px) 50vw, 100vw" alt="" />
      </div>
      <div className="card-body">
        {name}
        {place.name_te && <p className="te" lang="te">{place.name_te}</p>}
        <CardMeta place={place} />
      </div>
    </article>
  );
}

function CardMeta({ place }: { place: Place }) {
  return (
    <div className="meta">
      <span>{place.category.name_en}</span>
      {place.landmark && <span>📍 {place.landmark}</span>}
      {place.is_fictional && <span className="tag tag-demo">Sample</span>}
    </div>
  );
}
