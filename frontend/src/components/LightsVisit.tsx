import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type PlaceCard } from "../api";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { loadCityDays } from "./cityDays";
import { Crumbs } from "./Crumbs";
import { directionsUrl } from "./directions";
import { LoadFailed } from "./LoadFailed";
import { Night } from "./Night";
import { OpenBadge } from "./OpenBadge";
import { Picture } from "./Picture";
import { PlacesMap } from "./PlacesMap";

/* The places to visit of a city of lights: each is a number on the dark map; tapping one shows its picture, hours and way there.
   The words are English, like the rest of such a city's pages. */
export default function LightsVisit() {
  const { town } = useOoru();
  useTitle(`Places to visit in ${town.name_en}`);
  const places = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips });
  const cover = useQuery({ queryKey: ["slides"], queryFn: api.slides }).data?.[0]?.photo;
  const days = useQuery({ queryKey: ["city-days", town.slug], queryFn: () => loadCityDays(town.slug), staleTime: Infinity }).data;
  const [chosen, setChosen] = useState("");
  const one = useRef<HTMLElement>(null);
  const list = useMemo(() => {
    const km = (p: PlaceCard) => days?.from[p.slug]?.[0] ?? p.town_km ?? 999;
    return [...(places.data?.items ?? [])].sort((a, b) => km(a) - km(b));
  }, [places.data, days]);
  const pins = useMemo(() => list.filter((p) => p.latitude != null && p.longitude != null)
    .map((p) => ({ slug: p.slug, name: p.name_en, at: [p.latitude!, p.longitude!] as [number, number] })), [list]);
  const now = list.find((p) => p.slug === chosen) ?? list.find((p) => p.cover) ?? list[0];
  const fromList = (slug: string) => {
    setChosen(slug);
    one.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    one.current?.focus({ preventScroll: true });
  };
  if (places.isError && !places.data) return <LoadFailed again={() => void places.refetch()} />;
  const far = (p: PlaceCard) => days?.from[p.slug];
  return <Night>
    <div className="wrap"><Crumbs>Places to visit</Crumbs></div>
    <div className="night-hero">{cover && <Picture photo={cover} sizes="100vw" priority alt="" />}
      <div className="wrap"><h1>Places to visit in {town.name_en}</h1>
        {list.length > 0 && <p className="night-soft">{list.length} places, in the city and around it. Tap a number.</p>}</div></div>
    {pins.length > 0 ? <PlacesMap pins={pins} label={`Map of places to visit in ${town.name_en}`} current={now?.slug} onChoose={setChosen} />
      : <div className="night-map" aria-busy={places.isLoading} />}
    <div className="wrap">
      <p className="night-fine">Every green light is a shop or place on our list. {cover && <>Top photo: {cover.credit}</>}</p>
      <div className="night-two">
        <section className="night-one" ref={one} tabIndex={-1} aria-label="The chosen place" data-testid="chosen-place">{now && <One key={now.slug} place={now} far={far(now)} from={days?.start.name} />}</section>
        <section aria-labelledby="all-h">
          {trips.data?.map((t) => <p key={t.slug}><Link className="btn" to={`/visit/trips/${t.slug}`}>{t.title_en} →</Link></p>)}
          <h2 id="all-h">All places</h2>
          <ol className="night-list">{list.map((p, i) => <li key={p.slug}><button type="button" aria-pressed={p === now} onClick={() => fromList(p.slug)}>
            <span>{i + 1}. {p.name_en}<small>{p.locality}</small></span>{far(p) && <span>{far(p)![0]} km</span>}</button></li>)}</ol>
          {days && <p className="night-fine">Distances are by road, from {days.start.name}.</p>}
        </section>
      </div>
    </div>
  </Night>;
}

function One({ place, far, from }: { place: PlaceCard; far?: number[]; from?: string }) {
  const { town } = useOoru();
  const more = useQuery({ queryKey: ["place", place.slug], queryFn: () => api.place(place.slug) }).data;
  const official = more?.travel?.official_url, source = more?.travel?.sources?.find((s) => s.url);
  return <>
    {place.cover && <figure><Picture photo={place.cover} sizes="(min-width: 900px) 560px, 100vw" /><figcaption className="night-fine">Photo: {place.cover.credit}</figcaption></figure>}
    <h2>{place.name_en} {place.name_te && <small lang="hi">{place.name_te}</small>}</h2>
    <p className="night-soft">{place.locality}{far && <> · {far[0]} km from {from}, about {far[1]} min on a clear road</>}</p>
    {place.open_status ? <p><OpenBadge status={place.open_status} /></p> : <p className="night-ask">Check the opening hours before you go</p>}
    {more?.travel?.timings_note_en && <p>{more.travel.timings_note_en}</p>}
    <p>{place.summary} {more?.description}</p>
    <p className="btn-row"><a className="btn" href={directionsUrl(place, town, more?.travel)} target="_blank" rel="noopener noreferrer">Show the way</a>
      <Link className="btn btn-secondary" to={`/visit/${place.slug}`}>More about it</Link></p>
    {official ? <p><a href={official} target="_blank" rel="noopener noreferrer">Official website</a></p>
      : source && <p className="night-fine">From: <a href={source.url!} target="_blank" rel="noopener noreferrer">{source.title}</a></p>}
  </>;
}
