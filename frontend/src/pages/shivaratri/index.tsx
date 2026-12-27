import "../sankranti/sankranti.css";
import "./shivaratri.css";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request, type EventOccurrence } from "../../api";
import { ShareButton } from "../../components/Share";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { todayIST, useTitle } from "../../util";
import { useSay } from "../PhotoContest";
import { daysBetween } from "../sankranti/days";
import { SHIVARATRI } from "./day";
import { FestivalGreeting } from "../sankranti/Greeting";
import { roadKm } from "../trip/my/plan";
import type { ApiPlace } from "../trip/my/spots";

/* The town's Maha Shivaratri page: the date, a greeting picture, Shiva temples to visit from here, and events sent by residents. */
const SHIVA = ["srisailam", "mahanandi", "yaganti", "tadipatri-bugga-ramalingeswara", "lepakshi", "bhoga-nandeeshwara"];

function Night() {
  return (
    <svg className="sh-night" viewBox="0 0 200 220" aria-hidden="true">
      <path d="M150 20a34 34 0 1 0 30 50 27 27 0 1 1-30-50z" fill="#fff7e6" />
      <g fill="none" stroke="#f7b733" strokeWidth="8" strokeLinecap="round"><path d="M90 205V60" /><path d="M58 66c-6 46 12 56 32 56s38-10 32-56" /></g>
      <path d="M90 22l9 27-9 13-9-13zM58 40l7 20-7 10-7-10zM122 40l7 20-7 10-7-10z" fill="#f7b733" />
      <path d="M74 138h32l-32 38h32z" fill="#e4573d" />
    </svg>
  );
}

function Temples() {
  const { town } = useOoru();
  const say = useSay();
  const q = useQuery({ queryKey: ["trip-places"], queryFn: () => request<ApiPlace[] | { places: ApiPlace[] }>("/trip-places") });
  const all = Array.isArray(q.data) ? q.data : q.data?.places ?? [];
  const here = town.latitude != null && town.longitude != null ? [town.latitude, town.longitude] as [number, number] : null;
  const list = all.filter((p) => SHIVA.includes(p.slug)).map((p) => ({ p, km: here && p.latitude !== null && p.longitude !== null ? Math.round(roadKm(here, [p.latitude, p.longitude])) : null }))
    .sort((a, b) => (a.km ?? 9999) - (b.km ?? 9999)).slice(0, 4);
  if (!list.length) return null;
  return (
    <section>
      <h2>🛕 {say("Shiva temples to visit", "దర్శించదగిన శివాలయాలు", "ದರ್ಶನಕ್ಕೆ ಶಿವ ದೇವಾಲಯಗಳು")}</h2>
      <ul className="sh-temples">{list.map(({ p, km }) => (
        <li key={p.slug}>
          <strong>{say(p.name, p.te ?? p.name, p.kn ?? p.name)}</strong>
          {km !== null && <span>{say(`About ${km} km from ${town.name_en}`, `${town.name_te} నుంచి సుమారు ${km} కి.మీ.`, `ದೂರ ಸುಮಾರು ${km} ಕಿ.ಮೀ.`)}</span>}
          <div className="btn-row"><a className="btn btn-small btn-secondary" href={p.page}>{say("Details", "వివరాలు", "ವಿವರಗಳು")}</a>
            <Link className="btn btn-small" to={`/trips/my?add=${p.slug}`}>＋ {say("Add to my trip", "నా యాత్రకు కలపండి", "ನನ್ನ ಪ್ರವಾಸಕ್ಕೆ ಸೇರಿಸಿ")}</Link></div>
        </li>))}</ul>
      <p className="small muted">{say("Temples keep special hours on Shivaratri and are very crowded. We show festival timings only when the temple announces them.", "శివరాత్రి రోజు ఆలయాల సమయాలు వేరుగా ఉంటాయి, రద్దీ ఎక్కువ. ఆలయం ప్రకటించాకే పండుగ సమయాలు చూపిస్తాం.", "ಶಿವರಾತ್ರಿಯಂದು ದೇವಾಲಯಗಳ ಸಮಯ ಬೇರೆ ಇರುತ್ತದೆ, ಜನಸಂದಣಿ ಹೆಚ್ಚು. ದೇವಾಲಯ ಪ್ರಕಟಿಸಿದ ನಂತರವೇ ಹಬ್ಬದ ಸಮಯ ತೋರಿಸುತ್ತೇವೆ.")}</p>
    </section>
  );
}

function Events() {
  const { town } = useOoru();
  const say = useSay();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["events", "shivaratri"], queryFn: () => request<EventOccurrence[]>("/events", { params: { days: 90 } }) });
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
  const list = (q.data ?? []).filter((e) => !e.weekly && Math.abs(daysBetween(day(e.starts_at), SHIVARATRI)) <= 5);
  return (
    <section>
      <h2>📅 {say(`Programmes in ${town.name_en}`, `${town.name_te}లో కార్యక్రమాలు`, `${town.name_te} ಕಾರ್ಯಕ್ರಮಗಳು`)}</h2>
      {list.length > 0 && <ul className="sk-events">{list.map((e) => <li key={`${e.id}-${e.starts_at}`}><strong>{pick(e.title_en, e.title_te ?? e.title_en)}</strong>
        <span>{new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata", ...(e.all_day ? {} : { hour: "numeric", minute: "2-digit" }) }).format(new Date(e.starts_at))}{e.venue ? ` · ${e.venue}` : ""}</span></li>)}</ul>}
      {q.data && !list.length && <p>{say("Is your temple holding a jagaram, bhajan or annadanam? Tell the town, free.", "మీ గుడిలో జాగరణ, భజన, అన్నదానం ఉన్నాయా? ఊరందరికీ ఉచితంగా తెలియజేయండి.", "ನಿಮ್ಮ ದೇವಸ್ಥಾನದಲ್ಲಿ ಜಾಗರಣೆ, ಭಜನೆ, ಅನ್ನದಾನ ಇದೆಯೇ? ಊರಿಗೆಲ್ಲಾ ಉಚಿತವಾಗಿ ತಿಳಿಸಿ.")}</p>}
      <p><Link className="btn btn-quiet" to="/events/submit">{say("Tell us about an event", "కార్యక్రమం వివరాలు పంపండి", "ಕಾರ್ಯಕ್ರಮದ ವಿವರ ಕಳುಹಿಸಿ")}</Link></p>
    </section>
  );
}

export default function Shivaratri() {
  const { town } = useOoru();
  const say = useSay();
  const { locale } = useLang();
  const title = say("Maha Shivaratri 2027", "మహా శివరాత్రి 2027", "ಮಹಾ ಶಿವರಾತ್ರಿ 2027");
  useTitle(title);
  const left = daysBetween(todayIST(), SHIVARATRI);
  const customs = [
    ["🌅", say("Fast in the day", "పగలు ఉపవాసం", "ಹಗಲು ಉಪವಾಸ"), say("Many families fast until the evening or the next morning.", "చాలా కుటుంబాలు సాయంత్రం వరకు లేదా మరుసటి ఉదయం వరకు ఉపవాసం ఉంటాయి.", "ಅನೇಕ ಕುಟುಂಬಗಳು ಸಂಜೆಯವರೆಗೆ ಅಥವಾ ಮರುದಿನ ಬೆಳಿಗ್ಗೆಯವರೆಗೆ ಉಪವಾಸ ಇರುತ್ತವೆ.")],
    ["🪔", say("Abhishekam", "అభిషేకం", "ಅಭಿಷೇಕ"), say("Water, milk and bilva leaves are offered to Shiva.", "శివుడికి నీళ్లు, పాలు, మారేడు దళాలు సమర్పిస్తారు.", "ಶಿವನಿಗೆ ನೀರು, ಹಾಲು, ಬಿಲ್ವಪತ್ರೆ ಅರ್ಪಿಸುತ್ತಾರೆ.")],
    ["🌙", say("Awake all night", "రాత్రంతా జాగరణ", "ರಾತ್ರಿಯಿಡೀ ಜಾಗರಣೆ"), say("The night is spent in bhajans and prayer.", "భజనలు, పూజలతో రాత్రంతా మేలుకుంటారు.", "ಭಜನೆ, ಪೂಜೆಯೊಂದಿಗೆ ರಾತ್ರಿಯಿಡೀ ಎಚ್ಚರವಾಗಿರುತ್ತಾರೆ.")],
  ];
  return (
    <div className="wrap sankranti">
      <header className="sk-hero sh-hero">
        <Night />
        <div>
          <p>{say(`In ${town.name_en}`, `${town.name_te}లో`, `${town.name_te}`)}</p>
          <h1>{title}</h1>
          <p className="sh-date">{new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${SHIVARATRI}T12:00:00+05:30`))}</p>
          {left >= 0 && <p className="sk-count">{left === 0 ? say("Today", "ఈరోజే", "ಇಂದು") : left === 1 ? say("1 day to go", "ఇంకా 1 రోజు", "ಇನ್ನು 1 ದಿನ") : say(`${left} days to go`, `ఇంకా ${left} రోజులు`, `ಇನ್ನು ${left} ದಿನಗಳು`)}</p>}
          <ShareButton small={false} path="/shivaratri" text={title} />
        </div>
      </header>
      <ul className="sk-days">{customs.map(([i, name, text]) => <li key={name}><strong>{i} {name}</strong><span>{text}</span></li>)}</ul>
      {left >= 0 && <FestivalGreeting festival="shivaratri" hello={say("Happy Maha Shivaratri!", "మహా శివరాత్రి శుభాకాంక్షలు!", "ಮಹಾ ಶಿವರಾತ್ರಿಯ ಶುಭಾಶಯಗಳು!")}
        line={say("May Lord Shiva bless your home and family.", "ఆ పరమశివుడి ఆశీస్సులు మీ కుటుంబానికి ఎల్లప్పుడూ ఉండాలి.", "ಆ ಪರಶಿವನ ಆಶೀರ್ವಾದ ನಿಮ್ಮ ಕುಟುಂಬದ ಮೇಲೆ ಸದಾ ಇರಲಿ.")} />}
      <Temples />
      {left >= -1 && <Events />}
    </div>
  );
}
