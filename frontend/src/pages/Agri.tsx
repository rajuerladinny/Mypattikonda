import { Link } from "react-router-dom";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { Cards, NewsBlock, type Res } from "./TechHub";

/** A card that informs but doesn't link anywhere. */
interface Info { icon: string; en: string; te: string; enText: string; teText: string }

/** What's changing in farming. Descriptions only: no numbers we can't stand behind. */
const TRENDS: Info[] = [
  { icon: "🌿", en: "Natural farming", te: "ప్రకృతి వ్యవసాయం",
    enText: "Growing without chemical fertilisers and pesticides, using inputs made on the farm from cow dung, cow urine and plants. Andhra Pradesh runs one of India's biggest natural farming programmes (APCNF).",
    teText: "రసాయన ఎరువులు, పురుగుమందులు లేకుండా, ఆవు పేడ, మూత్రం, మొక్కలతో పొలంలోనే తయారుచేసే ద్రావణాలతో సాగు. ఆంధ్రప్రదేశ్ దేశంలోనే పెద్ద ప్రకృతి వ్యవసాయ కార్యక్రమాల్లో ఒకటి (APCNF) నడుపుతోంది." },
  { icon: "🚁", en: "Drones in the field", te: "పొలంలో డ్రోన్లు",
    enText: "Drones spray crops in minutes instead of hours. Trained drone pilots are needed in every mandal, a new job for young people.",
    teText: "గంటల పనిని డ్రోన్లు నిమిషాల్లో పిచికారీ చేస్తాయి. ప్రతి మండలంలో శిక్షణ పొందిన డ్రోన్ పైలట్లు కావాలి: యువతకు కొత్త ఉద్యోగం." },
  { icon: "💧", en: "Drip and solar pumps", te: "డ్రిప్, సోలార్ పంపులు",
    enText: "Drip irrigation saves water and fertiliser. Solar pumps cut the power bill. Both have government subsidies (APMIP, PM-KUSUM).",
    teText: "డ్రిప్ నీరు, ఎరువు ఆదా చేస్తుంది. సోలార్ పంపులు కరెంటు ఖర్చు తగ్గిస్తాయి. రెండింటికీ ప్రభుత్వ సబ్సిడీ ఉంది (APMIP, PM-KUSUM)." },
  { icon: "🌾", en: "Millets are back", te: "చిరుధాన్యాలు మళ్లీ",
    enText: "Korralu, sajjalu, ragi and jonnalu need little water and sell well as healthy food in cities.",
    teText: "కొర్రలు, సజ్జలు, రాగులు, జొన్నలకు తక్కువ నీరు చాలు. నగరాల్లో ఆరోగ్య ఆహారంగా బాగా అమ్ముడవుతాయి." },
  { icon: "📱", en: "Selling direct", te: "నేరుగా అమ్మకం",
    enText: "Farmers sell to buyers in other towns on e-NAM, and to families through WhatsApp and Instagram, keeping more of the price.",
    teText: "e-NAM ద్వారా ఇతర ఊళ్ల కొనుగోలుదారులకు, వాట్సాప్, ఇన్‌స్టాగ్రామ్ ద్వారా నేరుగా కుటుంబాలకు అమ్మి, ఎక్కువ ధర పొందుతున్నారు." },
  { icon: "🫙", en: "Value addition", te: "విలువ జోడింపు",
    enText: "When tomato or chilli prices crash, turning them into pickle, powder or dried products can save the season.",
    teText: "టమాటా, మిరప ధరలు పడిపోయినప్పుడు, పచ్చడి, పొడి, ఎండబెట్టిన ఉత్పత్తులుగా మార్చితే సీజన్ నిలబడుతుంది." },
];

/** The common natural-farming inputs. Ingredients only: amounts and timing differ by crop, so we send people to trained staff. */
const INPUTS: Info[] = [
  { icon: "🌱", en: "Beejamrutham (seed treatment)", te: "బీజామృతం (విత్తన శుద్ధి)",
    enText: "Cow dung, cow urine, lime, a handful of soil from the field, and water. Seeds are coated with it before sowing to protect them from soil diseases.",
    teText: "ఆవు పేడ, ఆవు మూత్రం, సున్నం, పొలం మట్టి గుప్పెడు, నీరు. విత్తే ముందు విత్తనాలకు పట్టించి, నేల తెగుళ్ల నుండి కాపాడతారు." },
  { icon: "🪣", en: "Jeevamrutham (liquid)", te: "జీవామృతం (ద్రావణం)",
    enText: "Cow dung, cow urine, jaggery, pulse flour, a handful of soil and water, left to ferment for a few days. It feeds the soil's microbes, given with irrigation water or sprayed.",
    teText: "ఆవు పేడ, ఆవు మూత్రం, బెల్లం, పప్పు పిండి, గుప్పెడు మట్టి, నీరు కలిపి కొన్ని రోజులు పులియబెడతారు. నేలలోని సూక్ష్మజీవులకు ఆహారం; నీటితో పారిస్తారు లేదా పిచికారీ చేస్తారు." },
  { icon: "🟤", en: "Ghanajeevamrutham (solid)", te: "ఘనజీవామృతం (ఘన రూపం)",
    enText: "The dry form: cow dung mixed with the same ingredients, dried in the shade and kept. Spread on the field before sowing.",
    teText: "ఎండు రూపం: అవే పదార్థాలతో పేడను కలిపి, నీడలో ఆరబెట్టి నిల్వ చేస్తారు. విత్తే ముందు పొలంలో చల్లుతారు." },
  { icon: "🍃", en: "Neemastram (pest spray)", te: "నీమాస్త్రం (పురుగుల నివారణ)",
    enText: "Crushed neem leaves soaked in cow urine and cow dung with water. Sprayed to keep away sucking pests and small caterpillars.",
    teText: "దంచిన వేప ఆకులను ఆవు మూత్రం, పేడ, నీటిలో నానబెడతారు. రసం పీల్చే పురుగులు, చిన్న గొంగళి పురుగుల నివారణకు పిచికారీ." },
  { icon: "🍂", en: "Mulching and mixed crops", te: "ఆచ్ఛాదన, మిశ్రమ పంటలు",
    enText: "Keep the soil covered with crop waste or a cover crop, and grow several crops together. The soil stays wet longer and pests spread less.",
    teText: "పంట వ్యర్థాలతో లేదా కవర్ పంటతో నేలను కప్పి ఉంచండి, ఒకేసారి పలు పంటలు వేయండి. నేల ఎక్కువ కాలం తడిగా ఉంటుంది, పురుగులు తక్కువ వ్యాపిస్తాయి." },
];

/** Small agri businesses a young person can learn and start. Each says where to learn. */
const IDEAS: Info[] = [
  { icon: "🍄", en: "Mushroom growing", te: "పుట్టగొడుగుల పెంపకం",
    enText: "Oyster mushrooms grow on paddy straw in a clean, shaded room: no farmland needed. Short training at the KVK.",
    teText: "శుభ్రమైన, నీడ గదిలో వరి గడ్డిపై ఆయిస్టర్ పుట్టగొడుగులు పెరుగుతాయి: పొలం అవసరం లేదు. KVKలో చిన్న శిక్షణ." },
  { icon: "🪱", en: "Vermicompost", te: "వర్మీకంపోస్ట్",
    enText: "Earthworms turn dung and crop waste into compost that natural and organic farmers buy. Needs a shed, beds and steady waste.",
    teText: "వానపాములు పేడ, పంట వ్యర్థాలను సేంద్రియ ఎరువుగా మారుస్తాయి; ప్రకృతి, సేంద్రియ రైతులు కొంటారు. షెడ్డు, బెడ్లు, నిరంతర వ్యర్థాలు కావాలి." },
  { icon: "🌱", en: "Seedling nursery", te: "నారు నర్సరీ",
    enText: "Raise tomato, chilli and vegetable seedlings in trays under a shade net and sell them to farmers at sowing time.",
    teText: "షేడ్ నెట్ కింద ట్రేలలో టమాటా, మిరప, కూరగాయల నారు పెంచి, నాట్ల సమయంలో రైతులకు అమ్మండి." },
  { icon: "🐝", en: "Beekeeping", te: "తేనెటీగల పెంపకం",
    enText: "Bee boxes give honey and help nearby crops set more fruit. The National Bee Board supports training.",
    teText: "తేనెటీగ పెట్టెలతో తేనె వస్తుంది, చుట్టుపక్కల పంటలకు పరాగసంపర్కం పెరుగుతుంది. జాతీయ తేనెటీగ బోర్డు శిక్షణకు సహాయం చేస్తుంది." },
  { icon: "🚁", en: "Drone pilot", te: "డ్రోన్ పైలట్",
    enText: "Spray crops for farmers on hire. You need a remote pilot certificate from a DGCA-approved training school.",
    teText: "అద్దెకు రైతుల పంటలకు పిచికారీ చేయండి. DGCA అనుమతి ఉన్న శిక్షణ కేంద్రం నుండి రిమోట్ పైలట్ సర్టిఫికెట్ కావాలి." },
  { icon: "🫙", en: "Pickles, powders, millet snacks", te: "పచ్చళ్లు, పొడులు, చిరుధాన్య తినుబండారాలు",
    enText: "Make and pack food from local crops. You need FSSAI food registration before you sell.",
    teText: "స్థానిక పంటలతో ఆహారం తయారుచేసి ప్యాక్ చేయండి. అమ్మే ముందు FSSAI ఆహార రిజిస్ట్రేషన్ తప్పనిసరి." },
];

function learnAt(state: string | null | undefined): Res[] {
  const list: Res[] = [
    { name: "Krishi Vigyan Kendra (KVK)", url: "https://kvk.icar.gov.in", icon: "🏫", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Every district has a KVK: free and low-cost hands-on training in farming, mushrooms, beekeeping, dairy and more. Find yours here.",
      te: "ప్రతి జిల్లాలో KVK ఉంది: వ్యవసాయం, పుట్టగొడుగులు, తేనెటీగలు, పాడి వంటి వాటిలో ఉచిత, తక్కువ ఖర్చు ప్రాక్టికల్ శిక్షణ. మీ దగ్గరిది ఇక్కడ చూడండి." },
    { name: "Agri-Clinics & Agri-Business Centres", url: "https://www.agriclinics.net", icon: "🧑‍🌾", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Free business training for agriculture graduates and diploma holders, with help to get a bank loan for your own agri business. Run by MANAGE.",
      te: "వ్యవసాయ డిగ్రీ, డిప్లొమా వారికి ఉచిత వ్యాపార శిక్షణ, సొంత వ్యవసాయ వ్యాపారానికి బ్యాంకు రుణం పొందడంలో సహాయం. MANAGE నిర్వహిస్తుంది." },
    { name: "Agriculture Skill Council of India", url: "https://asci-india.com", icon: "🎓",
      en: "Short certified courses for farm jobs: drone operator, mushroom grower, organic grower, beekeeper and more.",
      te: "వ్యవసాయ ఉద్యోగాలకు చిన్న సర్టిఫైడ్ కోర్సులు: డ్రోన్ ఆపరేటర్, పుట్టగొడుగుల పెంపకం, సేంద్రియ సాగు, తేనెటీగల పెంపకం." },
    { name: "Kisan Call Centre · 1800-180-1551", url: "tel:18001801551", icon: "📞", tag: ["Free call", "ఉచిత కాల్"],
      en: "Ask farming questions in Telugu and other languages. Free from any phone.",
      te: "వ్యవసాయ సందేహాలు తెలుగులో అడగండి. ఏ ఫోన్ నుండైనా ఉచితం." },
  ];
  if (state === "Andhra Pradesh")
    list.splice(1, 0,
      { name: "APCNF · Natural farming", url: "https://apcnf.in", icon: "🌿", tag: ["Andhra Pradesh", "ఆంధ్రప్రదేశ్"],
        en: "Andhra Pradesh Community-managed Natural Farming, run by Rythu Sadhikara Samstha. Trained farmers in villages teach natural farming to others.",
        te: "రైతు సాధికార సంస్థ నిర్వహించే ఏపీ సామాజిక ప్రకృతి వ్యవసాయం. గ్రామాల్లో శిక్షణ పొందిన రైతులే ఇతరులకు నేర్పుతారు." },
      { name: "ANGRAU", url: "https://angrau.ac.in", icon: "🏛️", tag: ["Andhra Pradesh", "ఆంధ్రప్రదేశ్"],
        en: "Acharya N.G. Ranga Agricultural University: degrees, diplomas and crop advice for Andhra Pradesh.",
        te: "ఆచార్య ఎన్.జి. రంగా వ్యవసాయ విశ్వవిద్యాలయం: ఏపీకి డిగ్రీలు, డిప్లొమాలు, పంట సలహాలు." });
  if (state === "Karnataka")
    list.splice(1, 0, { name: "UAS Bangalore", url: "https://uasbangalore.edu.in", icon: "🏛️", tag: ["Karnataka", "కర్ణాటక"],
      en: "University of Agricultural Sciences, Bangalore: degrees, training and crop advice for Karnataka.",
      te: "బెంగళూరు వ్యవసాయ విశ్వవిద్యాలయం: కర్ణాటకకు డిగ్రీలు, శిక్షణ, పంట సలహాలు." });
  return list;
}

function schemes(state: string | null | undefined): Res[] {
  const list: Res[] = [
    { name: "PM-KISAN", url: "https://pmkisan.gov.in", icon: "💰", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Income support paid straight to farmers' bank accounts. Check your status and eKYC here.",
      te: "రైతుల బ్యాంకు ఖాతాల్లోకి నేరుగా ఆదాయ సహాయం. మీ స్టేటస్, eKYC ఇక్కడ చూడండి." },
    { name: "PM Fasal Bima Yojana", url: "https://pmfby.gov.in", icon: "🛡️", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Crop insurance against drought, floods and pests.", te: "కరువు, వరదలు, పురుగుల నుండి పంట బీమా." },
    { name: "PGS-India organic certification", url: "https://pgsindia-ncof.gov.in", icon: "✅", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Low-cost group certification for organic produce sold in India. Farmers in a group check each other's farms. Also runs PKVY, the organic cluster scheme.",
      te: "దేశంలో అమ్మే సేంద్రియ ఉత్పత్తులకు తక్కువ ఖర్చు గ్రూప్ సర్టిఫికేషన్. గ్రూప్‌లోని రైతులే ఒకరి పొలం ఒకరు తనిఖీ చేస్తారు. PKVY సేంద్రియ క్లస్టర్ పథకం కూడా ఇక్కడే." },
    { name: "Soil Health Card", url: "https://soilhealth.dac.gov.in", icon: "🧪", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Get your soil tested and see what it needs, before you buy fertiliser.", te: "ఎరువు కొనే ముందు భూసార పరీక్ష చేయించి, నేలకు ఏం కావాలో తెలుసుకోండి." },
    { name: "e-NAM", url: "https://enam.gov.in", icon: "🏪", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "The national online market: sell to traders in other markets.", te: "జాతీయ ఆన్‌లైన్ మార్కెట్: ఇతర మార్కెట్ల వ్యాపారులకు అమ్మండి." },
    { name: "PM-KUSUM", url: "https://pmkusum.mnre.gov.in", icon: "☀️", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Subsidy for solar water pumps on farms.", te: "పొలాల్లో సోలార్ నీటి పంపులకు సబ్సిడీ." },
    { name: "Agriculture Infrastructure Fund", url: "https://agriinfra.dac.gov.in", icon: "🏗️", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Loans with interest help for cold storage, warehouses, sorting and processing units.", te: "కోల్డ్ స్టోరేజ్, గోదాములు, గ్రేడింగ్, ప్రాసెసింగ్ యూనిట్లకు వడ్డీ రాయితీతో రుణాలు." },
  ];
  if (state === "Andhra Pradesh")
    list.splice(4, 0, { name: "APMIP · Drip and sprinklers", url: "https://apmip.ap.gov.in", icon: "💧", tag: ["Andhra Pradesh", "ఆంధ్రప్రదేశ్"],
      en: "Andhra Pradesh Micro Irrigation Project: subsidy for drip and sprinkler systems.", te: "ఏపీ సూక్ష్మ నీటిపారుదల ప్రాజెక్టు: డ్రిప్, స్ప్రింక్లర్లకు సబ్సిడీ." });
  return list;
}

function InfoCards({ items }: { items: Info[] }) {
  const { pick } = useLang();
  return (
    <ul className="tech-cards">
      {items.map((r) => (
        <li key={r.en}>
          <div className="tech-card agri-static">
            <span aria-hidden="true" className="tech-card-icon">{r.icon}</span>
            <span className="min-w-0">
              <strong>{pick(r.en, r.te)}</strong>
              <span className="tech-card-text">{pick(r.enText, r.teText)}</span>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Agri() {
  const { pick } = useLang();
  const { town } = useOoru();
  useTitle(pick("Modern farming: natural farming, agri business, training", "ఆధునిక వ్యవసాయం: ప్రకృతి వ్యవసాయం, వ్యాపారం, శిక్షణ"));
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Modern farming", "ఆధునిక వ్యవసాయం")}</nav>
      <section className="tech-hero agri-hero">
        <span aria-hidden="true" className="tech-hero-orb" />
        <span aria-hidden="true" className="agri-hero-leaf">🌱</span>
        <p className="tech-eyebrow">🌾 {pick("Modern farming", "ఆధునిక వ్యవసాయం")}</p>
        <h1>{pick("AI can't grow food. You can.", "ఏఐ ఆహారం పండించలేదు. మీరు పండించగలరు.")}</h1>
        <p className="tech-lead">{pick(
          `AI is changing office jobs, and many young people are looking at farming again, with drones, natural farming and their own brands. Here is how to start in ${town.name_en}: what's trending, natural farming basics, small business ideas, free training and schemes.`,
          `ఏఐ ఆఫీసు ఉద్యోగాలను మారుస్తోంది; చాలామంది యువత డ్రోన్లు, ప్రకృతి వ్యవసాయం, సొంత బ్రాండ్లతో మళ్లీ వ్యవసాయం వైపు చూస్తున్నారు. ${town.name_te || town.name_en}లో ఎలా మొదలుపెట్టాలి: ట్రెండ్లు, ప్రకృతి వ్యవసాయం, చిన్న వ్యాపార ఆలోచనలు, ఉచిత శిక్షణ, పథకాలు.`)}</p>
        <div className="tech-jump">
          <a href="#agri-trends">📈 {pick("Trends", "ట్రెండ్లు")}</a>
          <a href="#agri-natural">🌿 {pick("Natural farming", "ప్రకృతి వ్యవసాయం")}</a>
          <a href="#agri-ideas">💡 {pick("Business ideas", "వ్యాపార ఆలోచనలు")}</a>
          <a href="#agri-learn">🎓 {pick("Free training", "ఉచిత శిక్షణ")}</a>
          <a href="#agri-schemes">📋 {pick("Schemes", "పథకాలు")}</a>
          <ShareButton path="/agri"
            text={pick("Farming for young people: natural farming, agri business ideas, free training and schemes:", "యువత కోసం వ్యవసాయం: ప్రకృతి వ్యవసాయం, వ్యాపార ఆలోచనలు, ఉచిత శిక్షణ, పథకాలు:")} />
        </div>
      </section>

      <section className="tech-block" aria-labelledby="agri-trends">
        <div className="tech-block-head"><h2 id="agri-trends">📈 {pick("What's changing in farming", "వ్యవసాయంలో వస్తున్న మార్పులు")}</h2></div>
        <InfoCards items={TRENDS} />
      </section>

      <NewsBlock section="agri" title={pick("Latest farming news", "తాజా వ్యవసాయ వార్తలు")} more={pick("All farming news", "అన్ని వ్యవసాయ వార్తలు")} />

      <section className="tech-block" aria-labelledby="agri-natural">
        <div className="tech-block-head"><h2 id="agri-natural">🌿 {pick("Natural farming basics", "ప్రకృతి వ్యవసాయం: ప్రాథమికాలు")}</h2></div>
        <p className="agri-note">{pick(
          "Natural farming uses no bought chemicals: the soil is fed with inputs made on the farm. These are the common ones. Amounts and timing differ by crop and season, so learn them from a trained natural farming worker or your KVK before you start.",
          "ప్రకృతి వ్యవసాయంలో కొన్న రసాయనాలు వాడరు: పొలంలోనే తయారుచేసిన ద్రావణాలతో నేలకు పోషణ. ఇవి సాధారణంగా వాడేవి. పరిమాణం, సమయం పంట, కాలాన్ని బట్టి మారుతాయి; మొదలుపెట్టే ముందు శిక్షణ పొందిన ప్రకృతి వ్యవసాయ సిబ్బంది లేదా KVK దగ్గర నేర్చుకోండి.")}</p>
        <InfoCards items={INPUTS} />
        <div className="agri-compare">
          <div>
            <h3>{pick("Natural or organic?", "ప్రకృతి లేదా సేంద్రియ?")}</h3>
            <p>{pick("Both avoid chemical fertilisers and pesticides. Organic farming may use bought organic inputs like compost and bio-fertilisers; natural farming tries to make everything on the farm.",
              "రెండింటిలోనూ రసాయన ఎరువులు, పురుగుమందులు ఉండవు. సేంద్రియ సాగులో కొన్న కంపోస్ట్, జీవ ఎరువులు వాడవచ్చు; ప్రకృతి వ్యవసాయంలో అన్నీ పొలంలోనే తయారుచేస్తారు.")}</p>
          </div>
          <div>
            <h3>{pick("Selling as organic", "సేంద్రియంగా అమ్మాలంటే")}</h3>
            <p>{pick("To sell under the word \"organic\" you need certification: PGS-India (group certification, for India) or NPOP (third-party, needed for export). Certified packed food carries the green Jaivik Bharat logo.",
              "\"సేంద్రియం\" పేరుతో అమ్మాలంటే సర్టిఫికేషన్ కావాలి: PGS-India (గ్రూప్ సర్టిఫికేషన్, దేశంలో అమ్మకానికి) లేదా NPOP (మూడో పక్షం, ఎగుమతికి). సర్టిఫైడ్ ప్యాక్ ఆహారంపై ఆకుపచ్చ జైవిక్ భారత్ లోగో ఉంటుంది.")}</p>
          </div>
        </div>
      </section>

      <section className="tech-block" aria-labelledby="agri-ideas">
        <div className="tech-block-head"><h2 id="agri-ideas">💡 {pick("Small agri business ideas", "చిన్న వ్యవసాయ వ్యాపార ఆలోచనలు")}</h2></div>
        <InfoCards items={IDEAS} />
        <p className="tech-warn" style={{ marginTop: 12 }}>⚠️ {pick(
          "Farming has real risks: weather, pests and prices. Learn first, start small and keep accounts. Be careful of anyone selling \"guaranteed income\" kits or buy-back deals; check with the KVK or the agriculture office before you pay.",
          "వ్యవసాయంలో నిజమైన రిస్క్‌లు ఉన్నాయి: వాతావరణం, పురుగులు, ధరలు. ముందు నేర్చుకోండి, చిన్నగా మొదలుపెట్టండి, లెక్కలు రాసుకోండి. \"గ్యారంటీ ఆదాయం\" కిట్లు, బై-బ్యాక్ ఒప్పందాలు అమ్మేవారితో జాగ్రత్త; డబ్బు కట్టే ముందు KVK లేదా వ్యవసాయ కార్యాలయంలో అడగండి.")}</p>
      </section>

      <section className="tech-block" aria-labelledby="agri-learn">
        <div className="tech-block-head"><h2 id="agri-learn">🎓 {pick("Free training and advice", "ఉచిత శిక్షణ, సలహా")}</h2></div>
        <Cards items={learnAt(town.state)} />
      </section>

      <section className="tech-block" aria-labelledby="agri-schemes">
        <div className="tech-block-head">
          <h2 id="agri-schemes">📋 {pick("Schemes and official sites", "పథకాలు, అధికారిక సైట్లు")}</h2>
          <Link to="/schemes">{pick("All schemes", "అన్ని పథకాలు")} →</Link>
        </div>
        <Cards items={schemes(town.state)} />
      </section>

      <section className="tech-block" aria-labelledby="agri-here">
        <div className="tech-block-head"><h2 id="agri-here">🧭 {pick(`For farmers in ${town.name_en}`, `${town.name_te || town.name_en} రైతుల కోసం`)}</h2></div>
        <ul className="agri-links">
          {([["/farmers", "👨‍🌾", "Farmers' week: price trends and field advice", "రైతు వారం: ధరల ట్రెండ్, పొలం సలహాలు"],
            ["/market-prices", "🍅", "Today's market prices", "నేటి మార్కెట్ ధరలు"],
            ["/farm-hire", "🚜", "Machines on hire, farm work", "అద్దె యంత్రాలు, పనులు"],
            ["/shops?category=seeds-fertilisers", "🌱", "Seeds and fertiliser shops", "విత్తనాలు, ఎరువుల దుకాణాలు"],
            ["/alerts", "🔔", "Price alerts on your phone", "ఫోన్‌లో ధర అలర్ట్‌లు"]] as const).map(([to, icon, en, te]) => (
            <li key={to}><Link to={to}><span aria-hidden="true">{icon}</span>{pick(en, te)}</Link></li>))}
        </ul>
      </section>

      <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{pick(
        "General information to help you get started, not expert advice for your field. Mana Ooru isn't connected to these sites and earns nothing from them. If something here is wrong or out of date, tell us.",
        "మొదలుపెట్టడానికి సాధారణ సమాచారం మాత్రమే, మీ పొలానికి నిపుణుల సలహా కాదు. మన ఊరుకు ఈ సైట్లతో ఏ సంబంధం లేదు, ఏమీ సంపాదించదు. ఇక్కడ ఏదైనా తప్పు లేదా పాతది అయితే మాకు చెప్పండి.")}
        {" "}<Link to="/feedback">{pick("Tell us", "మాకు చెప్పండి")}</Link></p>
    </div>
  );
}
