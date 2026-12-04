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
    "For clinics, tuition centres, salons and function halls: book a slot or a date online.",
    "క్లినిక్‌లు, ట్యూషన్ సెంటర్లు, సెలూన్లు, ఫంక్షన్ హాళ్లకు: ఆన్‌లైన్‌లో సమయం లేదా తేదీ బుకింగ్.",
    "ಕ್ಲಿನಿಕ್, ಟ್ಯೂಷನ್ ಸೆಂಟರ್, ಸಲೂನ್, ಫಂಕ್ಷನ್ ಹಾಲ್‌ಗಳಿಗೆ: ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಸಮಯ ಅಥವಾ ದಿನಾಂಕ ಬುಕಿಂಗ್."],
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
  useTitle(say("A website or app for your shop", "మీ షాపుకు వెబ్‌సైట్ లేదా యాప్", "ನಿಮ್ಮ ಅಂಗಡಿಗೆ ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಆಪ್"));
  const s = q.data;
  const message = "Hi, I saw your ad on Mana Ooru. I would like a website / app for my business.";

  return (
    <div className="wrap studio">
      <section className="studio-hero">
        <p className="studio-kicker">{s?.name ?? "Websites & apps by Mana Ooru"}</p>
        <h1>{say("A website or app for your shop", "మీ షాపుకు వెబ్‌సైట్ లేదా యాప్", "ನಿಮ್ಮ ಅಂಗಡಿಗೆ ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಆಪ್")}</h1>
        <p className="studio-lead">{say(
          "We built this site, used every day by the whole town. We can build one for your shop, clinic, school or business too.",
          "ఊరంతా రోజూ వాడే ఈ సైట్‌ను మేమే తయారు చేశాం. మీ షాపు, క్లినిక్, స్కూల్ లేదా వ్యాపారానికీ తయారు చేస్తాం.",
          "ಊರಿನವರೆಲ್ಲ ದಿನವೂ ಬಳಸುವ ಈ ಸೈಟ್ ಅನ್ನು ನಾವೇ ಮಾಡಿದ್ದೇವೆ. ನಿಮ್ಮ ಅಂಗಡಿ, ಕ್ಲಿನಿಕ್, ಶಾಲೆ ಅಥವಾ ವ್ಯಾಪಾರಕ್ಕೂ ಮಾಡಿಕೊಡುತ್ತೇವೆ.")}</p>
        <Contact s={s} say={say} message={message} />
      </section>

      <h2>{say("What we make", "మేము చేసేవి", "ನಾವು ಮಾಡುವುದು")}</h2>
      <ul className="studio-grid">
        {OFFERS.map(([icon, en, te, kn, den, dte, dkn]) => (
          <li key={en}><span aria-hidden="true" className="studio-icon">{icon}</span>
            <h3>{say(en, te, kn)}</h3><p>{say(den, dte, dkn)}</p></li>))}
      </ul>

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
