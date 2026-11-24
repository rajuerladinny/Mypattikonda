import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { useTitle } from "../util";

export function Education() {
  useTitle("Education");
  const cats = useQuery({ queryKey: ["categories", "education"], queryFn: () => api.categories("education") });
  const places = useQuery({ queryKey: ["places", { group: "education" }], queryFn: () => api.places({ group: "education", limit: 100 }) });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / Education</nav>
      <h1>Schools and colleges</h1>
      {cats.data?.map((c) => {
        const items = places.data?.items.filter((p) => p.category.slug === c.slug) ?? [];
        return (
          <section key={c.slug} className="section" aria-labelledby={`c-${c.slug}`}>
            <h2 id={`c-${c.slug}`}>{c.name_en} {c.name_te && <span className="te" lang="te" style={{ fontSize: "1rem" }}>{c.name_te}</span>}</h2>
            {items.length ? (
              <ul className="grid grid-3">{items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
            ) : <p className="muted">Listings are being checked. <Link to="/contact?type=new_listing">Suggest one</Link>.</p>}
          </section>
        );
      })}
    </div>
  );
}
