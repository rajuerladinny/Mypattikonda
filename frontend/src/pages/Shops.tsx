import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { useTitle } from "../util";

/** Query and filters live in the URL so results can be shared, survive orientation
 *  changes and are restored when returning from a listing. */
export function Shops() {
  useTitle("Shop Listings");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const selected = params.getAll("category");
  const [draftQ, setDraftQ] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();

  const cats = useQuery({ queryKey: ["categories", "shops"], queryFn: () => api.categories("shops") });
  const places = useQuery({
    queryKey: ["places", { group: "shops", q, selected }],
    queryFn: () => api.places({ group: "shops", q, category: selected, limit: 60 }),
    placeholderData: keepPreviousData,
  });

  const update = (next: { q?: string; category?: string[] }) => {
    const sp = new URLSearchParams();
    const nq = next.q ?? q;
    if (nq) sp.set("q", nq);
    (next.category ?? selected).forEach((c) => sp.append("category", c));
    setParams(sp, { replace: true });
  };
  const toggle = (slug: string) =>
    update({ category: selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug] });

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / Shop Listings</nav>
      <h1>Shop listings</h1>
      <form
        role="search"
        className="search"
        style={{ marginTop: 0, marginBottom: 24 }}
        onSubmit={(e) => { e.preventDefault(); update({ q: draftQ.trim() }); }}
      >
        <label htmlFor="shop-q">Find a shop by name or landmark</label>
        <div className="search-row">
          <input id="shop-q" type="search" value={draftQ} onChange={(e) => setDraftQ(e.target.value)} placeholder="e.g. Ambedkar Circle" />
          <button className="btn" type="submit">Search</button>
        </div>
      </form>

      <div className="listing-layout">
        <div>
          <button
            type="button"
            className="btn btn-quiet filters-toggle"
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={() => setFiltersOpen((o) => !o)}
          >
            <span>Filters{selected.length > 0 && ` (${selected.length})`}</span>
            <span aria-hidden="true">{filtersOpen ? "▴" : "▾"}</span>
          </button>
          <div id={filtersId} className="filters" hidden={!filtersOpen} style={{ marginTop: 8 }}>
            <fieldset>
              <legend>Shop type</legend>
              {cats.data?.map((c) => (
                <label key={c.slug} className="check">
                  <input type="checkbox" checked={selected.includes(c.slug)} onChange={() => toggle(c.slug)} />
                  <span>{c.name_en} {c.name_te && <span className="te small" lang="te">{c.name_te}</span>} <span className="muted small">({c.place_count})</span></span>
                </label>
              ))}
            </fieldset>
            {(selected.length > 0 || q) && (
              <button type="button" className="btn btn-quiet" style={{ marginTop: 8, width: "100%" }}
                onClick={() => { setDraftQ(""); setParams(new URLSearchParams(), { replace: true }); }}>
                Clear filters
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="result-bar" aria-live="polite">
            <p style={{ margin: 0 }} className="muted">
              {places.data ? `${places.data.total} ${places.data.total === 1 ? "shop" : "shops"}` : "Loading…"}
              {q && <> matching “{q}”</>}
            </p>
            <Link to="/shops/demo/">View demo shop</Link>
          </div>
          {places.data && places.data.items.length > 0 && (
            <ul className="grid grid-3" style={{ opacity: places.isPlaceholderData ? 0.6 : 1 }}>
              {places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}
            </ul>
          )}
          {places.data?.total === 0 && (
            <div className="panel panel-mist">
              <p>No shops match yet. Try another landmark or spelling.</p>
              <Link to="/contact?type=new_listing">Suggest a shop</Link>
            </div>
          )}
          <div className="merchant-cta" style={{ marginTop: 32 }}>
            <p><strong>List your shop</strong> — a maintained page you can share on WhatsApp.</p>
            <div className="btn-row">
              <Link className="btn" to="/list-your-shop">List your shop</Link>
              <Link className="btn btn-secondary" to="/shops/demo/">View demo shop</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
