import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type NewsSection } from "../api";
import { Headlines } from "../components/Headlines";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

/** One free thing to learn with or use. Every entry is free to use (some certificates cost extra, and say so). */
export interface Res { name: string; url: string; icon: string; en: string; te: string; tag?: [string, string] }

const COURSES: Res[] = [
  { name: "NPTEL", url: "https://nptel.ac.in", icon: "🎓", tag: ["Govt of India", "భారత ప్రభుత్వం"],
    en: "Free video courses by IIT and IISc professors: AI, machine learning, Python, data science and more. The certificate exam has a small fee.",
    te: "ఐఐటీ, ఐఐఎస్సీ ప్రొఫెసర్ల ఉచిత వీడియో కోర్సులు: ఏఐ, మెషిన్ లెర్నింగ్, పైథాన్, డేటా సైన్స్. సర్టిఫికెట్ పరీక్షకు చిన్న రుసుము." },
  { name: "SWAYAM", url: "https://swayam.gov.in", icon: "🏛️", tag: ["Govt of India", "భారత ప్రభుత్వం"],
    en: "The government's free online courses, from school level to degree level, many with credits.",
    te: "ప్రభుత్వ ఉచిత ఆన్‌లైన్ కోర్సులు, పాఠశాల నుండి డిగ్రీ స్థాయి వరకు." },
  { name: "Skill India Digital Hub", url: "https://www.skillindiadigital.gov.in", icon: "🇮🇳", tag: ["Govt of India", "భారత ప్రభుత్వం"],
    en: "Free job-skill courses, including AI and digital skills, with certificates.",
    te: "ఏఐ, డిజిటల్ నైపుణ్యాలతో సహా ఉచిత ఉద్యోగ నైపుణ్య కోర్సులు, సర్టిఫికెట్లతో." },
  { name: "Harvard CS50", url: "https://cs50.harvard.edu", icon: "💻",
    en: "Harvard's famous introduction to computer science, and CS50 AI with Python. Free to watch and do.",
    te: "హార్వర్డ్ ప్రసిద్ధ కంప్యూటర్ సైన్స్ పరిచయ కోర్సు, CS50 AI (పైథాన్‌తో). ఉచితం." },
  { name: "Elements of AI", url: "https://www.elementsofai.com", icon: "🧠",
    en: "A free AI course for everyone, no maths or coding needed. From the University of Helsinki.",
    te: "అందరికీ ఉచిత ఏఐ కోర్సు, గణితం లేదా కోడింగ్ అవసరం లేదు. హెల్సింకి విశ్వవిద్యాలయం." },
  { name: "Google ML Crash Course", url: "https://developers.google.com/machine-learning/crash-course", icon: "📈",
    en: "Google's free, hands-on introduction to machine learning.",
    te: "మెషిన్ లెర్నింగ్‌పై గూగుల్ ఉచిత ప్రాక్టికల్ కోర్సు." },
  { name: "Kaggle Learn", url: "https://www.kaggle.com/learn", icon: "📊",
    en: "Short free courses you do in the browser: Python, machine learning, data visualisation.",
    te: "బ్రౌజర్‌లోనే చేసే చిన్న ఉచిత కోర్సులు: పైథాన్, మెషిన్ లెర్నింగ్, డేటా." },
  { name: "Microsoft AI for Beginners", url: "https://github.com/microsoft/AI-For-Beginners", icon: "📘", tag: ["Open source", "ఓపెన్ సోర్స్"],
    en: "A free 12-week AI course from Microsoft, open source on GitHub.",
    te: "మైక్రోసాఫ్ట్ ఉచిత 12 వారాల ఏఐ కోర్సు, గిట్‌హబ్‌లో ఓపెన్ సోర్స్." },
  { name: "Hugging Face Learn", url: "https://huggingface.co/learn", icon: "🤗",
    en: "Free courses on how today's AI models work and how to build with them.",
    te: "నేటి ఏఐ మోడళ్లు ఎలా పనిచేస్తాయో, వాటితో ఎలా తయారు చేయాలో ఉచిత కోర్సులు." },
  { name: "freeCodeCamp", url: "https://www.freecodecamp.org", icon: "🔥",
    en: "Learn to build websites and apps for free, with free certifications.",
    te: "వెబ్‌సైట్లు, యాప్‌లు తయారు చేయడం ఉచితంగా నేర్చుకోండి, ఉచిత సర్టిఫికేషన్లతో." },
  { name: "Scratch", url: "https://scratch.mit.edu", icon: "🐱",
    en: "Free coding for children, by dragging blocks. From MIT.",
    te: "పిల్లలకు ఉచిత కోడింగ్, బ్లాకులను లాగి. ఎంఐటీ నుండి." },
];

const TOOLS: Res[] = [
  { name: "Python", url: "https://www.python.org", icon: "🐍", tag: ["Open source", "ఓపెన్ సోర్స్"],
    en: "The most popular language for AI and data. Free.", te: "ఏఐ, డేటాకు అత్యంత ప్రసిద్ధ భాష. ఉచితం." },
  { name: "Google Colab", url: "https://colab.research.google.com", icon: "📓",
    en: "Write and run Python in the browser, nothing to install. Free tier.", te: "ఏమీ ఇన్‌స్టాల్ చేయకుండా బ్రౌజర్‌లో పైథాన్ రాసి నడపండి. ఉచిత ప్లాన్." },
  { name: "VS Code", url: "https://code.visualstudio.com", icon: "🧩",
    en: "Free code editor for Windows, Mac and Linux.", te: "విండోస్, మ్యాక్, లినక్స్‌కు ఉచిత కోడ్ ఎడిటర్." },
  { name: "GitHub", url: "https://github.com", icon: "🐙",
    en: "Store your code and explore millions of open-source projects. Free.", te: "మీ కోడ్ దాచుకోండి, లక్షల ఓపెన్-సోర్స్ ప్రాజెక్టులు చూడండి. ఉచితం." },
  { name: "Ollama", url: "https://ollama.com", icon: "🦙", tag: ["Open source", "ఓపెన్ సోర్స్"],
    en: "Run open AI models on your own computer, without the internet.", te: "ఓపెన్ ఏఐ మోడళ్లను మీ కంప్యూటర్‌లోనే, ఇంటర్నెట్ లేకుండా నడపండి." },
  { name: "LibreOffice", url: "https://www.libreoffice.org", icon: "📄", tag: ["Open source", "ఓపెన్ సోర్స్"],
    en: "Free office suite: documents, spreadsheets and presentations.", te: "ఉచిత ఆఫీస్: డాక్యుమెంట్లు, స్ప్రెడ్‌షీట్లు, ప్రెజెంటేషన్లు." },
  { name: "GIMP", url: "https://www.gimp.org", icon: "🎨", tag: ["Open source", "ఓపెన్ సోర్స్"],
    en: "Free photo editor.", te: "ఉచిత ఫోటో ఎడిటర్." },
];

/** Official places to find and apply for jobs. Applying on these is free. */
function portals(state: string | null | undefined): Res[] {
  const list: Res[] = [
    { name: "National Career Service", url: "https://www.ncs.gov.in", icon: "🧑‍💼", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "The government's free job portal: private and government jobs, job fairs.", te: "ప్రభుత్వ ఉచిత ఉద్యోగ పోర్టల్: ప్రైవేట్, ప్రభుత్వ ఉద్యోగాలు, జాబ్ మేళాలు." },
    { name: "Employment News", url: "https://www.employmentnews.gov.in", icon: "📰", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "The government's weekly list of central government job openings.", te: "కేంద్ర ప్రభుత్వ ఉద్యోగ ఖాళీల వారపు జాబితా." },
    { name: "Apprenticeship India", url: "https://www.apprenticeshipindia.gov.in", icon: "🛠️", tag: ["Govt of India", "భారత ప్రభుత్వం"],
      en: "Paid apprenticeships with companies, for ITI, diploma and degree holders.", te: "ఐటీఐ, డిప్లొమా, డిగ్రీ వారికి కంపెనీల్లో స్టైపెండ్‌తో అప్రెంటిస్‌షిప్." },
    { name: "UPSC", url: "https://upsc.gov.in", icon: "🏛️", en: "Civil services and other central exams.", te: "సివిల్ సర్వీసెస్, ఇతర కేంద్ర పరీక్షలు." },
    { name: "SSC", url: "https://ssc.gov.in", icon: "📝", en: "Staff Selection Commission: central government posts.", te: "స్టాఫ్ సెలక్షన్ కమిషన్: కేంద్ర ప్రభుత్వ పోస్టులు." },
  ];
  if (state === "Andhra Pradesh")
    list.splice(2, 0, { name: "APPSC", url: "https://psc.ap.gov.in", icon: "🏢", tag: ["Andhra Pradesh", "ఆంధ్రప్రదేశ్"],
      en: "Andhra Pradesh Public Service Commission: state government jobs.", te: "ఏపీ పబ్లిక్ సర్వీస్ కమిషన్: రాష్ట్ర ప్రభుత్వ ఉద్యోగాలు." });
  if (state === "Karnataka")
    list.splice(2, 0, { name: "KPSC", url: "https://kpsc.kar.nic.in", icon: "🏢", tag: ["Karnataka", "కర్ణాటక"],
      en: "Karnataka Public Service Commission: state government jobs.", te: "కర్ణాటక పబ్లిక్ సర్వీస్ కమిషన్: రాష్ట్ర ప్రభుత్వ ఉద్యోగాలు." });
  return list;
}

export function Cards({ items }: { items: Res[] }) {
  const { pick } = useLang();
  return (
    <ul className="tech-cards">
      {items.map((r) => (
        <li key={r.url}>
          <a className="tech-card" href={r.url} target="_blank" rel="noopener noreferrer">
            <span aria-hidden="true" className="tech-card-icon">{r.icon}</span>
            <span className="min-w-0">
              <strong>{r.name}</strong>
              {r.tag && <span className="tech-tag">{pick(r.tag[0], r.tag[1])}</span>}
              <span className="tech-card-text">{pick(r.en, r.te)}</span>
            </span>
            <span aria-hidden="true" className="tech-card-go">↗</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function NewsBlock({ section, title, more }: { section: NewsSection; title: string; more: string }) {
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["news", section, "tech-hub"], queryFn: () => api.news(section, undefined, 6), staleTime: 10 * 60_000 });
  if (!q.data?.items.length) return null; // the feeds may be empty for a while; then the block just isn't there
  return (
    <section className="tech-block" aria-labelledby={`tech-${section}`}>
      <div className="tech-block-head">
        <h2 id={`tech-${section}`}>{title}</h2>
        <Link to={`/news/${section}`}>{more} →</Link>
      </div>
      <Headlines items={q.data.items} compact />
      <p className="small muted" style={{ margin: "6px 0 0" }}>{pick("Headlines link to the original publisher.", "శీర్షికలు అసలు ప్రచురణకర్తకు లింక్ అవుతాయి.")}</p>
    </section>
  );
}

export function TechHub() {
  const { pick } = useLang();
  const { town } = useOoru();
  useTitle(pick("Tech & AI: free courses, tools and jobs", "టెక్ & ఏఐ: ఉచిత కోర్సులు, టూల్స్, ఉద్యోగాలు"));
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Tech & AI", "టెక్ & ఏఐ")}</nav>
      <section className="tech-hero">
        <span aria-hidden="true" className="tech-hero-orb" />
        <p className="tech-eyebrow">🤖 {pick("Tech & AI", "టెక్ & ఏఐ")}</p>
        <h1>{pick("Learn AI and coding, free", "ఏఐ, కోడింగ్ ఉచితంగా నేర్చుకోండి")}</h1>
        <p className="tech-lead">{pick(`Free courses and open-source tools anyone in ${town.name_en} can start with today, on a phone or a computer, plus the latest AI news and job notifications.`,
          `${town.name_te || town.name_en}లో ఎవరైనా ఈరోజే ఫోన్ లేదా కంప్యూటర్‌లో మొదలుపెట్టగల ఉచిత కోర్సులు, ఓపెన్-సోర్స్ టూల్స్, తాజా ఏఐ వార్తలు, ఉద్యోగ నోటిఫికేషన్లు.`)}</p>
        <div className="tech-jump">
          <a href="#tech-courses">🎓 {pick("Free courses", "ఉచిత కోర్సులు")}</a>
          <a href="#tech-tools">🧰 {pick("Free tools", "ఉచిత టూల్స్")}</a>
          <a href="#tech-jobs-h">💼 {pick("Jobs", "ఉద్యోగాలు")}</a>
          <ShareButton path="/tech"
            text={pick("Free AI and coding courses, open-source tools and job notifications:", "ఉచిత ఏఐ, కోడింగ్ కోర్సులు, ఓపెన్-సోర్స్ టూల్స్, ఉద్యోగ నోటిఫికేషన్లు:")} />
        </div>
      </section>

      <NewsBlock section="tech" title={pick("Latest in AI and tech", "ఏఐ, టెక్‌లో తాజా వార్తలు")} more={pick("All tech news", "అన్ని టెక్ వార్తలు")} />

      <section className="tech-block" aria-labelledby="tech-courses">
        <div className="tech-block-head"><h2 id="tech-courses">🎓 {pick("Free courses", "ఉచిత కోర్సులు")}</h2></div>
        <Cards items={COURSES} />
      </section>

      <section className="tech-block" aria-labelledby="tech-tools">
        <div className="tech-block-head"><h2 id="tech-tools">🧰 {pick("Free and open-source tools", "ఉచిత, ఓపెన్-సోర్స్ టూల్స్")}</h2></div>
        <Cards items={TOOLS} />
      </section>

      <section className="tech-block" aria-labelledby="tech-jobs-h">
        <div className="tech-block-head"><h2 id="tech-jobs-h">💼 {pick("Jobs: where to apply", "ఉద్యోగాలు: ఎక్కడ దరఖాస్తు చేయాలి")}</h2></div>
        <p className="tech-warn">⚠️ {pick("Never pay anyone for a job. Real government jobs are applied for only on the official websites below. Anyone asking for money for a job is cheating you.",
          "ఉద్యోగం కోసం ఎవరికీ డబ్బు ఇవ్వకండి. నిజమైన ప్రభుత్వ ఉద్యోగాలకు కింది అధికారిక వెబ్‌సైట్లలో మాత్రమే దరఖాస్తు చేస్తారు. ఉద్యోగం కోసం డబ్బు అడిగేవారు మోసగాళ్లు.")}</p>
        <Cards items={portals(town.state)} />
      </section>

      <NewsBlock section="jobs" title={pick("Latest job notifications", "తాజా ఉద్యోగ నోటిఫికేషన్లు")} more={pick("All job news", "అన్ని ఉద్యోగ వార్తలు")} />

      <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{pick(
        "Mana Ooru isn't connected to any of these sites and earns nothing from them. They were free to use when we added them; if one starts charging, tell us and we'll remove it.",
        "మన ఊరుకు ఈ సైట్లతో ఏ సంబంధం లేదు, వాటి నుండి ఏమీ సంపాదించదు. మేము చేర్చినప్పుడు ఇవి ఉచితం; ఏదైనా డబ్బు అడిగితే మాకు చెప్పండి, తీసేస్తాం.")}
        {" "}<Link to="/contact">{pick("Contact us", "సంప్రదించండి")}</Link></p>
    </div>
  );
}
