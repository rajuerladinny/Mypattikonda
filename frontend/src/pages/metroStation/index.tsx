import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { request } from "../../api";
import { makeTr } from "../../components/cityText";
import { about } from "../../components/distText";
import { LoadFailed, isMissing, unlessMissing } from "../../components/LoadFailed";
import { ShareButton } from "../../components/Share";
import { useLang } from "../../i18n";
import { useTitle } from "../../util";
import { NotFound } from "../NotFound";
import "./metroStation.css";

/* A metro station of Bengaluru: what is within a short walk, and the stations before and after. The server writes the same
   as text for search engines (app/metro_stations.py). No train times: we have no source for them. */

type Stop = { slug: string; name: string; name_local: string };
type Place = { name: string; area: string | null; dist: number; lat: number; lon: number };
type Station = Stop & {
  lat: number; lon: number; fare: string;
  lines: { id: string; name: string; name_local: string; colour: string; before: Stop | null; after: Stop | null }[];
  answers: (Place & { category: string })[];
  kinds: { category: string; n: number; label: string; label_local: string; places: Place[] }[];
  areas: (Stop & { dist: number })[];
};

const ICON: Record<string, string> = {
  restaurants: "🍽️", "cafes-juice": "☕", "banks-atms": "🏧", hospitals: "🏥", pharmacies: "💊", "hotels-lodges": "🛏️", kirana: "🛒", "malls-entertainment": "🎬",
  schools: "🏫", colleges: "🎓", bakeries: "🍰", salons: "💇", "gyms-yoga": "🏋️", parks: "🌳", "places-of-worship": "🛕",
};
const SHORT: Record<string, [string, string]> = {
  restaurants: ["Food", "ಹೋಟೆಲ್"], "cafes-juice": ["Cafés", "ಕೆಫೆ"], "banks-atms": ["Bank or ATM", "ಬ್ಯಾಂಕ್, ಎಟಿಎಂ"], hospitals: ["Hospital", "ಆಸ್ಪತ್ರೆ"],
  pharmacies: ["Medical shop", "ಔಷಧ ಅಂಗಡಿ"], "hotels-lodges": ["Hotels to stay", "ವಸತಿ ಗೃಹ"], kirana: ["Groceries", "ದಿನಸಿ"], "malls-entertainment": ["Malls, cinema", "ಮಾಲ್, ಸಿನಿಮಾ"],
  schools: ["School", "ಶಾಲೆ"], colleges: ["Colleges", "ಕಾಲೇಜು"], bakeries: ["Bakeries", "ಬೇಕರಿ"], salons: ["Salons", "ಸಲೂನ್"], "gyms-yoga": ["Gym, yoga", "ಜಿಮ್, ಯೋಗ"],
  parks: ["Parks", "ಉದ್ಯಾನ"], "places-of-worship": ["Temples", "ದೇವಾಲಯ"],
};
const walk = (p: { lat: number; lon: number }, from?: { lat: number; lon: number }) => "https://www.google.com/maps/dir/?" + new URLSearchParams({
  api: "1", travelmode: "walking", destination: `${p.lat},${p.lon}`, ...(from && { origin: `${from.lat},${from.lon}` }) });

/** The chosen places where they are around the station, numbered as in the list. North is up. */
function WalkMap({ at, places, name, kn }: { at: Station; places: Place[]; name: string; kn: boolean }) {
  const reach = Math.max(90, ...places.map((p) => p.dist)) * 1.12;
  const px = (m: number) => (m / reach) * 146;
  const spots = places.map((p) => [160 + px((p.lon - at.lon) * 111320 * Math.cos(at.lat * Math.PI / 180)), 160 - px((p.lat - at.lat) * 110574)] as const);
  return <svg className="ms-map" viewBox="0 0 320 320" role="img" aria-label={name}>
    {[50, 100, 250, 500, 1000].filter((r) => r < reach && r > reach * 0.35).map((r) => <g key={r}><circle cx="160" cy="160" r={px(r)} /><text x="160" y={160 + px(r) - 5}>{r < 1000 ? `${r} ${kn ? "ಮೀ" : "m"}` : kn ? "1 ಕಿಮೀ" : "1 km"}</text></g>)}
    <g className="ms-here"><circle cx="160" cy="160" r="17" /><text x="160" y="166">M</text></g>
    {spots.map(([x, y], i) => <g key={i} className="ms-spot"><circle cx={x} cy={y} r="11" /><text x={x} y={y + 4}>{i + 1}</text></g>).reverse()}
  </svg>;
}

export default function MetroStation() {
  const { slug = "" } = useParams();
  const { lang } = useLang();
  const t = makeTr(lang), kn = lang === "kn";
  const [kind, setKind] = useState("");
  const q = useQuery({ queryKey: ["metro-station", slug], queryFn: () => request<Station>(`/metro/stations/${encodeURIComponent(slug)}`), retry: unlessMissing, staleTime: 10 * 60_000 });
  const s = q.data;
  const of = (x: { name: string; name_local: string }) => (kn ? x.name_local : x.name);
  const title = s ? t(`${s.name} metro station`, `${s.name_local} ಮೆಟ್ರೋ ನಿಲ್ದಾಣ`) : "";
  useTitle(title);
  if (q.isError && !s) return isMissing(q.error) ? <NotFound /> : <LoadFailed again={() => void q.refetch()} />;
  if (!s) return <div className="wrap ms min-h-[90svh]" aria-busy="true" />;
  const chosen = s.kinds.find((k) => k.category === kind) ?? s.kinds[0];
  const short = (c: string) => SHORT[c]?.[kn ? 1 : 0] ?? c;
  const pick = (c: string) => { setKind(c); document.getElementById("ms-around")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  return <div className="wrap ms" key={s.slug}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("Bengaluru", "ಬೆಂಗಳೂರು")}</Link> / <Link to="/metro">{t("Metro stations", "ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು")}</Link> / {of(s)}</nav>
    <header className="ms-hero">
      <p className="ms-lines">{s.lines.map((l) => <span key={l.id}><i style={{ background: l.colour }} />{of(l)}</span>)}</p>
      <h1>{title}</h1>
      <p lang={kn ? "en" : "kn"}>{kn ? s.name : s.name_local}</p>
      {s.lines.length > 1 && <p className="ms-change">⇄ {t("Change trains here", "ಇಲ್ಲಿ ರೈಲು ಬದಲಿಸಿ")}</p>}
      {s.lines.map((l) => <nav key={l.id} className="ms-track" aria-label={of(l)} style={{ borderColor: l.colour }}>
        {l.before ? <Link to={`/metro/${l.before.slug}`}>← {of(l.before)}</Link> : <span>{t("Last stop", "ಕೊನೆಯ ನಿಲ್ದಾಣ")}</span>}
        <b style={{ borderColor: l.colour }} aria-hidden="true" />
        {l.after ? <Link to={`/metro/${l.after.slug}`}>{of(l.after)} →</Link> : <span>{t("Last stop", "ಕೊನೆಯ ನಿಲ್ದಾಣ")}</span>}
      </nav>)}
      <div className="ms-do">
        <a className="btn" href={walk(s)} target="_blank" rel="noopener noreferrer">{t("Walk to the station", "ನಿಲ್ದಾಣಕ್ಕೆ ದಾರಿ")} ↗</a>
        <Link className="btn" to={`/buses?mode=metro&origin=${s.fare}`}>{t("Fares from here", "ಇಲ್ಲಿಂದ ದರ")}</Link>
        <ShareButton path={`/metro/${s.slug}`} text={title} />
      </div>
    </header>

    {s.answers.length > 0 && <section aria-labelledby="ms-close">
      <h2 id="ms-close">{t("Close to the station", "ನಿಲ್ದಾಣದ ಹತ್ತಿರ")}</h2>
      <ul className="ms-close" data-testid="ms-close">{s.answers.map((a) => <li key={a.category}><button type="button" onClick={() => pick(a.category)}>
        <span aria-hidden="true">{ICON[a.category]}</span><span><small>{short(a.category)}</small><b lang="en">{a.name}</b></span><i>{about(a.dist, lang)}</i></button></li>)}</ul>
    </section>}

    {chosen && <section id="ms-around" aria-labelledby="ms-within">
      <h2 id="ms-within">{t("Within 1 km", "1 ಕಿಮೀ ಒಳಗೆ")}</h2>
      <div className="ms-kinds" data-testid="ms-kinds">{s.kinds.map((k) => <button key={k.category} type="button" aria-pressed={k === chosen} onClick={() => setKind(k.category)}>
        <span aria-hidden="true">{ICON[k.category]}</span> {short(k.category)} <small>{k.n}</small></button>)}</div>
      <div className="ms-found">
        <WalkMap at={s} places={chosen.places} kn={kn} name={t(`${chosen.label} around ${s.name} station`, `${s.name_local} ನಿಲ್ದಾಣದ ಸುತ್ತ: ${chosen.label_local}`)} />
        <div>
          <h3>{kn ? chosen.label_local : chosen.label}</h3>
          <ol data-testid="ms-places">{chosen.places.map((p, i) => <li key={p.name + i}><a href={walk(p, s)} target="_blank" rel="noopener noreferrer">
            <span>{i + 1}</span><b lang="en">{p.name}</b><i>{about(p.dist, lang)} ↗</i></a></li>)}</ol>
          {chosen.n > chosen.places.length && <p className="small muted">{t(`The nearest ${chosen.places.length} of ${chosen.n}. Tap a place for the walking route.`,
            `${chosen.n} ರಲ್ಲಿ ಹತ್ತಿರದ ${chosen.places.length}. ನಡೆಯುವ ದಾರಿಗಾಗಿ ಸ್ಥಳವನ್ನು ಒತ್ತಿ.`)}</p>}
        </div>
      </div>
    </section>}

    {s.areas.length > 0 && <section className="ms-areas"><h2>{t("Areas around the station", "ನಿಲ್ದಾಣದ ಸುತ್ತಲಿನ ಪ್ರದೇಶಗಳು")}</h2>
      <div>{s.areas.map((a) => <Link key={a.slug} to={`/near/${a.slug}`}>{(kn && a.name_local) || a.name} <small>{about(a.dist, lang)}</small></Link>)}</div></section>}
    <p><Link to="/metro"><b>{t("All metro stations", "ಎಲ್ಲ ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು")} →</b></Link></p>
    <p className="small muted">{t("Straight-line distances; the walk is longer. Check before you go. Places and positions:", "ನೇರ ದೂರ; ನಡೆಯುವ ದೂರ ಹೆಚ್ಚು. ಹೋಗುವ ಮುನ್ನ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ. ಮಾಹಿತಿ:")}{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>, Overture Maps.</p>
  </div>;
}
