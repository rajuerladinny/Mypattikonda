import { appCut, appWords } from "../inApp";
import { Link } from "react-router-dom";
import { type StudioInfo, useStudio } from "../components/studio";
import { useLang } from "../i18n";
import { useTitle } from "../util";

/* Our own offer: websites and mobile apps for local shops, clinics, schools and businesses. The contact
   (email and WhatsApp) is one admin setting under Admin → Ads; until it is filled in, this page says the
   details are coming and nothing on the site links here. */


type Say = (en: string, te: string, kn: string) => string;

const OFFERS = [
  ["🏪", "Shop website", "షాపు వెబ్‌సైట్", "ಅಂಗಡಿ ವೆಬ್‌ಸೈಟ್",
    "Your products, prices, timings and location, with a WhatsApp order button.",
    "మీ వస్తువులు, ధరలు, సమయాలు, చిరునామా, వాట్సాప్ ఆర్డర్ బటన్‌తో.",
    "ನಿಮ್ಮ ವಸ್ತುಗಳು, ಬೆಲೆ, ಸಮಯ, ವಿಳಾಸ, ವಾಟ್ಸಾಪ್ ಆರ್ಡರ್ ಬಟನ್ ಜೊತೆ."],
  ["📱", "Mobile app", "మొబైల్ యాప్", "ಮೊಬೈಲ್ ಆಪ್",
    "An Android app on the Play Store, or an app that installs straight from your website.",
    "ప్లే స్టోర్‌లో ఆండ్రాయిడ్ యాప్, లేదా మీ వెబ్‌సైట్ నుంచే ఇన్‌స్టాల్ అయ్యే యాప్.",
    "ಪ್ಲೇ ಸ್ಟೋರ್‌ನಲ್ಲಿ ಆಂಡ್ರಾಯ್ಡ್ ಆಪ್, ಅಥವಾ ನಿಮ್ಮ ವೆಬ್‌ಸೈಟ್‌ನಿಂದಲೇ ಇನ್‌ಸ್ಟಾಲ್ ಆಗುವ ಆಪ್."],
  ["🩺", "Bookings and tokens", "బుకింగ్‌లు, టోకెన్లు", "ಬುಕಿಂಗ್, ಟೋಕನ್",
    appWords("For clinics, tuition centres, salons and function halls: book a slot or a date online.", "For tuition centres, salons and function halls: book a slot or a date online."),
    appCut("క్లినిక్‌లు, ట్యూషన్ సెంటర్లు, సెలూన్లు, ఫంక్షన్ హాళ్లకు: ఆన్‌లైన్‌లో సమయం లేదా తేదీ బుకింగ్.", "క్లినిక్‌లు, "),
    appCut("ಕ್ಲಿನಿಕ್, ಟ್ಯೂಷನ್ ಸೆಂಟರ್, ಸಲೂನ್, ಫಂಕ್ಷನ್ ಹಾಲ್‌ಗಳಿಗೆ: ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಸಮಯ ಅಥವಾ ದಿನಾಂಕ ಬುಕಿಂಗ್.", "ಕ್ಲಿನಿಕ್, ")],
  ["🏫", "School and college sites", "స్కూల్, కాలేజీ సైట్లు", "ಶಾಲೆ, ಕಾಲೇಜು ಸೈಟ್‌ಗಳು",
    "Admissions, notices, results and photo galleries that parents can open on any phone.",
    "అడ్మిషన్లు, ప్రకటనలు, ఫలితాలు, ఫోటోలు: తల్లిదండ్రులు ఏ ఫోన్‌లోనైనా చూడొచ్చు.",
    "ಪ್ರವೇಶ, ಸೂಚನೆ, ಫಲಿತಾಂಶ, ಫೋಟೋಗಳು: ಪೋಷಕರು ಯಾವ ಫೋನ್‌ನಲ್ಲಾದರೂ ನೋಡಬಹುದು."],
  ["🛒", "Online orders", "ఆన్‌లైన్ ఆర్డర్లు", "ಆನ್‌ಲೈನ್ ಆರ್ಡರ್",
    "A simple catalogue with UPI payment, for home delivery or pick-up.",
    "యూపీఐ చెల్లింపుతో సులభమైన కేటలాగ్: హోమ్ డెలివరీ లేదా పికప్.",
    "ಯುಪಿಐ ಪಾವತಿಯೊಂದಿಗೆ ಸರಳ ಕ್ಯಾಟಲಾಗ್: ಮನೆಗೆ ಡೆಲಿವರಿ ಅಥವಾ ಪಿಕಪ್."],
  ["🔎", "Found on Google", "గూగుల్‌లో కనిపించేలా", "ಗೂಗಲ್‌ನಲ್ಲಿ ಕಾಣುವಂತೆ",
    "Set up so people searching on Google and Google Maps find you.",
    "గూగుల్, గూగుల్ మ్యాప్స్‌లో వెతికే వారికి మీరు కనిపించేలా ఏర్పాటు.",
    "ಗೂಗಲ್, ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ಹುಡುಕುವವರಿಗೆ ನೀವು ಕಾಣುವಂತೆ ವ್ಯವಸ್ಥೆ."],
] as const;

// Freelance work for companies and startups anywhere (remote): full-stack and AI projects.
const FREELANCE = [
  ["🧱", "Full-stack web apps", "ఫుల్-స్టాక్ వెబ్ యాప్‌లు", "ಫುಲ್-ಸ್ಟ್ಯಾಕ್ ವೆಬ್ ಆಪ್‌ಗಳು",
    "From idea to launch: React and TypeScript front end, Python (FastAPI) back end, PostgreSQL, logins, admin screens and hosting.",
    "ఆలోచన నుంచి ప్రారంభం వరకు: React, TypeScript ఫ్రంట్ ఎండ్, Python (FastAPI) బ్యాక్ ఎండ్, PostgreSQL, లాగిన్, అడ్మిన్ స్క్రీన్లు, హోస్టింగ్.",
    "ಐಡಿಯಾದಿಂದ ಆರಂಭದವರೆಗೆ: React, TypeScript ಫ್ರಂಟ್ ಎಂಡ್, Python (FastAPI) ಬ್ಯಾಕ್ ಎಂಡ್, PostgreSQL, ಲಾಗಿನ್, ಅಡ್ಮಿನ್ ಸ್ಕ್ರೀನ್, ಹೋಸ್ಟಿಂಗ್."],
  ["🤖", "AI features", "AI ఫీచర్లు", "AI ಫೀಚರ್‌ಗಳು",
    "Chatbots that answer from your own documents, smart search, summaries, translation and reading forms or invoices.",
    "మీ పత్రాల నుంచే జవాబిచ్చే చాట్‌బాట్‌లు, స్మార్ట్ సెర్చ్, సారాంశాలు, అనువాదం, ఫారాలు లేదా బిల్లులు చదవడం.",
    "ನಿಮ್ಮ ದಾಖಲೆಗಳಿಂದಲೇ ಉತ್ತರಿಸುವ ಚಾಟ್‌ಬಾಟ್, ಸ್ಮಾರ್ಟ್ ಸರ್ಚ್, ಸಾರಾಂಶ, ಅನುವಾದ, ಫಾರ್ಮ್ ಅಥವಾ ಬಿಲ್ ಓದುವುದು."],
  ["💬", "WhatsApp and chat bots", "వాట్సాప్, చాట్ బాట్‌లు", "ವಾಟ್ಸಾಪ್, ಚಾಟ್ ಬಾಟ್‌ಗಳು",
    "Automatic replies, orders, bookings and reminders, in English, Telugu or Kannada.",
    "ఆటోమేటిక్ జవాబులు, ఆర్డర్లు, బుకింగ్‌లు, రిమైండర్లు: ఇంగ్లీష్, తెలుగు లేదా కన్నడలో.",
    "ಸ್ವಯಂ ಉತ್ತರ, ಆರ್ಡರ್, ಬುಕಿಂಗ್, ರಿಮೈಂಡರ್: ಇಂಗ್ಲಿಷ್, ತೆಲುಗು ಅಥವಾ ಕನ್ನಡದಲ್ಲಿ."],
  ["⚙️", "Automation and data", "ఆటోమేషన్, డేటా", "ಆಟೋಮೇಷನ್, ಡೇಟಾ",
    "Scheduled imports, reports and dashboards, so your team stops copying numbers by hand.",
    "షెడ్యూల్ చేసిన దిగుమతులు, రిపోర్టులు, డ్యాష్‌బోర్డులు: మీ టీమ్ చేతితో అంకెలు కాపీ చేయాల్సిన పని లేదు.",
    "ನಿಗದಿತ ಆಮದು, ವರದಿ, ಡ್ಯಾಶ್‌ಬೋರ್ಡ್: ನಿಮ್ಮ ತಂಡ ಕೈಯಿಂದ ಸಂಖ್ಯೆ ನಕಲು ಮಾಡುವ ಅಗತ್ಯವಿಲ್ಲ."],
  ["🦀", "Fast code with Rust", "Rust‌తో వేగమైన కోడ్", "Rust ನಿಂದ ವೇಗದ ಕೋಡ್",
    "Rust and WebAssembly for the parts that must be quick, in the browser or on the server.",
    "బ్రౌజర్‌లో లేదా సర్వర్‌లో వేగంగా పనిచేయాల్సిన భాగాలకు Rust, WebAssembly.",
    "ಬ್ರೌಸರ್ ಅಥವಾ ಸರ್ವರ್‌ನಲ್ಲಿ ವೇಗವಾಗಿ ಕೆಲಸ ಮಾಡಬೇಕಾದ ಭಾಗಗಳಿಗೆ Rust, WebAssembly."],
  ["🛠️", "Fix or grow an existing app", "ఉన్న యాప్‌ను సరిచేయడం, పెంచడం", "ಇರುವ ಆಪ್ ಸರಿಪಡಿಸುವುದು, ಬೆಳೆಸುವುದು",
    "Bugs, slow pages, new features, tests and moving to the cloud.",
    "బగ్‌లు, నెమ్మది పేజీలు, కొత్త ఫీచర్లు, టెస్ట్‌లు, క్లౌడ్‌కు మార్చడం.",
    "ಬಗ್, ನಿಧಾನ ಪುಟ, ಹೊಸ ಫೀಚರ್, ಟೆಸ್ಟ್, ಕ್ಲೌಡ್‌ಗೆ ಸ್ಥಳಾಂತರ."],
] as const;

const WHY = [
  ["Telugu and English (and Kannada)", "తెలుగు, ఇంగ్లీష్ (కన్నడ కూడా)", "ಕನ್ನಡ, ಇಂಗ್ಲಿಷ್ (ತೆಲುಗು ಕೂಡ)"],
  ["Quick on cheap phones and slow internet", "తక్కువ ధర ఫోన్లు, నెమ్మది ఇంటర్నెట్‌లోనూ వేగంగా", "ಕಡಿಮೆ ಬೆಲೆಯ ಫೋನ್, ನಿಧಾನ ಇಂಟರ್ನೆಟ್‌ನಲ್ಲೂ ವೇಗ"],
  ["Local people, who answer on WhatsApp", "వాట్సాప్‌లో జవాబిచ్చే స్థానికులం", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಉತ್ತರಿಸುವ ಸ್ಥಳೀಯರು"],
  ["You can change your prices and photos yourself", "ధరలు, ఫోటోలు మీరే మార్చుకోవచ్చు", "ಬೆಲೆ, ಫೋಟೋಗಳನ್ನು ನೀವೇ ಬದಲಾಯಿಸಬಹುದು"],
] as const;

const STEPS = [
  ["Tell us about your business on WhatsApp", "వాట్సాప్‌లో మీ వ్యాపారం గురించి చెప్పండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ನಿಮ್ಮ ವ್ಯಾಪಾರದ ಬಗ್ಗೆ ಹೇಳಿ"],
  ["We send a design and a clear price", "డిజైన్, స్పష్టమైన ధర పంపుతాం", "ವಿನ್ಯಾಸ ಮತ್ತು ಸ್ಪಷ್ಟ ಬೆಲೆ ಕಳುಹಿಸುತ್ತೇವೆ"],
  ["Your site or app goes live, and we keep it running", "మీ సైట్ లేదా యాప్ ప్రారంభం, తర్వాత మేమే చూసుకుంటాం", "ನಿಮ್ಮ ಸೈಟ್ ಅಥವಾ ಆಪ್ ಆರಂಭ, ನಂತರ ನಾವೇ ನೋಡಿಕೊಳ್ಳುತ್ತೇವೆ"],
] as const;

export function Studio() {
  const { lang, pick } = useLang();
  const say: Say = (en, te, kn) => (lang === "kn" ? kn : pick(en, te));
  const q = useStudio();
  useTitle(say("Websites, apps and AI projects", "వెబ్‌సైట్లు, యాప్‌లు, AI ప్రాజెక్టులు", "ವೆಬ್‌ಸೈಟ್, ಆಪ್, AI ಪ್ರಾಜೆಕ್ಟ್‌ಗಳು"));
  const s = q.data;
  const message = "Hi, I saw your ad on Mana Ooru. I would like a website / app for my business.";
  const project = "Hi, I saw your ad on Mana Ooru. I have a full-stack / AI project and would like to discuss it.";

  return (
    <div className="wrap studio">
      <section className="studio-hero">
        <p className="studio-kicker">{s?.name ?? "Websites & apps by Mana Ooru"}</p>
        <h1>{say("Websites, apps and AI projects", "వెబ్‌సైట్లు, యాప్‌లు, AI ప్రాజెక్టులు", "ವೆಬ್‌ಸೈಟ್, ಆಪ್, AI ಪ್ರಾಜೆಕ್ಟ್‌ಗಳು")}</h1>
        <p className="studio-lead">{say(
          appCut("We built this site, used every day by the whole town. We can build one for your shop, clinic, school or business too, and we take freelance full-stack and AI projects for companies anywhere.", " clinic,"),
          appCut("ఊరంతా రోజూ వాడే ఈ సైట్‌ను మేమే తయారు చేశాం. మీ షాపు, క్లినిక్, స్కూల్ లేదా వ్యాపారానికీ తయారు చేస్తాం. ఎక్కడి కంపెనీలకైనా ఫ్రీలాన్స్ ఫుల్-స్టాక్, AI ప్రాజెక్టులు చేస్తాం.", " క్లినిక్,"),
          appCut("ಊರಿನವರೆಲ್ಲ ದಿನವೂ ಬಳಸುವ ಈ ಸೈಟ್ ಅನ್ನು ನಾವೇ ಮಾಡಿದ್ದೇವೆ. ನಿಮ್ಮ ಅಂಗಡಿ, ಕ್ಲಿನಿಕ್, ಶಾಲೆ ಅಥವಾ ವ್ಯಾಪಾರಕ್ಕೂ ಮಾಡಿಕೊಡುತ್ತೇವೆ. ಎಲ್ಲಿಯ ಕಂಪನಿಗಳಿಗೂ ಫ್ರೀಲ್ಯಾನ್ಸ್ ಫುಲ್-ಸ್ಟ್ಯಾಕ್, AI ಪ್ರಾಜೆಕ್ಟ್ ಮಾಡುತ್ತೇವೆ.", " ಕ್ಲಿನಿಕ್,"))}</p>
        <Contact s={s} say={say} message={message} />
      </section>

      <h2>{say("For shops and local businesses", "షాపులు, స్థానిక వ్యాపారాలకు", "ಅಂಗಡಿ, ಸ್ಥಳೀಯ ವ್ಯಾಪಾರಗಳಿಗೆ")}</h2>
      <ul className="studio-grid">
        {OFFERS.map(([icon, en, te, kn, den, dte, dkn]) => (
          <li key={en}><span aria-hidden="true" className="studio-icon">{icon}</span>
            <h3>{say(en, te, kn)}</h3><p>{say(den, dte, dkn)}</p></li>))}
      </ul>

      <section className="studio-freelance" id="freelance">
        <p className="studio-kicker">{say("Freelance · remote · India and abroad", "ఫ్రీలాన్స్ · రిమోట్ · భారత్, విదేశాలు", "ಫ್ರೀಲ್ಯಾನ್ಸ್ · ರಿಮೋಟ್ · ಭಾರತ, ವಿದೇಶ")}</p>
        <h2>{say("Full-stack and AI projects for companies", "కంపెనీల కోసం ఫుల్-స్టాక్, AI ప్రాజెక్టులు", "ಕಂಪನಿಗಳಿಗೆ ಫುಲ್-ಸ್ಟ್ಯಾಕ್, AI ಪ್ರಾಜೆಕ್ಟ್‌ಗಳು")}</h2>
        <ul className="studio-grid">
          {FREELANCE.map(([icon, en, te, kn, den, dte, dkn]) => (
            <li key={en}><span aria-hidden="true" className="studio-icon">{icon}</span>
              <h3>{say(en, te, kn)}</h3><p>{say(den, dte, dkn)}</p></li>))}
        </ul>
        <p className="studio-proof">🧪 {say("This site is our sample: React, TypeScript, FastAPI, PostgreSQL and Rust/WebAssembly, in three languages, with automatic tests on every change.",
          "ఈ సైటే మా నమూనా: React, TypeScript, FastAPI, PostgreSQL, Rust/WebAssembly, మూడు భాషల్లో, ప్రతి మార్పుకూ ఆటోమేటిక్ టెస్ట్‌లతో.",
          "ಈ ಸೈಟೇ ನಮ್ಮ ಮಾದರಿ: React, TypeScript, FastAPI, PostgreSQL, Rust/WebAssembly, ಮೂರು ಭಾಷೆಗಳಲ್ಲಿ, ಪ್ರತಿ ಬದಲಾವಣೆಗೂ ಸ್ವಯಂ ಟೆಸ್ಟ್‌ಗಳೊಂದಿಗೆ.")}</p>
        <p>{say("Fixed price per project, or monthly / hourly for ongoing work. Tell us about the project and we reply with a plan and a quote.",
          "ప్రాజెక్టుకు స్థిర ధర, లేదా కొనసాగే పనికి నెలవారీ / గంటల లెక్కన. ప్రాజెక్టు గురించి చెప్పండి, ప్లాన్, కొటేషన్‌తో జవాబిస్తాం.",
          "ಪ್ರಾಜೆಕ್ಟ್‌ಗೆ ನಿಗದಿತ ಬೆಲೆ, ಅಥವಾ ಮುಂದುವರಿಯುವ ಕೆಲಸಕ್ಕೆ ತಿಂಗಳು / ಗಂಟೆ ಲೆಕ್ಕ. ಪ್ರಾಜೆಕ್ಟ್ ಬಗ್ಗೆ ಹೇಳಿ, ಯೋಜನೆ ಮತ್ತು ಕೊಟೇಶನ್ ಕಳುಹಿಸುತ್ತೇವೆ.")}</p>
        <Contact s={s} say={say} message={project} />
      </section>

      <div className="studio-two">
        <section>
          <h2>{say("Why us", "మేమే ఎందుకు", "ನಾವೇ ಏಕೆ")}</h2>
          <ul className="studio-ticks">{WHY.map(([en, te, kn]) => <li key={en}>✅ {say(en, te, kn)}</li>)}</ul>
        </section>
        <section>
          <h2>{say("How it works", "ఎలా జరుగుతుంది", "ಹೇಗೆ ನಡೆಯುತ್ತದೆ")}</h2>
          <ol className="studio-steps">{STEPS.map(([en, te, kn]) => <li key={en}>{say(en, te, kn)}</li>)}</ol>
        </section>
      </div>

      <section className="studio-price">
        <h2>💬 {say("Price", "ధర", "ಬೆಲೆ")}</h2>
        <p>{say("Price on request: every business needs something different. Tell us what you need and we send a clear price before any work starts.",
          "అడిగితే ధర చెబుతాం: ప్రతి వ్యాపారానికీ అవసరం వేరు. మీకేం కావాలో చెప్పండి, పని మొదలుపెట్టే ముందే స్పష్టమైన ధర పంపుతాం.",
          "ಕೇಳಿದರೆ ಬೆಲೆ ತಿಳಿಸುತ್ತೇವೆ: ಪ್ರತಿ ವ್ಯಾಪಾರದ ಅಗತ್ಯ ಬೇರೆ. ನಿಮಗೇನು ಬೇಕು ಎಂದು ಹೇಳಿ, ಕೆಲಸ ಶುರುವಾಗುವ ಮೊದಲೇ ಸ್ಪಷ್ಟ ಬೆಲೆ ಕಳುಹಿಸುತ್ತೇವೆ.")}</p>
        <Contact s={s} say={say} message={message} />
        <p className="small muted">{say("Only want your shop listed on this site? That is free:", "ఈ సైట్‌లో మీ షాపు చేర్చాలంటే ఉచితం:", "ಈ ಸೈಟ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಅಂಗಡಿ ಸೇರಿಸಲು ಉಚಿತ:")}{" "}
          <Link to="/list-your-shop">{say("list your shop", "మీ షాపు చేర్చండి", "ಅಂಗಡಿ ಸೇರಿಸಿ")}</Link></p>
      </section>
    </div>
  );
}

function Contact({ s, say, message }: { s: StudioInfo | undefined; say: Say; message: string }) {
  if (!s) return null;
  if (!s.ready) return <p className="studio-soon">⏳ {say("Contact details are being added. Please check back soon.", "సంప్రదింపు వివరాలు త్వరలో చేరుస్తాం.", "ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಶೀಘ್ರದಲ್ಲೇ ಸೇರಿಸುತ್ತೇವೆ.")}</p>;
  return (
    <div className="btn-row">
      {s.wa && <a className="btn btn-whatsapp" href={`https://wa.me/${s.wa}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
        WhatsApp {s.whatsapp}</a>}
      {s.email && <a className="btn btn-quiet" href={`mailto:${s.email}?subject=${encodeURIComponent("Website / app enquiry")}&body=${encodeURIComponent(message)}`}>✉️ {s.email}</a>}
    </div>);
}
