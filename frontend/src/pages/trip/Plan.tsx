import "./plan.css";
import { Suspense, lazy, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ApiError, api, type Trip, type TripLeg } from "../../api";
import { AdSlot } from "../../components/AdSlot";
import { Crumbs } from "../../components/Crumbs";
import { LoadFailed, unlessMissing } from "../../components/LoadFailed";
import { OpenBadge } from "../../components/OpenBadge";
import { Picture } from "../../components/Picture";
import { trackShare, trackTap } from "../../components/shareCount";
import { thisPageLink } from "../../components/shareLink";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useTitle } from "../../util";
import { NotFound } from "../NotFound";
import { useSay } from "../PhotoContest";
import { TripWeather } from "./Weather";

const RoadDistances = lazy(() => import("../distance/List"));
const CityDaysPage = lazy(() => import("../../components/CityDaysPage"));
const roundKm = (k: number) => Math.max(5, Math.round(k / 5) * 5);

/* A suggested trip: the way there as a card you can tap through, the fuel for it, and the same trip from other towns. */
export function TripPage() {
  const { slug } = useParams();
  const { t, pick, lang } = useLang();
  const say = useSay();
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["trip", slug], queryFn: () => api.trip(slug!), retry: unlessMissing });
  const trip = q.data;
  // The server names the town and the road distance ("Anantapur to Kasapuram trip"); Kannada keeps the editor's title.
  const own = (en?: string | null, te?: string | null) => (lang === "kn" ? null : lang === "te" ? te : en) || null;
  useTitle(trip ? own(trip.page_title_en, trip.page_title_te) ?? pick(trip.title_en, trip.title_te) : t("visit.trips"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!trip) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  if (trip.day_plan) return <Suspense fallback={<div className="min-h-[90svh] bg-[#04201a]" aria-busy="true" />}><CityDaysPage trip={trip} /></Suspense>;
  const title = own(trip.heading_en, trip.heading_te) ?? pick(trip.title_en, trip.title_te);
  const road = own(trip.road_en, trip.road_te);
  const share = [title, road, trip.stops.map((s, i) => `${i + 1}. ${pick(s.place.name_en, s.place.name_te)}`).join("\n"),
    trip.maps_url, thisPageLink(lang)].filter(Boolean).join("\n");
  const routeFirst = (town.slug === "pattikonda" && trip.slug === "kasapuram-gooty-fort")
    || (town.slug === "anantapur" && trip.slug === "kasapuram-day-trip");
  const route = <Route key={`${town.slug}/${trip.slug}`} trip={trip} />;
  const notes = pick(trip.notes_en ?? "", trip.notes_te);
  return (
    <div className="wrap plan">
      <Crumbs><Link to="/visit">{t("nav.visit")}</Link> / {pick(trip.title_en, trip.title_te)}</Crumbs>
      <h1>{title}</h1>
      <p className="plan-intro">{pick(trip.summary_en, trip.summary_te)}</p>
      {!routeFirst && route}
      {road && <p data-testid="trip-road">{road}</p>}
      <div className="btn-row">
        {trip.maps_url && <a className="btn" href={trip.maps_url} onClick={() => trackTap("trip-route")} target="_blank" rel="noopener noreferrer">🗺️ {t("visit.route")}</a>}
        <a className="btn btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" onClick={() => { trackShare("trip"); trackTap("trip-share"); }}>{t("visit.shareTrip")}</a>
      </div>
      {routeFirst && route}
      {notes && <p className="notice notice-info">{notes}</p>}
      {!!trip.other_towns?.length && (
        <section className="section" aria-labelledby="pf-h">
          <h2 id="pf-h">{say("Starting from another town?", "వేరే ఊరి నుండి బయలుదేరుతున్నారా?", "ಬೇರೆ ಊರಿನಿಂದ ಹೊರಡುತ್ತೀರಾ?")}</h2>
          <ul className="plan-from">
            {trip.other_towns.map((o) => (
              <li key={o.slug}><a href={o.path + (lang === "te" && o.name_te ? "?lang=te" : "")}>
                <strong>{lang === "te" ? o.name_te ?? o.name_en : o.name_en}</strong>
                {o.km != null && <span>{say(`${o.km} km`, `${o.km} కి.మీ.`, `${o.km} ಕಿ.ಮೀ.`)}</span>}
              </a></li>
            ))}
          </ul>
        </section>
      )}
      {!!trip.road_total_km && <Fuel km={trip.road_total_km} />}
      <TripWeather slug={trip.slug} />
      <Suspense fallback={null}><RoadDistances places={trip.stops.map((x) => x.place.slug)} /></Suspense>
      {trip.total_km != null && !trip.road_total_km && <p className="small muted">{t("visit.totalKm", { k: roundKm(trip.total_km) })}</p>}
      <p className="small muted">{t("visit.timingsNote")}</p>
      <AdSlot placement="visit" />
      <p><Link to="/visit">← {t("visit.all")}</Link></p>
    </div>
  );
}

/** The stops as a line; the one that is tapped opens. */
function Route({ trip }: { trip: Trip }) {
  const { t, pick } = useLang();
  const say = useSay();
  const { town } = useOoru();
  const [open, setOpen] = useState(0);
  const total = trip.road_total_km;
  const km = (s: TripLeg, i: number) => s.road_km
    ? say(`${s.road_km} km by road`, `రోడ్డు మార్గంలో ${s.road_km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ${s.road_km} ಕಿ.ಮೀ.`)
    : s.km_from_previous != null ? t(i === 0 ? "visit.legFirst" : "visit.leg", { k: roundKm(s.km_from_previous) }) : null;
  return (
    <section className="plan-card" aria-label={say("The way there", "ప్రయాణ మార్గం", "ಪ್ರಯಾಣದ ದಾರಿ")}>
      <dl className="plan-facts">
        {total != null && <div><dt>{say("There and back", "వెళ్లి రావడానికి", "ಹೋಗಿ ಬರಲು")}</dt><dd>{say(`${total} km`, `${total} కి.మీ.`, `${total} ಕಿ.ಮೀ.`)}</dd></div>}
        <div><dt>{say("Time", "సమయం", "ಸಮಯ")}</dt><dd>{trip.days === 1 ? t("visit.days", { n: 1 }) : t("visit.daysN", { n: trip.days })}</dd></div>
        <div><dt>{say("Stops", "ఆగే చోట్లు", "ನಿಲ್ದಾಣಗಳು")}</dt><dd>{trip.stops.length}</dd></div>
      </dl>
      <ol className="plan-line">
        <li className="plan-start"><strong>{pick(town.name_en, town.name_te)}</strong></li>
        {trip.stops.map((s, i) => {
          const p = s.place, shown = open === i;
          return (
            <li key={p.slug} className={shown ? "on" : undefined}>
              {km(s, i) && <p className="plan-km">↓ {km(s, i)}</p>}
              <h2><button type="button" aria-expanded={shown} aria-controls={`stop-${i}`} onClick={() => setOpen(shown ? -1 : i)}>
                {pick(p.name_en, p.name_te)}<span aria-hidden="true">{shown ? "−" : "+"}</span>
              </button></h2>
              <div id={`stop-${i}`} className="plan-stop" hidden={!shown}>
                {p.cover && <div className="plan-photo"><Picture photo={p.cover} sizes="(min-width: 760px) 680px, 100vw" alt="" /></div>}
                {p.summary && <p>{pick(p.summary, p.summary_te)}</p>}
                {p.open_status && <div className="plan-open"><OpenBadge status={p.open_status} compact /></div>}
                {(s.buses ?? []).map((b) => (
                  <p key={b.slug}>🚌 <Link to={`/buses/${b.slug}`}>{say(`Bus to ${b.destination}`, `${b.destination_te ?? b.destination} బస్సు`, `${b.destination_te ?? b.destination} ಬಸ್`)}</Link>
                    {b.km_to_stop != null && <> · {say(`then about ${roundKm(b.km_to_stop)} km to get there`, `తర్వాత అక్కడికి సుమారు ${roundKm(b.km_to_stop)} కి.మీ`, `ನಂತರ ಅಲ್ಲಿಗೆ ಸುಮಾರು ${roundKm(b.km_to_stop)} ಕಿ.ಮೀ`)}</>}</p>
                ))}
                <p><Link className="plan-more" to={`/visit/${p.slug}`}>{say("Timings and details", "సమయాలు, వివరాలు", "ಸಮಯ ಮತ್ತು ವಿವರಗಳು")} →</Link></p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const PRICE = "mana-fuel-price";
const savedPrice = () => { try { return localStorage.getItem(PRICE) ?? ""; } catch { return ""; } };

/** Litres for the whole trip, and each person's share once the visitor types today's price: we never guess a price. */
function Fuel({ km }: { km: number }) {
  const say = useSay();
  const [kmpl, setKmpl] = useState(15);
  const [people, setPeople] = useState(4);
  const [price, setPrice] = useState(savedPrice);
  const litres = km / kmpl, cost = litres * (Number(price) || 0);
  const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const keep = (v: string) => { setPrice(v); try { localStorage.setItem(PRICE, v); } catch { /* private window: this visit only */ } };
  return (
    <section className="section" aria-labelledby="fu-h">
      <h2 id="fu-h">{say("Share the fuel cost", "ఇంధన ఖర్చు పంచుకోండి", "ಇಂಧನ ವೆಚ್ಚ ಹಂಚಿಕೊಳ್ಳಿ")}</h2>
      <div className="plan-fuel">
        <label>{say(`Your vehicle gives ${kmpl} km a litre`, `మీ వాహనం లీటరుకు ${kmpl} కి.మీ. ఇస్తుంది`, `ನಿಮ್ಮ ವಾಹನ ಲೀಟರ್‌ಗೆ ${kmpl} ಕಿ.ಮೀ. ಕೊಡುತ್ತದೆ`)}
          <input type="range" min={6} max={70} value={kmpl} onChange={(e) => setKmpl(Number(e.target.value))} /></label>
        <label>{say(`People: ${people}`, `మనుషులు: ${people}`, `ಜನ: ${people}`)}
          <input type="range" min={1} max={12} value={people} onChange={(e) => setPeople(Number(e.target.value))} /></label>
        <label>{say("Fuel price today (₹ a litre)", "ఈరోజు ఇంధన ధర (లీటరుకు ₹)", "ಇಂದಿನ ಇಂಧನ ಬೆಲೆ (ಲೀಟರ್‌ಗೆ ₹)")}
          <input type="number" inputMode="decimal" min={0} max={500} value={price} onChange={(e) => keep(e.target.value)} placeholder={say("Type the price", "ధర రాయండి", "ಬೆಲೆ ಬರೆಯಿರಿ")} /></label>
        <p className="plan-sum" role="status">
          <strong>{cost > 0 ? say(`${rupees(cost / people)} each`, `ఒక్కొక్కరికి ${rupees(cost / people)}`, `ಒಬ್ಬರಿಗೆ ${rupees(cost / people)}`)
            : say(`${litres.toFixed(1)} litres`, `${litres.toFixed(1)} లీటర్లు`, `${litres.toFixed(1)} ಲೀಟರ್`)}</strong>
          <span>{cost > 0 ? say(`${rupees(cost)} in all, ${litres.toFixed(1)} litres for ${km} km`, `మొత్తం ${rupees(cost)}, ${km} కి.మీ.కు ${litres.toFixed(1)} లీటర్లు`, `ಒಟ್ಟು ${rupees(cost)}, ${km} ಕಿ.ಮೀ.ಗೆ ${litres.toFixed(1)} ಲೀಟರ್`)
            : say(`for ${km} km, there and back`, `${km} కి.మీ. వెళ్లి రావడానికి`, `${km} ಕಿ.ಮೀ. ಹೋಗಿ ಬರಲು`)}</span>
        </p>
      </div>
    </section>
  );
}
