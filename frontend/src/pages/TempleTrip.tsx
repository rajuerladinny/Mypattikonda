import { appCut } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, request, type TripWeather } from "../api";
import { ShareButton } from "../components/Share";
import { useWords } from "../components/stockText";
import { weatherLook } from "../components/Weather";
import { addDays, arrival, drive, during, indiaToday, minutes, planQuery, readPlan, realDate, TEMPLES, type Opening, type Plan } from "../components/templeTrip";
import { useLang } from "../i18n";
import { ooruSlug, useOoru } from "../ooru";
import { useTitle } from "../util";
import "../components/temple-trip.css";

/* Plan a temple trip. The date, length and way of travel are in the link, so a shared plan opens the same for the family.
   The group's needs and the money stay on this phone. What we don't know is said, never guessed. */

type Say = { en: string; te: string; kn: string };
type Facts = {
  slug: string; name: Say; page: string | null; km: number | null; road_km: number | null;
  buses: { slug: string; destination: string; destination_te: string | null; km_to_stop: number | null }[];
  timings: { rules: Opening[]; rows: { label: string; value: string }[]; source: string | null; url: string | null; checked: string | null; official: boolean; tourism: boolean } | null;
  official: string; rooms: string | null; phone: string | null; notes: Say[]; windows: { name: Say; first: string; last: string; page: string }[];
  weather: { days: TripWeather["stops"][number]["days"]; stale: boolean; attribution: string } | null;
};
type Money = { people: string; travel: string; night: string; food: string; tickets: string; other: string; on?: string };
const NONE: Money = { people: "2", travel: "", night: "", food: "", tickets: "", other: "" };
const KEY = () => "mana-ooru-temple-trip:" + ooruSlug();
type Kept = { money: Money; needs: string[] };
const kept = (): Kept => { try { const v = JSON.parse(localStorage.getItem(KEY()) ?? "{}"); return { money: { ...NONE, ...v.money }, needs: Array.isArray(v.needs) ? v.needs : [] }; } catch { return { money: NONE, needs: [] }; } };

const NAMES: Record<string, [string, string, string]> = { tirumala: ["Tirumala", "తిరుమల", "ತಿರುಮಲ"], srisailam: ["Srisailam", "శ్రీశైలం", "ಶ್ರೀಶೈಲ"],
  mantralayam: ["Mantralayam", "మంత్రాలయం", "ಮಂತ್ರಾಲಯ"], yaganti: ["Yaganti", "యాగంటి", "ಯಾಗಂಟಿ"],
  mahanandi: ["Mahanandi", "మహానంది", "ಮಹಾನಂದಿ"], ahobilam: ["Ahobilam", "అహోబిలం", "ಅಹೋಬಿಲಂ"], lepakshi: ["Lepakshi", "లేపాక్షి", "ಲೇಪಾಕ್ಷಿ"],
  kanipakam: ["Kanipakam", "కాణిపాకం", "ಕಾಣಿಪಾಕಂ"], srikalahasti: ["Srikalahasti", "శ్రీకాళహస్తి", "ಶ್ರೀಕಾಳಹಸ್ತಿ"],
  arunachalam: ["Arunachalam (Tiruvannamalai)", "అరుణాచలం (తిరువణ్ణామలై)", "ಅರುಣಾಚಲಂ (ತಿರುವಣ್ಣಾಮಲೈ)"] };

export function TempleTrip() {
  const { w, day } = useWords();
  const { lang, locale, pick } = useLang();
  const { town } = useOoru();
  const title = w("Plan a temple trip", "ఆలయ యాత్ర ప్లాన్", "ದೇವಸ್ಥಾನ ಯಾತ್ರೆ ಯೋಜನೆ");
  useTitle(title);
  const today = indiaToday();
  const [q, setQ] = useSearchParams();
  const plan = readPlan(q, today);
  const change = (part: Partial<Plan>) => { const next = new URLSearchParams(planQuery({ ...plan, ...part })); if (q.get("lang")) next.set("lang", q.get("lang")!); setQ(next, { replace: true }); };
  const [mine, setMine] = useState(kept);
  const keep = (next: Kept) => { setMine(next); try { localStorage.setItem(KEY(), JSON.stringify(next)); } catch { /* private mode: for this visit only */ } };
  const facts = useQuery({ queryKey: ["temple-plan", plan.temple], queryFn: () => request<Facts>(`/temple-plan/${plan.temple}`), staleTime: 10 * 60_000,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2 });
  const f = facts.data;
  const S = (x: Say) => x[lang] || x.en;
  const clock = (m: number) => new Date(Date.UTC(2000, 0, 1, 0, m)).toLocaleTimeString(locale, { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
  const span = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return w(`${h} h${r ? ` ${r} min` : ""}`, `${h} గం${r ? ` ${r} ని` : ""}`, `${h} ಗಂ${r ? ` ${r} ನಿ` : ""}`); };
  const last = addDays(plan.date, plan.days - 1), past = plan.date < today;
  const name = w(...NAMES[plan.temple]), home = pick(town.name_en, town.name_te);
  const road = f?.km != null ? drive(f.km, f.road_km) : null;
  const reach = road && plan.by === "car" ? [minutes(plan.at) + road.least, minutes(plan.at) + road.most] : null;
  const state = reach && f?.timings ? arrival(f.timings.rules, plan.date, reach[0], reach[1]) : null;
  const leaveBy = road && plan.by === "car" ? 21 * 60 - road.most : null;
  const mapUrl = "https://www.google.com/maps/dir/?" + new URLSearchParams({ api: "1", origin: `${town.name_en}, ${town.state}`, destination: `${NAMES[plan.temple][0]}, Andhra Pradesh`, travelmode: "driving" });
  const share = [`🛕 ${home} → ${name}`, plan.days > 1 ? `${day(plan.date)} – ${day(last)}` : day(plan.date),
    reach && w(`Leave at ${clock(minutes(plan.at))}`, `బయలుదేరే సమయం ${clock(minutes(plan.at))}`, `ಹೊರಡುವ ಸಮಯ ${clock(minutes(plan.at))}`)].filter(Boolean).join("\n");

  return <div className="wrap temple-trip" style={{ maxWidth: 860 }}>
    <nav className="crumbs"><Link to="/">{w("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / <Link to="/pilgrimage">{w("Pilgrimage", "తీర్థయాత్ర", "ತೀರ್ಥಯಾತ್ರೆ")}</Link> / {title}</nav>
    <h1>{title}</h1>
    <form className="tt-form" onSubmit={(e) => e.preventDefault()}>
      <label>{w("Temple", "ఆలయం", "ದೇವಸ್ಥಾನ")}<select value={plan.temple} onChange={(e) => change({ temple: e.target.value })}>{TEMPLES.map((t) => <option key={t} value={t}>{w(...NAMES[t])}</option>)}</select></label>
      <label>{w("Leaving on", "బయలుదేరే రోజు", "ಹೊರಡುವ ದಿನ")}<input type="date" min={today} value={plan.date} onChange={(e) => { if (realDate(e.target.value)) change({ date: e.target.value }); }} /></label>
      <label>{w("How long", "ఎన్ని రోజులు", "ಎಷ್ಟು ದಿನ")}<select value={plan.days} onChange={(e) => change({ days: Number(e.target.value) })}>
        {[1, 2, 3].map((n) => <option key={n} value={n}>{n === 1 ? w("1 day", "1 రోజు", "1 ದಿನ") : w(`${n} days`, `${n} రోజులు`, `${n} ದಿನ`)}</option>)}</select></label>
      <label>{w("Going by", "ప్రయాణం", "ಪ್ರಯಾಣ")}<select value={plan.by} onChange={(e) => change({ by: e.target.value as Plan["by"] })}>
        <option value="car">{w("Car", "కారు", "ಕಾರು")}</option><option value="bus">{w("Bus", "బస్సు", "ಬಸ್")}</option></select></label>
      {plan.by === "car" && <label>{w("Leave home at", "ఇంటి నుంచి", "ಮನೆಯಿಂದ")}<input type="time" required value={plan.at} onChange={(e) => { if (e.target.value) change({ at: e.target.value }); }} /></label>}
    </form>
    {past && <p className="tt-flag" role="alert">{w("This date is over. Choose a new one.", "ఈ తేదీ దాటిపోయింది. కొత్త తేదీ ఎంచుకోండి.", "ಈ ದಿನಾಂಕ ಮುಗಿದಿದೆ. ಹೊಸ ದಿನಾಂಕ ಆರಿಸಿ.")}</p>}
    {facts.isError && <p className="error-box" role="alert">{w("Couldn't load the details. Try again in a little while.", "వివరాలు రాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "ವಿವರಗಳು ಬರಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    {facts.isPending && <div className="skeleton" style={{ height: 320 }} aria-hidden="true" />}
    {f && !past && <article className="tt-plan" data-testid="temple-plan">
      <h2>{home} → {name}</h2>
      <p className="tt-dates">{day(plan.date)}{plan.days > 1 && ` – ${day(last)}`}</p>
      {during(f.windows, plan.date, plan.days, today).map((x) => <p key={x.first} className="tt-flag">🎉 <Link to={x.page}>{S(x.name)}</Link>: {day(x.first)} – {day(x.last)}. {w("Expect crowds and special entry rules.", "రద్దీ, ప్రత్యేక ప్రవేశ నియమాలు ఉంటాయి.", "ಜನಸಂದಣಿ ಮತ್ತು ವಿಶೇಷ ಪ್ರವೇಶ ನಿಯಮಗಳಿರುತ್ತವೆ.")}</p>)}

      <h3>🚗 {w("Getting there", "వెళ్లడం", "ಹೋಗುವುದು")}</h3>
      {plan.by === "car" ? road ? <>
        <p><strong>{road.checked ? w(`${road.road} km by road`, `రోడ్డు మార్గం ${road.road} కి.మీ`, `ರಸ್ತೆ ಮೂಲಕ ${road.road} ಕಿ.ಮೀ`) : w(`About ${road.road} km by road`, `రోడ్డు మార్గం సుమారు ${road.road} కి.మీ`, `ರಸ್ತೆ ಮೂಲಕ ಸುಮಾರು ${road.road} ಕಿ.ಮೀ`)} · {span(road.least)} – {span(road.most)}</strong></p>
        {reach && <p>{w(`Leave at ${clock(minutes(plan.at))}, reach between ${clock(reach[0])} and ${clock(reach[1])}${reach[1] >= 1440 ? " (after midnight)" : ""}.`, `${clock(minutes(plan.at))}కు బయలుదేరితే ${clock(reach[0])} – ${clock(reach[1])} మధ్య చేరతారు${reach[1] >= 1440 ? " (అర్ధరాత్రి తర్వాత)" : ""}.`, `${clock(minutes(plan.at))}ಕ್ಕೆ ಹೊರಟರೆ ${clock(reach[0])} – ${clock(reach[1])} ನಡುವೆ ತಲುಪುತ್ತೀರಿ${reach[1] >= 1440 ? " (ಮಧ್ಯರಾತ್ರಿ ನಂತರ)" : ""}.`)}</p>}
        {state && state !== "open" && state !== "unknown" && <p className="tt-flag">⏰ {state === "early" ? w("You may arrive before the temple opens.", "ఆలయం తెరవకముందే చేరవచ్చు.", "ದೇವಸ್ಥಾನ ತೆರೆಯುವ ಮುನ್ನ ತಲುಪಬಹುದು.")
          : state === "gap" ? w("You may arrive during the midday break.", "మధ్యాహ్నం ఆలయం మూసి ఉన్నప్పుడు చేరవచ్చు.", "ಮಧ್ಯಾಹ್ನ ದೇವಸ್ಥಾನ ಮುಚ್ಚಿರುವಾಗ ತಲುಪಬಹುದು.")
          : w("You may arrive after the temple closes for the day. Leave earlier or stay the night.", "ఆ రోజు ఆలయం మూసిన తర్వాత చేరవచ్చు. ముందుగా బయలుదేరండి లేదా రాత్రి బస చేయండి.", "ಆ ದಿನ ದೇವಸ್ಥಾನ ಮುಚ್ಚಿದ ನಂತರ ತಲುಪಬಹುದು. ಬೇಗ ಹೊರಡಿ ಅಥವಾ ರಾತ್ರಿ ತಂಗಿ.")}</p>}
        {plan.days === 1 && road.most * 2 > 10 * 60 && <p className="tt-flag">🛏️ {w("There and back could be over 10 hours of driving in one day. Consider staying a night.", "రాకపోకలకు ఒకే రోజు 10 గంటలకు పైగా డ్రైవింగ్ కావచ్చు. ఒక రాత్రి బస చేయడం మంచిది.", "ಹೋಗಿ ಬರಲು ಒಂದೇ ದಿನ 10 ಗಂಟೆಗೂ ಹೆಚ್ಚು ಚಾಲನೆ ಆಗಬಹುದು. ಒಂದು ರಾತ್ರಿ ತಂಗುವುದು ಒಳ್ಳೆಯದು.")}</p>}
        {leaveBy != null && leaveBy > 6 * 60 && <p>{w(`To be home by 9 pm on ${day(last)}, start back by ${clock(leaveBy)}.`, `${day(last)} రాత్రి 9కి ఇంటికి చేరాలంటే ${clock(leaveBy)}లోపు తిరుగు ప్రయాణం మొదలుపెట్టండి.`, `${day(last)} ರಾತ್ರಿ 9ಕ್ಕೆ ಮನೆ ತಲುಪಲು ${clock(leaveBy)}ರೊಳಗೆ ಹಿಂತಿರುಗಿ.`)}</p>}
        <p className="tt-small">{road.checked ? w("Times are our estimate at 40–60 km an hour, without stops.", "సమయాలు గంటకు 40–60 కి.మీ చొప్పున మా అంచనా, ఆగే సమయం లేకుండా.", "ಸಮಯ ಗಂಟೆಗೆ 40–60 ಕಿ.ಮೀ ವೇಗದ ನಮ್ಮ ಅಂದಾಜು, ನಿಲುಗಡೆ ಇಲ್ಲದೆ.")
          : w("Our estimate from the straight-line distance, at 40–60 km an hour without stops. Check the route on a map.", "సరళ రేఖ దూరం నుంచి, గంటకు 40–60 కి.మీ చొప్పున మా అంచనా, ఆగే సమయం లేకుండా. దారిని మ్యాప్‌లో చూడండి.", "ನೇರ ರೇಖೆಯ ದೂರದಿಂದ, ಗಂಟೆಗೆ 40–60 ಕಿ.ಮೀ ವೇಗದ ನಮ್ಮ ಅಂದಾಜು, ನಿಲುಗಡೆ ಇಲ್ಲದೆ. ದಾರಿಯನ್ನು ನಕ್ಷೆಯಲ್ಲಿ ನೋಡಿ.")} <a href={mapUrl} target="_blank" rel="noopener noreferrer">{w("Open the route", "దారి చూడండి", "ದಾರಿ ತೆರೆಯಿರಿ")}</a></p>
      </> : <p>{w("We don't know the distance from here.", "ఇక్కడి నుంచి దూరం మాకు తెలియదు.", "ಇಲ್ಲಿಂದ ದೂರ ನಮಗೆ ಗೊತ್ತಿಲ್ಲ.")}</p>
        : f.buses.length ? <ul>{f.buses.map((b) => <li key={b.slug}><Link to={`/buses/${b.slug}`}>{w(`Bus to ${b.destination}`, `${b.destination_te ?? b.destination} బస్సు`, `${b.destination_te ?? b.destination} ಬಸ್`)}</Link>{b.km_to_stop != null && ` · ${w(`then about ${Math.round(b.km_to_stop)} km more`, `తర్వాత ఇంకా సుమారు ${Math.round(b.km_to_stop)} కి.మీ`, `ನಂತರ ಇನ್ನೂ ಸುಮಾರು ${Math.round(b.km_to_stop)} ಕಿ.ಮೀ`)}`}</li>)}</ul>
        : <p>{w("We have no checked bus from here to this temple. Ask at the bus station, or", "ఇక్కడి నుంచి ఈ ఆలయానికి సరిచూసిన బస్సు వివరాలు మా దగ్గర లేవు. బస్టాండ్‌లో అడగండి, లేదా", "ಇಲ್ಲಿಂದ ಈ ದೇವಸ್ಥಾನಕ್ಕೆ ಪರಿಶೀಲಿಸಿದ ಬಸ್ ಮಾಹಿತಿ ನಮ್ಮಲ್ಲಿಲ್ಲ. ಬಸ್ ನಿಲ್ದಾಣದಲ್ಲಿ ಕೇಳಿ, ಅಥವಾ")} <Link to="/journey">{w("look for a way with changes", "మారుతూ వెళ్లే దారి చూడండి", "ಬದಲಾಯಿಸಿ ಹೋಗುವ ದಾರಿ ನೋಡಿ")}</Link>.</p>}

      <h3>🛕 {w("Darshan hours", "దర్శన సమయాలు", "ದರ್ಶನದ ಸಮಯ")}</h3>
      {f.timings ? <>{f.timings.rules.every((r) => r.days.length === 7) && f.timings.rows.length < 2
        ? <p>{w("Daily", "ప్రతిరోజూ", "ಪ್ರತಿದಿನ")}: <strong>{f.timings.rules.map((r) => `${clock(minutes(r.opens))} – ${clock(minutes(r.closes))}`).join(", ")}</strong></p>
        : <ul>{f.timings.rows.map((r) => <li key={r.label}>{r.label}: <strong>{r.value}</strong></li>)}</ul>}
        <p className="tt-small">{f.timings.official ? w("From the temple's own site", "ఆలయ సొంత సైట్ నుంచి", "ದೇವಸ್ಥಾನದ ಸ್ವಂತ ಸೈಟ್‌ನಿಂದ") : f.timings.tourism ? w("From the government's tourism site, not the temple. Ask before you go", "ప్రభుత్వ పర్యాటక సైట్ నుంచి, ఆలయం నుంచి కాదు. వెళ్లే ముందు అడగండి", "ಸರ್ಕಾರದ ಪ್ರವಾಸೋದ್ಯಮ ಸೈಟ್‌ನಿಂದ, ದೇವಸ್ಥಾನದಿಂದಲ್ಲ. ಹೋಗುವ ಮುನ್ನ ಕೇಳಿ") : w("From travel guides, not the temple. Ask before you go", "ట్రావెల్ గైడ్‌ల నుంచి, ఆలయం నుంచి కాదు. వెళ్లే ముందు అడగండి", "ಪ್ರವಾಸ ಮಾರ್ಗದರ್ಶಿಗಳಿಂದ, ದೇವಸ್ಥಾನದಿಂದಲ್ಲ. ಹೋಗುವ ಮುನ್ನ ಕೇಳಿ")}{f.timings.checked && ` · ${w("checked", "సరిచూసినది", "ಪರಿಶೀಲಿಸಿದ್ದು")} ${day(f.timings.checked)}`}{f.timings.url && <> · <a href={f.timings.url}>{w("Source", "ఆధారం", "ಮೂಲ")}</a></>}</p></>
        : <p>{plan.temple === "tirumala" ? "" : w("We have no checked hours.", "సరిచూసిన సమయాలు మా దగ్గర లేవు.", "ಪರಿಶೀಲಿಸಿದ ಸಮಯ ನಮ್ಮಲ್ಲಿಲ್ಲ.") + " "}<a href={f.official}>{w("See the official site", "అధికారిక సైట్ చూడండి", "ಅಧಿಕೃತ ಸೈಟ್ ನೋಡಿ")}</a></p>}
      {f.phone && <p>📞 <a href={`tel:${f.phone.replace(/\D/g, "")}`}>{w("Temple office", "ఆలయ కార్యాలయం", "ದೇವಸ್ಥಾನ ಕಚೇರಿ")}: {f.phone}</a></p>}
      {f.notes.length > 0 && <ul className="tt-notes">{f.notes.map((n) => <li key={n.en}>{S(n)}</li>)}</ul>}
      {f.page && <p><Link to={f.page}>{w(`More about ${name}`, `${name} గురించి మరిన్ని వివరాలు`, `${name} ಬಗ್ಗೆ ಇನ್ನಷ್ಟು`)} →</Link></p>}

      <TripDays f={f} plan={plan} />

      {plan.days > 1 && <><h3>🛏️ {w("Where to stay", "బస", "ತಂಗಲು")}</h3>
        {f.rooms ? <p><a href={f.rooms}>{w("Official site for rooms", "గదుల కోసం అధికారిక సైట్", "ಕೊಠಡಿಗಳಿಗೆ ಅಧಿಕೃತ ಸೈಟ್")}</a>. {w("We can't see whether rooms are free. Book before you leave.", "గదులు ఖాళీ ఉన్నాయో మాకు తెలియదు. బయలుదేరే ముందే బుక్ చేసుకోండి.", "ಕೊಠಡಿ ಖಾಲಿ ಇದೆಯೇ ಎಂದು ನಮಗೆ ತಿಳಿಯದು. ಹೊರಡುವ ಮುನ್ನವೇ ಬುಕ್ ಮಾಡಿ.")}</p>
          : <p>{w("We found no official site for booking rooms here. Arrange your stay before you leave.", "ఇక్కడ గదుల బుకింగ్‌కు అధికారిక సైట్ మాకు కనిపించలేదు. బయలుదేరే ముందే బస ఏర్పాటు చేసుకోండి.", "ಇಲ್ಲಿ ಕೊಠಡಿ ಬುಕಿಂಗ್‌ಗೆ ಅಧಿಕೃತ ಸೈಟ್ ನಮಗೆ ಸಿಗಲಿಲ್ಲ. ಹೊರಡುವ ಮುನ್ನವೇ ವ್ಯವಸ್ಥೆ ಮಾಡಿಕೊಳ್ಳಿ.")}</p>}</>}
      <Needs needs={mine.needs} set={(needs) => keep({ ...mine, needs })} />
      <Cost money={mine.money} days={plan.days} set={(money) => keep({ ...mine, money: { ...money, on: today } })} />
      <div className="tt-share"><ShareButton small={false} text={share} path={`/temple-trip?${planQuery(plan)}`} />
        <small>{w("The link carries the temple, dates and travel, not your costs or your family's needs.", "లింక్‌లో ఆలయం, తేదీలు, ప్రయాణం మాత్రమే ఉంటాయి; మీ ఖర్చులు, కుటుంబ అవసరాలు ఉండవు.", "ಲಿಂಕ್‌ನಲ್ಲಿ ದೇವಸ್ಥಾನ, ದಿನಾಂಕ, ಪ್ರಯಾಣ ಮಾತ್ರ ಇರುತ್ತದೆ; ನಿಮ್ಮ ಖರ್ಚು, ಕುಟುಂಬದ ಅಗತ್ಯಗಳು ಇರುವುದಿಲ್ಲ.")}</small></div>
    </article>}
  </div>;
}

function TripDays({ f, plan }: { f: Facts; plan: Plan }) {
  const { w, day } = useWords();
  const { t } = useLang();
  const dates = Array.from({ length: plan.days }, (_, i) => addDays(plan.date, i));
  const known = dates.map((d) => f.weather?.days.find((x) => x.date === d));
  return <><h3>🌤️ {w("Weather there", "అక్కడి వాతావరణం", "ಅಲ್ಲಿನ ಹವಾಮಾನ")}</h3>
    <ul className="tt-weather">{dates.map((d, i) => { const x = known[i], look = x && weatherLook(x.symbol);
      return <li key={d}><strong>{day(d)}</strong> {x && look ? <>{look.icon} {x.max_c}° / {x.min_c}°{x.rain_mm > 0 && ` · ${x.rain_mm} mm`}<span className="sr-only"> {t(look.key)}</span></>
        : <span>{w("No forecast yet", "అంచనా ఇంకా రాలేదు", "ಮುನ್ಸೂಚನೆ ಇನ್ನೂ ಇಲ್ಲ")}</span>}</li>; })}</ul>
    <p className="tt-small">{known.some(Boolean) ? <>{f.weather!.stale && w("An older forecast. ", "పాత అంచనా. ", "ಹಳೆಯ ಮುನ್ಸೂಚನೆ. ")}{w("A forecast, which can change.", "వాతావరణ అంచనా, మారవచ్చు.", "ಮುನ್ಸೂಚನೆ, ಬದಲಾಗಬಹುದು.")} {f.weather!.attribution}</>
      : w("Look again a few days before you leave.", "బయలుదేరే కొద్ది రోజుల ముందు మళ్లీ చూడండి.", "ಹೊರಡುವ ಕೆಲವು ದಿನ ಮುನ್ನ ಮತ್ತೆ ನೋಡಿ.")}</p></>;
}

function Needs({ needs, set }: { needs: string[]; set: (n: string[]) => void }) {
  const { w } = useWords();
  const all = [
    { id: "kids", label: w("Small children", "చిన్న పిల్లలు", "ಚಿಕ್ಕ ಮಕ್ಕಳು"), tips: [
      w("Carry water, food and a change of clothes for the queue.", "క్యూ కోసం నీళ్లు, ఆహారం, మార్చుకునే బట్టలు తీసుకెళ్లండి.", "ಸರದಿಗಾಗಿ ನೀರು, ಆಹಾರ, ಬದಲಿ ಬಟ್ಟೆ ಒಯ್ಯಿರಿ."),
      w("Put your phone number in the child's pocket, and agree on a meeting place.", "పిల్లల జేబులో మీ ఫోన్ నంబర్ పెట్టండి, తప్పిపోతే కలిసే చోటు ముందే అనుకోండి.", "ಮಗುವಿನ ಜೇಬಿನಲ್ಲಿ ನಿಮ್ಮ ಫೋನ್ ನಂಬರ್ ಇಡಿ, ಭೇಟಿಯಾಗುವ ಜಾಗ ಮೊದಲೇ ನಿರ್ಧರಿಸಿ.")] },
    { id: "elders", label: w("Older people", "పెద్దవాళ్లు", "ಹಿರಿಯರು"), tips: [
      w(appCut("Pack daily medicines and the doctor's note. Stop about every two hours.", "Pack daily medicines and the doctor's note. "), appCut("రోజువారీ మందులు, డాక్టర్ చీటీ తీసుకెళ్లండి. సుమారు రెండు గంటలకోసారి ఆగండి.", "రోజువారీ మందులు, డాక్టర్ చీటీ తీసుకెళ్లండి. "), appCut("ದಿನನಿತ್ಯದ ಔಷಧ, ವೈದ್ಯರ ಚೀಟಿ ಒಯ್ಯಿರಿ. ಸುಮಾರು ಎರಡು ಗಂಟೆಗೊಮ್ಮೆ ನಿಲ್ಲಿಸಿ.", "ದಿನನಿತ್ಯದ ಔಷಧ, ವೈದ್ಯರ ಚೀಟಿ ಒಯ್ಯಿರಿ. ")),
      w("Ask the temple about a separate queue and the ID it needs.", "ప్రత్యేక క్యూ, కావలసిన గుర్తింపు కార్డు గురించి ఆలయాన్ని అడగండి.", "ಪ್ರತ್ಯೇಕ ಸರದಿ ಮತ್ತು ಬೇಕಾದ ಗುರುತಿನ ಚೀಟಿ ಬಗ್ಗೆ ದೇವಸ್ಥಾನವನ್ನು ಕೇಳಿ.")] },
    { id: "steps", label: w("Trouble with steps", "మెట్లు ఎక్కడం కష్టం", "ಮೆಟ್ಟಿಲು ಹತ್ತಲು ಕಷ್ಟ"), tips: [
      w("We have no checked details on ramps or wheelchairs. Call the temple before you leave.", "ర్యాంపులు, వీల్‌చెయిర్ల గురించి సరిచూసిన వివరాలు మా దగ్గర లేవు. బయలుదేరే ముందు ఆలయానికి ఫోన్ చేయండి.", "ಇಳಿಜಾರು ದಾರಿ, ಗಾಲಿಕುರ್ಚಿ ಬಗ್ಗೆ ಪರಿಶೀಲಿಸಿದ ಮಾಹಿತಿ ನಮ್ಮಲ್ಲಿಲ್ಲ. ಹೊರಡುವ ಮುನ್ನ ದೇವಸ್ಥಾನಕ್ಕೆ ಕರೆ ಮಾಡಿ.")] },
  ];
  return <><h3>👪 {w("Who is coming", "ఎవరు వస్తున్నారు", "ಯಾರು ಬರುತ್ತಿದ್ದಾರೆ")}</h3>
    <div className="tt-needs">{all.map((n) => <label key={n.id}><input type="checkbox" checked={needs.includes(n.id)} onChange={(e) => set(e.target.checked ? [...needs, n.id] : needs.filter((x) => x !== n.id))} /> {n.label}</label>)}</div>
    <ul className="tt-notes">{all.filter((n) => needs.includes(n.id)).flatMap((n) => n.tips).map((x) => <li key={x}>{x}</li>)}</ul></>;
}

function Cost({ money, days, set }: { money: Money; days: number; set: (m: Money) => void }) {
  const { w, day } = useWords();
  const n = (x: string) => Math.max(0, Number(x) || 0), people = Math.max(1, Math.round(n(money.people)));
  const total = n(money.travel) + n(money.night) * (days - 1) + n(money.food) * people * days + n(money.tickets) * people + n(money.other);
  const field = (key: Exclude<keyof Money, "on">, label: string) => <label>{label}<input type="number" inputMode="decimal" min={key === "people" ? 1 : 0} max={key === "people" ? 60 : 1_000_000} value={money[key]} onChange={(e) => set({ ...money, [key]: e.target.value })} /></label>;
  const rs = (x: number) => "₹" + Math.round(x).toLocaleString("en-IN");
  return <><h3>💰 {w("Cost, with your own figures", "ఖర్చు, మీ సొంత లెక్కతో", "ಖರ್ಚು, ನಿಮ್ಮ ಸ್ವಂತ ಲೆಕ್ಕದಲ್ಲಿ")}</h3>
    <div className="tt-form">
      {field("people", w("People", "ఎంతమంది", "ಎಷ್ಟು ಜನ"))}
      {field("travel", w("Fuel or fares, all (₹)", "ఇంధనం లేదా ఛార్జీలు, మొత్తం (₹)", "ಇಂಧನ ಅಥವಾ ಟಿಕೆಟ್, ಒಟ್ಟು (₹)"))}
      {days > 1 && field("night", w("Rooms per night (₹)", "ఒక రాత్రి గదులు (₹)", "ಒಂದು ರಾತ್ರಿ ಕೊಠಡಿ (₹)"))}
      {field("food", w("Food, each per day (₹)", "భోజనం, ఒకరికి రోజుకు (₹)", "ಊಟ, ಒಬ್ಬರಿಗೆ ದಿನಕ್ಕೆ (₹)"))}
      {field("tickets", w("Darshan, each (₹)", "దర్శనం, ఒకరికి (₹)", "ದರ್ಶನ, ಒಬ್ಬರಿಗೆ (₹)"))}
      {field("other", w("Other (₹)", "ఇతర (₹)", "ಇತರೆ (₹)"))}
    </div>
    {total > 0 ? <p className="tt-total" data-testid="trip-cost" aria-live="polite"><strong>{rs(total)}</strong> · {w(`${rs(total / people)} each`, `ఒక్కొక్కరికి ${rs(total / people)}`, `ಒಬ್ಬರಿಗೆ ${rs(total / people)}`)}{money.on && <small>{w(`Your figures, last changed ${day(money.on)}`, `మీ లెక్క, చివరిగా మార్చినది ${day(money.on)}`, `ನಿಮ್ಮ ಲೆಕ್ಕ, ಕೊನೆಯ ಬದಲಾವಣೆ ${day(money.on)}`)}</small>}</p>
      : <p className="tt-small">{w("We don't guess prices. Fill in what you expect to pay.", "మేము ధరలు ఊహించి చెప్పం. మీరు అనుకున్న ఖర్చు రాయండి.", "ನಾವು ಬೆಲೆ ಊಹಿಸುವುದಿಲ್ಲ. ನೀವು ಅಂದಾಜಿಸಿದ ಖರ್ಚು ಬರೆಯಿರಿ.")}</p>}</>;
}
