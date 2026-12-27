import "./sankranti.css";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request, type EventOccurrence } from "../../api";
import { shareCanvas } from "../../canvasUtil";
import { Img } from "../../components/lowData";
import { ReportButton, ShareButton } from "../../components/Share";
import { trackShare } from "../../components/shareCount";
import { useLang } from "../../i18n";
import { siteUrl, useOoru, withOoru } from "../../ooru";
import { todayIST, useTitle } from "../../util";
import { useSay, type Entry } from "../PhotoContest";
import { BHOGI, CONTEST_OPENS, KANUMA, LAST_DAY, SANKRANTI, daysBetween } from "./days";
import { RINGS, drawCard, drawWinner } from "./card";

/* The town's Sankranti page: the three days, a greeting picture to share, the muggulu photo contest, events that
   residents sent, and trips for the holidays. After the festival it keeps the muggulu photos. */

interface Festival { contest: { open: boolean; count: number; photos: Entry[]; winner: Entry | null } }

function Muggu() {
  return (
    <svg className="sk-muggu" viewBox="-290 -290 580 580" aria-hidden="true">
      {RINGS.map(([n, at, long, wide, colour]) => Array.from({ length: n }, (_, i) => (
        <g key={`${at}-${i}`} transform={`rotate(${(i * 360) / n})`}>
          <ellipse cy={-at} rx={wide / 2} ry={long / 2} fill={colour} /><circle cy={-(at + long / 2 + 12)} r="4.5" fill="#fff" />
        </g>)))}
      <circle r="17" fill="#f7b733" />
    </svg>
  );
}

function Greeting() {
  const { town } = useOoru();
  const say = useSay();
  const { lang, pick } = useLang();
  const [name, setName] = useState("");
  const [picture, setPicture] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const kannada = town.second_lang === "kn";
  const hello = say("Happy Sankranti!", "సంక్రాంతి శుభాకాంక్షలు!", "ಸಂಕ್ರಾಂತಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು!");
  const line = kannada
    ? say("May your home be full of sweetness and good words.", "", "ಎಳ್ಳು ಬೆಲ್ಲ ತಿಂದು ಒಳ್ಳೆಯ ಮಾತಾಡೋಣ.")
    : say("May your home be full of colour, harvest and happiness.", "మీ ఇంట రంగవల్లులు, పాడిపంటలు, సంతోషాలు నిండాలి.", "");
  const who = name.trim();
  const from = who && say(`From ${who}`, `ఇట్లు, ${who}`, `ಇಂತಿ, ${who}`);
  const place = pick(town.name_en, town.name_te);
  useEffect(() => {
    let off = false;
    const wait = setTimeout(async () => {
      const c = await drawCard({ hello, line, from, town: place, site: new URL(siteUrl("")).host });
      if (off) return;
      canvas.current = c;
      setPicture(c.toDataURL("image/png"));
    }, 250);
    return () => { off = true; clearTimeout(wait); };
  }, [hello, line, from, place, lang]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!canvas.current) return;
    trackShare("wish");
    const url = await shareCanvas(canvas.current, "sankranti.png", `${hello}${from ? ` ${from}` : ""}\n${siteUrl("/sankranti")}`);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = "sankranti.png"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setSaved(true);
  };
  return (
    <section className="sk-greet" id="greeting">
      <div>
        <h2>💌 {say("Send a greeting", "శుభాకాంక్షలు పంపండి", "ಶುಭಾಶಯ ಕಳುಹಿಸಿ")}</h2>
        <p>{say("Type your family's name. The picture is ready to send on WhatsApp.", "మీ కుటుంబం పేరు రాయండి. వాట్సాప్‌లో పంపడానికి చిత్రం సిద్ధం.",
          "ನಿಮ್ಮ ಕುಟುಂಬದ ಹೆಸರು ಬರೆಯಿರಿ. ವಾಟ್ಸ್‌ಆ್ಯಪ್‌ನಲ್ಲಿ ಕಳುಹಿಸಲು ಚಿತ್ರ ಸಿದ್ಧ.")}</p>
        <form onSubmit={send}>
          <label htmlFor="sk-name">{say("Your name or family", "మీ పేరు లేదా కుటుంబం", "ನಿಮ್ಮ ಹೆಸರು ಅಥವಾ ಕುಟುಂಬ")}</label>
          <input id="sk-name" value={name} maxLength={40} autoComplete="off" onChange={(e) => { setName(e.target.value); setSaved(false); }} />
          <button className="btn" disabled={!picture}>{say("Share the picture", "చిత్రాన్ని పంపండి", "ಚಿತ್ರ ಕಳುಹಿಸಿ")}</button>
        </form>
        <p className="small muted">🔒 {say("The name stays on your phone. We never receive it.", "పేరు మీ ఫోన్‌లోనే ఉంటుంది. మాకు రాదు.", "ಹೆಸರು ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ. ನಮಗೆ ಬರುವುದಿಲ್ಲ.")}</p>
        {saved && <p role="status">✓ {say("Picture saved to your downloads. Send it from there.", "చిత్రం డౌన్‌లోడ్స్‌లో ఉంది. అక్కడి నుంచి పంపండి.", "ಚಿತ್ರ ಡೌನ್‌ಲೋಡ್ಸ್‌ನಲ್ಲಿದೆ. ಅಲ್ಲಿಂದ ಕಳುಹಿಸಿ.")}</p>}
      </div>
      {picture ? <img className="sk-card" src={picture} width={1080} height={1350} alt={`${hello} ${from}`.trim()} /> : <div className="sk-card skeleton" aria-hidden="true" />}
    </section>
  );
}

/** The winner's picture, ready to send: the same for the family that won, their friends and our own channels. */
function WinnerCard({ e }: { e: Entry }) {
  const { town } = useOoru();
  const say = useSay();
  const [busy, setBusy] = useState(false), [saved, setSaved] = useState(false);
  const title = town.second_lang === "kn" ? say("Rangoli contest winner", "", "ರಂಗೋಲಿ ಸ್ಪರ್ಧೆ ವಿಜೇತರು") : say("Muggulu contest winner", "ముగ్గుల పోటీ విజేత", "");
  const send = async () => {
    setBusy(true); setSaved(false);
    try {
      const name = say(town.name_en, town.name_te, town.name_te);
      const c = await drawWinner(withOoru(`/api/contest/winners/${e.id}/photo`), { title: `🏆 ${title}`, name: e.name, votes: `❤️ ${e.votes}`, town: name, site: "mana-ooru.com" });
      trackShare("wish");
      const url = await shareCanvas(c, "sankranti-winner.png", `🏆 ${title}: ${e.name} (${name})\n${siteUrl("/sankranti")}`);
      if (!url) return;
      const a = document.createElement("a");
      a.href = url; a.download = "sankranti-winner.png"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setSaved(true);
    } finally { setBusy(false); }
  };
  return (
    <div className="sk-winner">
      <h3>🏆 {title}: {e.name}</h3>
      <button type="button" className="btn" disabled={busy} onClick={send}>{say("Share the winner's picture", "విజేత చిత్రాన్ని పంపండి", "ವಿಜೇತರ ಚಿತ್ರ ಕಳುಹಿಸಿ")}</button>
      {saved && <p role="status">✓ {say("Picture saved to your downloads. Send it from there.", "చిత్రం డౌన్‌లోడ్స్‌లో ఉంది. అక్కడి నుంచి పంపండి.", "ಚಿತ್ರ ಡೌನ್‌ಲೋಡ್‌ಗಳಲ್ಲಿದೆ. ಅಲ್ಲಿಂದ ಕಳುಹಿಸಿ.")}</p>}
    </div>
  );
}

function Contest({ today, f }: { today: string; f?: Festival }) {
  const { town } = useOoru();
  const say = useSay();
  const c = f?.contest;
  const before = today < CONTEST_OPENS, over = today > LAST_DAY;
  if ((over || (c && !before && !c.open)) && !c?.photos.length) return null; // switched off, or nobody sent a photo
  return (
    <section className="sk-contest">
      <h2>🌸 {town.second_lang === "kn" ? say("Rangoli photo contest", "", "ರಂಗೋಲಿ ಫೋಟೋ ಸ್ಪರ್ಧೆ") : say("Muggulu photo contest", "ముగ్గుల ఫోటో పోటీ", "")}</h2>
      {over ? <p>{say("Thank you to every family that sent a photo.", "ఫోటో పంపిన ప్రతి కుటుంబానికీ ధన్యవాదాలు.", "ಫೋಟೋ ಕಳುಹಿಸಿದ ಪ್ರತಿ ಕುಟುಂಬಕ್ಕೂ ಧನ್ಯವಾದ.")}</p>
        : <><p>{before
          ? say("Opens on Monday, 11 January. Take a photo of the design at your door and send it here.", "జనవరి 11, సోమవారం మొదలు. మీ ఇంటి ముందు వేసిన ముగ్గు ఫోటో తీసి ఇక్కడ పంపండి.", "ಜನವರಿ 11, ಸೋಮವಾರ ಆರಂಭ. ನಿಮ್ಮ ಮನೆ ಮುಂದಿನ ರಂಗೋಲಿಯ ಫೋಟೋ ತೆಗೆದು ಇಲ್ಲಿ ಕಳುಹಿಸಿ.")
          : say("Open until Sunday, 17 January. Send yours and vote for your favourite.", "జనవరి 17, ఆదివారం వరకు. మీ ఫోటో పంపండి, నచ్చిన దానికి ఓటు వేయండి.", "ಜನವರಿ 17, ಭಾನುವಾರದವರೆಗೆ. ನಿಮ್ಮ ಫೋಟೋ ಕಳುಹಿಸಿ, ಇಷ್ಟವಾದದ್ದಕ್ಕೆ ಮತ ಹಾಕಿ.")}</p>
          <p className="small muted">{say("Two photos and one vote per phone. We check each photo before it is shown.", "ఒక్కో ఫోన్‌కు రెండు ఫోటోలు, ఒక ఓటు. చూపించే ముందు ప్రతి ఫోటోనూ పరిశీలిస్తాం.", "ಒಂದು ಫೋನ್‌ಗೆ ಎರಡು ಫೋಟೋ, ಒಂದು ಮತ. ತೋರಿಸುವ ಮೊದಲು ಪ್ರತಿ ಫೋಟೋ ಪರಿಶೀಲಿಸುತ್ತೇವೆ.")}</p></>}
      {over && c?.winner && <WinnerCard e={c.winner} />}
      {!!c?.photos.length && <ul className="sk-photos">{c.photos.map((e) => (
        <li key={e.id}>
          <Img src={e.src} srcSet={e.variants.map((v) => `${v.url} ${v.width}w`).join(", ") || undefined} sizes="(min-width: 700px) 300px, 50vw"
            width={e.width} height={e.height} alt={e.caption ?? e.name} loading="lazy" decoding="async" />
          <strong>{c.winner?.id === e.id ? "🏆 " : ""}{e.name}</strong>
          <span className="small muted">❤️ {e.votes}</span>
          <ReportButton kind="contest" id={e.id} author={e.author} name={e.name} />
        </li>))}</ul>}
      {c?.open && <Link className="btn" to="/photo-contest">{say("Send a photo or vote", "ఫోటో పంపండి / ఓటు వేయండి", "ಫೋಟೋ ಕಳುಹಿಸಿ / ಮತ ಹಾಕಿ")}</Link>}
    </section>
  );
}

function Events() {
  const { town } = useOoru();
  const say = useSay();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["events", "sankranti"], queryFn: () => request<EventOccurrence[]>("/events", { params: { days: 60 } }) });
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
  const list = (q.data ?? []).filter((e) => !e.weekly && day(e.starts_at) >= "2027-01-09" && day(e.starts_at) <= LAST_DAY);
  return (
    <section>
      <h2>📅 {say(`Events in ${town.name_en}`, `${town.name_te}లో కార్యక్రమాలు`, `${town.name_te} ಕಾರ್ಯಕ್ರಮಗಳು`)}</h2>
      {list.length > 0 && <ul className="sk-events">{list.map((e) => (
        <li key={`${e.id}-${e.starts_at}`}><strong>{pick(e.title_en, e.title_te ?? e.title_en)}</strong>
          <span>{new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata", ...(e.all_day ? {} : { hour: "numeric", minute: "2-digit" }) }).format(new Date(e.starts_at))}{e.venue ? ` · ${e.venue}` : ""}</span></li>))}</ul>}
      {q.data && !list.length && <p>{say("No events sent to us yet.", "ఇంకా ఎవరూ కార్యక్రమాలు పంపలేదు.", "ಇನ್ನೂ ಯಾರೂ ಕಾರ್ಯಕ್ರಮ ಕಳುಹಿಸಿಲ್ಲ.")}</p>}
      <p><Link className="btn btn-quiet" to="/events/submit">{say("Tell us about an event", "కార్యక్రమం వివరాలు పంపండి", "ಕಾರ್ಯಕ್ರಮದ ವಿವರ ಕಳುಹಿಸಿ")}</Link></p>
    </section>
  );
}

export default function Sankranti() {
  const { town } = useOoru();
  const say = useSay();
  const { locale } = useLang();
  const title = say("Sankranti 2027", "సంక్రాంతి 2027", "ಸಂಕ್ರಾಂತಿ 2027");
  useTitle(title);
  const f = useQuery({ queryKey: ["sankranti"], queryFn: () => request<Festival>("/sankranti") }).data;
  const today = todayIST(), left = daysBetween(today, SANKRANTI), over = today > LAST_DAY;
  const kannada = town.second_lang === "kn";
  const days = [
    { on: BHOGI, name: say("Bhogi", "భోగి", "ಭೋಗಿ"), text: say("Bonfire before sunrise, and old things make way for new.", "తెల్లవారుజామున భోగి మంటలు, సాయంత్రం పిల్లలకు భోగి పళ్లు.", "ಹಬ್ಬದ ಹಿಂದಿನ ದಿನ: ಮನೆ ಸ್ವಚ್ಛತೆ, ಹಬ್ಬದ ತಯಾರಿ.") },
    { on: SANKRANTI, name: say("Sankranti", "సంక్రాంతి", "ಸಂಕ್ರಾಂತಿ"), text: kannada
      ? say("Rangoli at the door, and ellu-bella and sugarcane shared with neighbours.", "", "ಮನೆ ಮುಂದೆ ರಂಗೋಲಿ, ನೆರೆಹೊರೆಯವರೊಂದಿಗೆ ಎಳ್ಳು ಬೆಲ್ಲ, ಕಬ್ಬು.")
      : say("Muggulu and gobbemmalu at the door, and new rice cooked as pongali.", "ఇంటి ముందు ముగ్గులు, గొబ్బెమ్మలు, కొత్త బియ్యంతో పొంగలి.", "") },
    { on: KANUMA, name: say("Kanuma", "కనుమ", "ಕನುಮ"), text: say("The day to thank and decorate the cattle.", "పశువులను అలంకరించి పూజించే రోజు.", "ದನಕರುಗಳನ್ನು ಅಲಂಕರಿಸಿ ಪೂಜಿಸುವ ದಿನ.") },
  ];
  const count = today >= BHOGI && today <= KANUMA ? say("Happy festival!", "పండుగ శుభాకాంక్షలు!", "ಹಬ್ಬದ ಶುಭಾಶಯಗಳು!")
    : left === 1 ? say("1 day to go", "ఇంకా 1 రోజు", "ಇನ್ನು 1 ದಿನ")
      : left > 1 ? say(`${left} days to go`, `ఇంకా ${left} రోజులు`, `ಇನ್ನು ${left} ದಿನಗಳು`) : null;
  return (
    <div className="wrap sankranti">
      <header className="sk-hero">
        <Muggu />
        <div>
          <p>{say(`In ${town.name_en}`, `${town.name_te}లో`, `${town.name_te}`)}</p>
          <h1>{title}</h1>
          {count && <p className="sk-count">{count}</p>}
          <ShareButton small={false} card="wish" path="/sankranti" text={over ? title : say(`Sankranti in ${town.name_en}: greetings, photo contest and trips`, `${town.name_te}లో సంక్రాంతి: శుభాకాంక్షలు, ముగ్గుల పోటీ, యాత్రలు`, `${town.name_te} ಸಂಕ್ರಾಂತಿ: ಶುಭಾಶಯ, ರಂಗೋಲಿ ಸ್ಪರ್ಧೆ, ಪ್ರವಾಸ`)} />
        </div>
      </header>
      <ol className="sk-days">{days.map((d) => (
        <li key={d.on} className={d.on === today ? "today" : undefined}>
          <time dateTime={d.on}>{new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${d.on}T00:00:00+05:30`))}</time>
          <strong>{d.name}</strong><span>{d.text}</span></li>))}</ol>
      {!over && <Greeting />}
      <Contest today={today} f={f} />
      {!over && <Events />}
      {!over && <section>
        <h2>🧳 {say("A trip in the holidays", "సెలవుల్లో ఒక యాత్ర", "ರಜೆಯಲ್ಲಿ ಒಂದು ಪ್ರವಾಸ")}</h2>
        <div className="sk-trips">
          <Link to="/trips/my"><strong>{say("One or two days", "ఒకటి, రెండు రోజులు", "ಒಂದು, ಎರಡು ದಿನ")}</strong><span>{say(`Ready trips from ${town.name_en}, or make your own`, `${town.name_te} నుంచి సిద్ధమైన యాత్రలు, లేదా మీ సొంత యాత్ర`, `${town.name_te}ನಿಂದ ಸಿದ್ಧ ಪ್ರವಾಸ, ಅಥವಾ ನಿಮ್ಮದೇ ಪ್ರವಾಸ`)}</span></Link>
          <Link to="/trips"><strong>{say("Three or four days", "మూడు, నాలుగు రోజులు", "ಮೂರು, ನಾಲ್ಕು ದಿನ")}</strong><span>{say("Hyderabad, Vizag, Bengaluru and Vijayawada", "హైదరాబాద్, విశాఖ, బెంగళూరు, విజయవాడ", "ಹೈದರಾಬಾದ್, ವಿಶಾಖ, ಬೆಂಗಳೂರು, ವಿಜಯವಾಡ")}</span></Link>
        </div>
        <p className="small muted">{say("Places may keep different hours on festival days. Call before you go.", "పండుగ రోజుల్లో సమయాలు మారవచ్చు. వెళ్లే ముందు ఫోన్ చేయండి.", "ಹಬ್ಬದ ದಿನಗಳಲ್ಲಿ ಸಮಯ ಬದಲಾಗಬಹುದು. ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ.")}</p>
      </section>}
    </div>
  );
}
