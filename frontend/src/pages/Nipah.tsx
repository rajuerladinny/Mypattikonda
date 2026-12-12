import { Link } from "react-router-dom";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { NewsBlock } from "./TechHub";

type Line = [icon: string, en: string, te: string];

/** Precautions from WHO guidance on Nipah and the state health advisories. */
const DO: Line[] = [
  ["🥥", "Don't drink raw toddy (kallu) or neera straight from palm trees. Bats drink from the open pots and can leave the virus in it.",
    "తాటి, ఈత చెట్ల నుండి నేరుగా తీసిన పచ్చి కల్లు, నీరా తాగకండి. తెరిచిన కుండల్లో గబ్బిలాలు తాగి, వైరస్‌ను వదిలే ప్రమాదం ఉంది."],
  ["🍎", "Don't eat fruit that is bitten, scratched or fallen on the ground. Wash all fruit well, and peel it where you can.",
    "కొరికిన, గీతలు ఉన్న, కింద పడిన పండ్లు తినకండి. పండ్లను బాగా కడగండి, వీలైతే తొక్క తీసి తినండి."],
  ["🦇", "Keep away from bats and sick pigs. Don't touch dead animals, and don't use water from open wells where bats live.",
    "గబ్బిలాలు, జబ్బుపడిన పందులకు దూరంగా ఉండండి. చనిపోయిన జంతువులను ముట్టుకోకండి. గబ్బిలాలు ఉండే బావుల నీరు వాడకండి."],
  ["🧼", "Wash your hands with soap and water often, especially before eating and after caring for someone who is ill.",
    "సబ్బుతో తరచూ చేతులు కడుక్కోండి, ముఖ్యంగా తినే ముందు, అనారోగ్యంతో ఉన్నవారిని చూసుకున్న తర్వాత."],
  ["😷", "If someone at home has fever with confusion: keep close contact to a minimum, wear a mask and gloves, don't share plates, cups, towels or the bed, and wash hands after.",
    "ఇంట్లో ఎవరికైనా జ్వరంతో పాటు అయోమయం ఉంటే: దగ్గరి సంపర్కం తగ్గించండి, మాస్క్, గ్లౌజులు వాడండి, పళ్లెం, గ్లాసు, టవల్, మంచం పంచుకోకండి, తర్వాత చేతులు కడుక్కోండి."],
  ["🏥", "Don't crowd hospitals to visit patients. Follow what the health department and ASHA workers tell you.",
    "రోగులను చూడటానికి ఆసుపత్రుల్లో గుంపులుగా వెళ్లకండి. ఆరోగ్య శాఖ, ఆశా కార్యకర్తలు చెప్పినట్లు పాటించండి."],
  ["📵", "Don't forward rumours. No home remedy or herbal drink cures Nipah. Trust only government and doctors' advice.",
    "పుకార్లు ఫార్వర్డ్ చేయకండి. ఏ ఇంటి వైద్యం, కషాయం నిపాను నయం చేయదు. ప్రభుత్వం, వైద్యుల సలహానే నమ్మండి."],
];

const SIGNS: Line[] = [
  ["🤒", "Fever and headache", "జ్వరం, తలనొప్పి"],
  ["💪", "Body pain, vomiting", "ఒళ్లు నొప్పులు, వాంతులు"],
  ["😮‍💨", "Cough, sore throat, difficulty breathing", "దగ్గు, గొంతు నొప్పి, ఊపిరి ఆడకపోవడం"],
  ["😵", "Dizziness, drowsiness, confusion", "తల తిరగడం, మగత, అయోమయం"],
  ["⚡", "Fits (seizures), unconsciousness", "ఫిట్స్ (మూర్ఛ), స్పృహ కోల్పోవడం"],
];

export function Nipah() {
  const { pick } = useLang();
  useTitle(pick("Nipah virus: precautions and symptoms", "నిపా వైరస్: జాగ్రత్తలు, లక్షణాలు"));
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Nipah virus", "నిపా వైరస్")}</nav>
      <section className="tech-hero">
        <span aria-hidden="true" className="tech-hero-orb" />
        <p className="tech-eyebrow">🩺 {pick("Health alert", "ఆరోగ్య హెచ్చరిక")}</p>
        <h1>{pick("Nipah virus: how to stay safe", "నిపా వైరస్: సురక్షితంగా ఎలా ఉండాలి")}</h1>
        <p className="tech-lead">{pick(
          "In December 2026 Telangana reported deaths from Nipah, and Andhra Pradesh put its hospitals and health staff on alert. Nipah spreads from bats and pigs to people, and then between people through close contact with a sick person. Simple precautions protect your family.",
          "2026 డిసెంబర్‌లో తెలంగాణలో నిపా మరణాలు నమోదయ్యాయి, ఆంధ్రప్రదేశ్ ఆసుపత్రులను, ఆరోగ్య సిబ్బందిని అప్రమత్తం చేసింది. నిపా గబ్బిలాలు, పందుల నుండి మనుషులకు, తర్వాత రోగికి దగ్గరగా ఉండటం వల్ల మనిషి నుండి మనిషికి వ్యాపిస్తుంది. చిన్న జాగ్రత్తలతో మీ కుటుంబాన్ని కాపాడుకోవచ్చు.")}</p>
        <div className="tech-jump">
          <a href="#nipah-do">🛡️ {pick("Precautions", "జాగ్రత్తలు")}</a>
          <a href="#nipah-signs">🤒 {pick("Symptoms", "లక్షణాలు")}</a>
          <a href="#nipah-help">🚑 {pick("When to go to hospital", "ఎప్పుడు ఆసుపత్రికి")}</a>
          <ShareButton path="/nipah"
            text={pick("Nipah virus: precautions to keep your family safe, and the symptoms to watch for:", "నిపా వైరస్: మీ కుటుంబాన్ని కాపాడే జాగ్రత్తలు, గమనించాల్సిన లక్షణాలు:")} />
        </div>
      </section>

      <section className="tech-block" aria-labelledby="nipah-do">
        <div className="tech-block-head"><h2 id="nipah-do">🛡️ {pick("Precautions", "జాగ్రత్తలు")}</h2></div>
        <ul className="nipah-list">
          {DO.map(([icon, en, te]) => <li key={icon}><span aria-hidden="true">{icon}</span><span>{pick(en, te)}</span></li>)}
        </ul>
      </section>

      <section className="tech-block" aria-labelledby="nipah-signs">
        <div className="tech-block-head"><h2 id="nipah-signs">🤒 {pick("Symptoms", "లక్షణాలు")}</h2></div>
        <p className="agri-note">{pick("Symptoms usually start 4 to 14 days after catching the virus (rarely, up to 45 days). It can begin like an ordinary fever and become serious quickly.",
          "వైరస్ సోకిన 4 నుండి 14 రోజుల్లో లక్షణాలు మొదలవుతాయి (అరుదుగా 45 రోజుల వరకు). మామూలు జ్వరంలా మొదలై త్వరగా తీవ్రం కావచ్చు.")}</p>
        <ul className="nipah-signs">
          {SIGNS.map(([icon, en, te]) => <li key={icon}><span aria-hidden="true">{icon}</span>{pick(en, te)}</li>)}
        </ul>
      </section>

      <section className="tech-block" aria-labelledby="nipah-help">
        <div className="tech-block-head"><h2 id="nipah-help">🚑 {pick("When to go to hospital", "ఎప్పుడు ఆసుపత్రికి వెళ్లాలి")}</h2></div>
        <div className="nipah-help">
          <p>{pick("Fever with headache, confusion, fits or difficulty breathing, especially after contact with a Nipah patient or a visit to an affected area: go to the nearest government hospital straight away. Wear a mask on the way and tell the doctor about the contact or travel.",
            "జ్వరంతో పాటు తలనొప్పి, అయోమయం, ఫిట్స్ లేదా ఊపిరి ఇబ్బంది ఉంటే, ముఖ్యంగా నిపా రోగిని కలిసిన తర్వాత లేదా ప్రభావిత ప్రాంతానికి వెళ్లొచ్చిన తర్వాత: వెంటనే దగ్గరి ప్రభుత్వ ఆసుపత్రికి వెళ్లండి. దారిలో మాస్క్ పెట్టుకోండి, ఎవరిని కలిశారో, ఎక్కడికి వెళ్లారో డాక్టర్‌కు చెప్పండి.")}</p>
          <p>{pick("There is no approved vaccine or specific medicine for Nipah yet. Early care in hospital gives the best chance, so don't wait and don't treat it at home.",
            "నిపాకు ఇంకా ఆమోదించిన టీకా గానీ, ప్రత్యేక మందు గానీ లేదు. త్వరగా ఆసుపత్రిలో చికిత్స పొందితేనే మంచి అవకాశం; ఆలస్యం చేయకండి, ఇంట్లో వైద్యం చేయకండి.")}</p>
          <div className="nipah-call">
            <a className="btn" href="tel:108">🚑 {pick("Call 108 ambulance", "108 అంబులెన్స్‌కు కాల్")}</a>
            <Link className="btn btn-quiet" to="/emergency">🆘 {pick("Emergency numbers", "అత్యవసర నంబర్లు")}</Link>
            <Link className="btn btn-quiet" to="/doctors">🩺 {pick("Doctors and hospitals", "డాక్టర్లు, ఆసుపత్రులు")}</Link>
          </div>
        </div>
      </section>

      <NewsBlock section="health" title={pick("Latest Nipah news", "తాజా నిపా వార్తలు")} more={pick("All health alerts", "అన్ని ఆరోగ్య హెచ్చరికలు")} />

      <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{pick(
        "Based on World Health Organization guidance on Nipah and the Telangana and Andhra Pradesh health advisories. General information, not medical advice: for anything about your health, see a doctor.",
        "నిపాపై ప్రపంచ ఆరోగ్య సంస్థ మార్గదర్శకాలు, తెలంగాణ, ఆంధ్రప్రదేశ్ ఆరోగ్య శాఖ సూచనల ఆధారంగా. ఇది సాధారణ సమాచారం, వైద్య సలహా కాదు: మీ ఆరోగ్యం గురించి డాక్టర్‌ను సంప్రదించండి.")}</p>
    </div>
  );
}
