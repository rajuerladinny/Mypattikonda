import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import type { Trip } from "../api";
import { useOoru } from "../ooru";
import { loadCityDays } from "./cityDays";
import { Crumbs } from "./Crumbs";
import { LoadFailed } from "./LoadFailed";
import { Night } from "./Night";
import { PlacesMap } from "./PlacesMap";
import { trackShare } from "./shareCount";
import { thisPageLink } from "./shareLink";

/** "45 minutes", "1 hour 40 minutes": clear-road driving, to the nearest five. */
export function driving(minutes: number): string {
  const m = Math.max(5, Math.round(minutes / 5) * 5), h = Math.floor(m / 60), rest = m % 60;
  return [h && `${h} hour${h > 1 ? "s" : ""}`, rest && `${rest} minutes`].filter(Boolean).join(" ");
}

/* A trip whose every day starts and ends in the city (data/city-days/<town>.json): one day at a time, its road drawn on the city of lights. */
export default function CityDaysPage({ trip }: { trip: Trip }) {
  const { town } = useOoru();
  const [params, setParams] = useSearchParams();
  const q = useQuery({ queryKey: ["city-days", town.slug], queryFn: () => loadCityDays(town.slug), staleTime: Infinity });
  const n = Math.min(Math.max(1, Number(params.get("day")) || 1), q.data?.days.length ?? 1) - 1;
  const places = useMemo(() => new Map(trip.stops.map((s) => [s.place.slug, s.place])), [trip]);
  const pins = useMemo(() => (q.data?.days[n].stops ?? [])
    .map((s) => ({ slug: s.place, name: places.get(s.place)!.name_en, at: q.data!.points[s.place] })), [q.data, n, places]);
  if (q.isError) return <LoadFailed again={() => void q.refetch()} />;
  if (!q.data) return <Night><div className="wrap" style={{ minHeight: "80svh" }} aria-busy="true" /></Night>;
  const day = q.data.days[n], road = q.data.road[n];
  const km = Math.round(road.legs.reduce((sum, l) => sum + l[0], 0)), minutes = road.legs.reduce((sum, l) => sum + l[1], 0);
  const city = `${town.name_en}, ${town.state}`;
  const route = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: city, destination: city, travelmode: "driving", waypoints: pins.map((p) => p.at.join(",")).join("|") })}`;
  const share = [`${trip.title_en}, day ${n + 1}: ${day.name}`, ...day.stops.map((s) => `${s.at}: ${places.get(s.place)!.name_en}`), thisPageLink("en")].join("\n");
  const choose = (i: number) => {
    const next = new URLSearchParams(params);
    if (i) next.set("day", String(i + 1)); else next.delete("day");
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return <Night>
    <div className="wrap">
      <Crumbs><Link to="/visit">Places to visit</Link> / {trip.title_en}</Crumbs>
      <h1>{trip.title_en}</h1>
      <p className="night-soft">{trip.summary_en}</p>
      <div className="night-days" role="group" aria-label="Day">{q.data.days.map((d, i) => <button key={d.name} type="button" aria-pressed={i === n} onClick={() => choose(i)}>Day {i + 1}: {d.name}</button>)}</div>
    </div>
    <PlacesMap pins={pins} line={road.line} label={`The way on day ${n + 1}: ${pins.map((p) => p.name).join(", ")}`} />
    <div className="wrap night-trip" data-testid="day">
        <p><strong>{km} km of driving</strong> in all, about {driving(minutes)} on a clear road. {day.avoid}</p>
        <ol className="night-line">
          {day.stops.map((s, i) => <li key={s.place}><b aria-hidden="true">{i + 1}</b>
            <p className="night-soft">{road.legs[i][0]} km, about {road.legs[i][1]} min</p>
            <h2><Link to={`/visit/${s.place}`}>{places.get(s.place)!.name_en}</Link></h2>
            <p><strong>{s.at}</strong> · {s.say}</p></li>)}
          <li><b aria-hidden="true">⌂</b><p className="night-soft">{road.legs.at(-1)![0]} km, about {road.legs.at(-1)![1]} min</p><h2>Back in the city</h2></li>
        </ol>
        <p className="btn-row"><a className="btn" href={route} target="_blank" rel="noopener noreferrer">Open the day's route</a>
          <a className="btn btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("trip")}>Share on WhatsApp</a></p>
        <p className="night-fine">Times are our suggestion. Driving times are for a clear road; city traffic takes longer. Distances start from {q.data.start.name}.</p>
        <p><Link to="/weather">Weather in {town.name_en}, next 7 days</Link></p>
    </div>
  </Night>;
}
