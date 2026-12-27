import "../sankranti/sankranti.css";
import "./ugadi.css";
import { ShareButton } from "../../components/Share";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { todayIST, useTitle } from "../../util";
import { useSay } from "../PhotoContest";
import { daysBetween } from "../sankranti/days";
import { FestivalGreeting } from "../sankranti/Greeting";
import { FestivalEvents, FestivalTemples } from "../sankranti/Parts";
import { UGADI } from "./day";

/* The town's Ugadi page: the date and the new year's name, the day's customs, the six tastes, a greeting picture,
   temples nearby and events sent by residents. */
function Door() {
  const leaves = [18, 46, 74, 102, 130, 158, 186];
  return (
    <svg className="ug-art" viewBox="0 0 204 200" aria-hidden="true">
      <path d="M4 14Q53 46 102 14T200 14" fill="none" stroke="#ffd36b" strokeWidth="3" />
      {leaves.map((x, i) => { const y = 14 + 16 * Math.abs(Math.sin(((x - 4) / 98) * Math.PI)); return <path key={x} d={`M${x} ${y}c11 9 8 25 0 36-8-11-11-27 0-36z`} fill={i % 2 ? "#65b85a" : "#4aa556"} />; })}
      {[4, 32, 60, 88, 116, 144, 172, 200].map((x) => <circle key={x} cx={x} cy={14 + 16 * Math.abs(Math.sin(((x - 4) / 98) * Math.PI))} r="6" fill="#f08a24" />)}
      <path d="M100 118c-34-8-46-22-50-40 22 0 40 12 50 40zM104 118c34-8 46-22 50-40-22 0-40 12-50 40zM102 118c-20-14-26-32-20-52 14 10 22 28 20 52zM102 118c20-14 26-32 20-52-14 10-22 28-20 52z" fill="#65b85a" />
      <ellipse cx="102" cy="98" rx="17" ry="21" fill="#a5622f" />
      <path d="M96 80q4-18 9-20 0 12 4 20z" fill="#a5622f" />
      <path d="M76 114h52v7H76zM82 121h40l3 10c30 10 28 50 0 58H79c-28-8-30-48 0-58z" fill="#f7b733" />
      <circle cx="102" cy="158" r="7" fill="#c8402b" />
    </svg>
  );
}

export default function Ugadi() {
  const { town } = useOoru();
  const say = useSay();
  const { locale } = useLang();
  const ka = town.second_lang === "kn";
  const title = say("Ugadi 2027", "ఉగాది 2027", "ಯುಗಾದಿ 2027");
  useTitle(title);
  const left = daysBetween(todayIST(), UGADI);
  const customs = [
    ["🌿", say("Mango leaves at the door", "గుమ్మానికి మామిడి తోరణం", "ಬಾಗಿಲಿಗೆ ಮಾವಿನ ತೋರಣ"), say("The house is cleaned, a rangoli is drawn and a toranam is tied.", "ఇల్లు శుభ్రం చేసి, ముగ్గు వేసి, తోరణం కడతారు.", "ಮನೆ ಸ್ವಚ್ಛಗೊಳಿಸಿ, ರಂಗೋಲಿ ಹಾಕಿ, ತೋರಣ ಕಟ್ಟುತ್ತಾರೆ.")],
    ["🥣", ka ? say("Bevu-bella", "బేవు-బెల్ల", "ಬೇವು-ಬೆಲ್ಲ") : say("Ugadi pachadi", "ఉగాది పచ్చడి", "ಯುಗಾದಿ ಪಚ್ಚಡಿ"), ka ? say("Neem and jaggery are eaten together: the year brings both bitter and sweet.", "వేప, బెల్లం కలిపి తింటారు: ఏడాదిలో చేదు, తీపి రెండూ ఉంటాయి.", "ಬೇವು ಮತ್ತು ಬೆಲ್ಲವನ್ನು ಜೊತೆಗೆ ತಿನ್ನುತ್ತಾರೆ: ವರ್ಷದಲ್ಲಿ ಕಹಿ, ಸಿಹಿ ಎರಡೂ ಇರುತ್ತವೆ.")
      : say("Six tastes in one bowl: the year brings a little of everything.", "ఒకే గిన్నెలో ఆరు రుచులు: ఏడాదిలో అన్ని అనుభవాలూ ఉంటాయి.", "ಒಂದೇ ಬಟ್ಟಲಲ್ಲಿ ಆರು ರುಚಿಗಳು: ವರ್ಷದಲ್ಲಿ ಎಲ್ಲ ಅನುಭವಗಳೂ ಇರುತ್ತವೆ.")],
    ["📜", say("Listening to the panchangam", "పంచాంగ శ్రవణం", "ಪಂಚಾಂಗ ಶ್ರವಣ"), say("In many temples the new year's almanac is read aloud.", "చాలా గుళ్లలో కొత్త ఏడాది పంచాంగం చదివి వినిపిస్తారు.", "ಅನೇಕ ದೇವಸ್ಥಾನಗಳಲ್ಲಿ ಹೊಸ ವರ್ಷದ ಪಂಚಾಂಗ ಓದಿ ಕೇಳಿಸುತ್ತಾರೆ.")],
  ];
  const tastes = [
    ["🍯", say("Sweet", "తీపి", "ಸಿಹಿ"), say("Jaggery", "బెల్లం", "ಬೆಲ್ಲ")], ["🌼", say("Bitter", "చేదు", "ಕಹಿ"), say("Neem flowers", "వేప పువ్వు", "ಬೇವಿನ ಹೂವು")],
    ["🫘", say("Sour", "పులుపు", "ಹುಳಿ"), say("Tamarind", "చింతపండు", "ಹುಣಸೆ ಹಣ್ಣು")], ["🥭", say("Tangy", "వగరు", "ಒಗರು"), say("Raw mango", "పచ్చి మామిడి", "ಮಾವಿನಕಾಯಿ")],
    ["🧂", say("Salty", "ఉప్పన", "ಲವಣ"), say("Salt", "ఉప్పు", "ಉಪ್ಪು")], ["🌶️", say("Hot", "కారం", "ಖಾರ"), say("Chilli or pepper", "మిరపకాయ లేదా మిరియాలు", "ಮೆಣಸಿನಕಾಯಿ ಅಥವಾ ಕಾಳುಮೆಣಸು")],
  ];
  return (
    <div className="wrap sankranti">
      <header className="sk-hero ug-hero">
        <Door />
        <div>
          <p>{say(`In ${town.name_en}`, `${town.name_te}లో`, `${town.name_te}`)}</p>
          <h1>{title}</h1>
          <p className="ug-date">{new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${UGADI}T12:00:00+05:30`))}</p>
          <p className="ug-year">{say("New year: Sri Plavanga", "శ్రీ ప్లవంగ నామ సంవత్సరం", "ಶ್ರೀ ಪ್ಲವಂಗ ನಾಮ ಸಂವತ್ಸರ")}</p>
          {left >= 0 && <p className="sk-count">{left === 0 ? say("Today", "ఈరోజే", "ಇಂದು") : left === 1 ? say("1 day to go", "ఇంకా 1 రోజు", "ಇನ್ನು 1 ದಿನ") : say(`${left} days to go`, `ఇంకా ${left} రోజులు`, `ಇನ್ನು ${left} ದಿನಗಳು`)}</p>}
          <ShareButton small={false} path="/ugadi" text={title} />
        </div>
      </header>
      <ul className="sk-days">{customs.map(([i, name, text]) => <li key={name}><strong>{i} {name}</strong><span>{text}</span></li>)}</ul>
      <section>
        <h2>🥣 {say("The six tastes of Ugadi pachadi", "ఉగాది పచ్చడిలో ఆరు రుచులు", "ಯುಗಾದಿ ಪಚ್ಚಡಿಯ ಆರು ರುಚಿಗಳು")}</h2>
        <ul className="ug-tastes">{tastes.map(([i, taste, what]) => <li key={i}><span aria-hidden="true">{i}</span><strong>{taste}</strong>{what}</li>)}</ul>
        <p className="small muted">{say("Every home has its own way of making it.", "ఒక్కో ఇంట్లో ఒక్కోలా చేస్తారు.", "ಒಂದೊಂದು ಮನೆಯಲ್ಲಿ ಒಂದೊಂದು ರೀತಿ ಮಾಡುತ್ತಾರೆ.")}</p>
      </section>
      {left >= 0 && <FestivalGreeting festival="ugadi" hello={say("Happy Ugadi!", "ఉగాది శుభాకాంక్షలు!", "ಯುಗಾದಿ ಶುಭಾಶಯಗಳು!")}
        line={say("May the new year Plavanga bring health and happiness to your home.", "శ్రీ ప్లవంగ నామ సంవత్సరం మీ ఇంట ఆరోగ్యం, ఆనందం నింపాలి.", "ಶ್ರೀ ಪ್ಲವಂಗ ನಾಮ ಸಂವತ್ಸರ ನಿಮ್ಮ ಮನೆಗೆ ಆರೋಗ್ಯ, ಸಂತೋಷ ತರಲಿ.")} />}
      <FestivalTemples title={say("Temples to visit", "దర్శించదగిన ఆలయాలు", "ದರ್ಶನಕ್ಕೆ ದೇವಾಲಯಗಳು")}
        note={say("Temples may keep different hours on Ugadi. We show festival timings only when the temple announces them.", "ఉగాది రోజు ఆలయాల సమయాలు వేరుగా ఉండవచ్చు. ఆలయం ప్రకటించాకే పండుగ సమయాలు చూపిస్తాం.", "ಯುಗಾದಿಯಂದು ದೇವಾಲಯಗಳ ಸಮಯ ಬೇರೆ ಇರಬಹುದು. ದೇವಾಲಯ ಪ್ರಕಟಿಸಿದ ನಂತರವೇ ಹಬ್ಬದ ಸಮಯ ತೋರಿಸುತ್ತೇವೆ.")} />
      {left >= 0 && <FestivalEvents day={UGADI} name="ugadi" ask={say("Is there a panchanga sravanam, kavi sammelanam or fair in your town? Tell everyone, free.", "మీ ఊర్లో పంచాంగ శ్రవణం, కవి సమ్మేళనం, జాతర ఉన్నాయా? ఊరందరికీ ఉచితంగా తెలియజేయండి.", "ನಿಮ್ಮ ಊರಲ್ಲಿ ಪಂಚಾಂಗ ಶ್ರವಣ, ಕವಿಗೋಷ್ಠಿ, ಜಾತ್ರೆ ಇದೆಯೇ? ಊರಿಗೆಲ್ಲಾ ಉಚಿತವಾಗಿ ತಿಳಿಸಿ.")} />}
    </div>
  );
}
