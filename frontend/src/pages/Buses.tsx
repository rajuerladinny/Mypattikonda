import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { NotFound } from "./NotFound";
import { formatDate, useTitle } from "../util";

export function Buses() {
  useTitle("Buses");
  const [q, setQ] = useState("");
  const routes = useQuery({ queryKey: ["bus-routes", q], queryFn: () => api.busRoutes(q) });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / Buses</nav>
      <h1>Buses from Pattikonda</h1>
      <div className="search" style={{ marginTop: 0, maxWidth: 560 }}>
        <label htmlFor="route-q">Where are you going?</label>
        <input id="route-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Kurnool, కర్నూలు" />
      </div>
      <ul className="route-list" style={{ marginTop: 24 }} aria-live="polite">
        {routes.data?.map((r) => (
          <li key={r.slug}>
            <Link to={`/buses/${r.slug}`}>
              <span>{r.origin} → <strong>{r.destination}</strong>{r.destination_te && <span className="te" lang="te"> · {r.destination_te}</span>}</span>
              <span className="small muted">{r.operator}</span>
            </Link>
          </li>
        ))}
      </ul>
      {routes.data?.length === 0 && <p className="muted">No routes found.</p>}
    </div>
  );
}

export function BusRoutePage() {
  const { slug } = useParams();
  const r = useQuery({ queryKey: ["bus-route", slug], queryFn: () => api.busRoute(slug!), retry: false });
  useTitle(r.data ? `${r.data.origin} to ${r.data.destination}` : "Bus route");
  if (r.error instanceof ApiError && r.error.status === 404) return <NotFound what="route" />;
  if (!r.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 240, marginTop: 48 }} /></div>;
  const route = r.data;
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to="/buses">Buses</Link> / {route.destination}</nav>
      <h1>{route.origin} to {route.destination}</h1>
      {route.destination_te && <p className="te" lang="te" style={{ fontSize: "1.25rem" }}>{route.destination_te}</p>}
      <div className="panel">
        <h2 style={{ fontSize: "1.25rem" }}>Where to board</h2>
        <p style={{ fontSize: "1.125rem" }}><strong>{route.boarding_point}</strong></p>
        {route.boarding_notes && <p>{route.boarding_notes}</p>}
        <p className="muted small" style={{ margin: 0 }}>Operator: {route.operator}{route.last_checked && ` · Last checked ${formatDate(route.last_checked)}`}</p>
      </div>
      <div className="panel panel-mist" style={{ marginTop: 16 }}>
        {route.confirmed_departures.length > 0 ? (
          <>
            <h2 style={{ fontSize: "1.25rem" }}>Locally confirmed departures</h2>
            <p>{route.confirmed_departures.join(" · ")}</p>
            <p className="small muted">Times can change. Check the date you travel on the booking site.</p>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: "1.25rem" }}>Departure times</h2>
            <p>Choose your travel date on the booking site to see services, fares and seats.</p>
          </>
        )}
        {route.booking_url && (
          <a className="btn" href={route.booking_url} target="_blank" rel="noopener noreferrer">
            Check services on {route.operator}
          </a>
        )}
      </div>
    </div>
  );
}
