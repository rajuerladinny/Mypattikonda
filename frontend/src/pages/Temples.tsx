import { TripsLink } from "../components/SeasonLink";
import { TownList, TownPlaces, useOnMap } from "../components/TownPlaces";
import { useOoru } from "../ooru";
import { KodigehalliNearby } from "../components/KodigehalliNearby";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { AdSlot } from "../components/AdSlot";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { EventRow } from "./Events";
import { TripCard, VisitCard } from "./Visit";

const OWN = ["pattikonda-temples", "places-of-worship"]; // places with a page of their own

export function Temples() {
  const { t, lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  const onMap = useOnMap(); // the town's map list: churches and mosques too, with no timings
  const title = onMap ? say(`Temples, churches and mosques in ${town.name_en}`, `${town.name_te}: గుడులు, చర్చిలు, మసీదులు`, t("tmp.title")) : t("tmp.title");
  useTitle(title);
  const [params, setParams] = useSearchParams();
  const openNow = params.get("open") === "1";
  const temples = useQuery({ queryKey: ["places", { category: OWN, openNow }],
    queryFn: () => api.places({ category: OWN, limit: 100, open_now: openNow ? "true" : undefined }) });
  const own = temples.data?.items ?? [];
  const events = useQuery({ queryKey: ["events", 60], queryFn: () => api.events(60) });
  const nearby = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips });
  // A circuit is a trip where at least half the stops are temples.
  const isTemple = (slug: string) => slug === "temples" || slug === "pattikonda-temples";
  const circuits = (trips.data ?? []).filter((tr) => tr.stops.length > 0 && tr.stops.filter((s) => isTemple(s.place.category.slug)).length * 2 >= tr.stops.length);
  const festivals = (events.data ?? []).filter((e) => e.kind === "festival").slice(0, 6);
  const nearTemples = (nearby.data?.items ?? []).filter((p) => p.category.slug === "temples").slice(0, 3);
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.temples")}</nav>
      <h1>{title}</h1>
      <p style={{ fontSize: "1.0625rem", maxWidth: 760 }}>{!onMap ? t("tmp.intro") : say("Places of worship on the map, nearest first. Darshan and prayer times are shown only where we have them.",
        "మ్యాప్‌లో ఉన్న గుడులు, చర్చిలు, మసీదులు, దగ్గరివి ముందు. దర్శనం, ప్రార్థన సమయాలు మా దగ్గర ఉన్నచోటే చూపిస్తాం.", t("tmp.intro"))}</p>
      {(!onMap || own.length > 0 || openNow) && <label className="check"><input type="checkbox" checked={openNow} onChange={() => setParams(openNow ? {} : { open: "1" }, { replace: true })} /> <strong>{t("shops.openNow")}</strong></label>}
      {temples.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {temples.data && (temples.data.items.length > 0
        ? <ul className="cards-grid grid-3" style={{ marginTop: 16 }}>{temples.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
        : (!onMap || openNow) && <p className="panel panel-mist" style={{ marginTop: 16 }}>{t("tmp.empty")} <Link to="/contact?type=new_listing">{t("tmp.suggest")}</Link></p>)}

      {onMap && !openNow && temples.data && <TownPlaces more={own.length > 0}>{(start) =>
        <TownList start={start} category="places-of-worship" own={own} />}</TownPlaces>}
      <KodigehalliNearby category="places-of-worship" en="Temples, mosques and churches near Kodigehalli" kn="ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ದೇವಾಲಯಗಳು, ಮಸೀದಿಗಳು, ಚರ್ಚ್‌ಗಳು"
        note={["Darshan and prayer times are not added yet.", "ದರ್ಶನ ಮತ್ತು ಪ್ರಾರ್ಥನೆ ಸಮಯ ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ."]} />

      {circuits.length > 0 && (
        <section className="section" aria-labelledby="circ-h">
          <div className="section-head"><h2 id="circ-h">{say("Temple circuits", "ఆలయ యాత్రలు", "ದೇವಾಲಯ ಯಾತ್ರೆಗಳು")}</h2><Link to="/visit">{t("visit.trips")}</Link></div>
          <p className="small muted" style={{ maxWidth: 760 }}>{say(
            "Temple trips you can make from here, nearest stop first. Distances are straight lines; check darshan hours on each temple's page before you go.",
            "ఇక్కడి నుండి చేయగల ఆలయ యాత్రలు, దగ్గరి ఆలయం ముందు. దూరాలు సరళ రేఖలో; బయలుదేరే ముందు ప్రతి ఆలయ పేజీలో దర్శన సమయాలు చూడండి.",
            "ಇಲ್ಲಿಂದ ಮಾಡಬಹುದಾದ ದೇವಾಲಯ ಯಾತ್ರೆಗಳು, ಹತ್ತಿರದ ದೇವಾಲಯ ಮೊದಲು. ದೂರಗಳು ನೇರ ರೇಖೆಯಲ್ಲಿ; ಹೊರಡುವ ಮೊದಲು ಪ್ರತಿ ದೇವಾಲಯದ ಪುಟದಲ್ಲಿ ದರ್ಶನ ಸಮಯ ನೋಡಿ.")}</p>
          <ul className="cards-grid grid-3">{circuits.map((tr) => <li key={tr.slug}><TripCard trip={tr} /></li>)}</ul>
        </section>
      )}

      <div className="mt-6 max-w-md"><TripsLink on="temples" /></div>

      <section className="section" aria-labelledby="fest-h">
        <div className="section-head"><h2 id="fest-h">{t("tmp.festivals")}</h2><Link to="/events">{t("evt.title")}</Link></div>
        {festivals.length > 0 ? <ul className="event-list" style={{ maxWidth: 820 }}>{festivals.map((e) => <EventRow key={`${e.id}-${e.starts_at}`} e={e} />)}</ul>
          : <p className="muted">{t("tmp.noFestivals")}</p>}
      </section>

      {nearTemples.length > 0 && (
        <section className="section" aria-labelledby="near-h">
          <div className="section-head"><h2 id="near-h">{t("tmp.nearby")}</h2><Link to="/visit">{t("visit.all")}</Link></div>
          <ul className="cards-grid grid-3">{nearTemples.map((p) => <li key={p.slug}><VisitCard place={p} /></li>)}</ul>
        </section>
      )}
      <p><Link to="/events/submit">{t("evs.title")}</Link></p>
      <AdSlot placement="visit" />
      <p><Link to="/send-timings">{say("Do you run a temple, church or mosque here? Send its timings", "ఇక్కడ గుడి, చర్చి లేదా మసీదు నిర్వహిస్తున్నారా? సమయాలు పంపండి",
        "ಇಲ್ಲಿ ದೇವಾಲಯ, ಚರ್ಚ್ ಅಥವಾ ಮಸೀದಿ ನಡೆಸುತ್ತೀರಾ? ಸಮಯ ಕಳುಹಿಸಿ")}</Link></p>
      <p><Link to="/contact?type=correction">{t("tmp.suggest")}</Link></p>
    </div>
  );
}
