import { ActionIcon } from "../components/ActionIcon";
import { Link } from "react-router-dom";
import { useDwaraWindow } from "../components/DwaraWindow";
import { MapLink, nearbyTitle, title, useLabel, type Label } from "../components/Pilgrimage";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useSections } from "../sections";
import { useTitle } from "../util";

type Guide = {
  name: Label;
  shrine: Label;
  source: string;
  path?: string;
  action?: Label;
  nearby?: string;
  state?: string;
};
const district = "https://nandyal.ap.gov.in/places-of-interest/";
const guides: Guide[] = [
  { name: ["Tirumala", "తిరుమల", "ತಿರುಮಲ"],
    shrine: ["Sri Venkateswara Swamy Temple", "శ్రీ వేంకటేశ్వర స్వామి ఆలయం", "ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"],
    source: "https://news.tirumala.org/", path: "/tirumala", nearby: "/tirumala#nearby",
    action: ["Darshan and bookings", "దర్శనం, బుకింగ్", "ದರ್ಶನ ಮತ್ತು ಬುಕಿಂಗ್"] },
  { name: ["Srisailam", "శ్రీశైలం", "ಶ್ರೀಶೈಲ"],
    shrine: ["Sri Mallikarjuna Swamy Temple", "శ్రీ మల్లికార్జున స్వామి ఆలయం", "ಶ್ರೀ ಮಲ್ಲಿಕಾರ್ಜುನ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"], source: district },
  { name: ["Mantralayam", "మంత్రాలయం", "ಮಂತ್ರಾಲಯ"],
    shrine: ["Sri Raghavendra Swamy Brindavan", "శ్రీ రాఘవేంద్ర స్వామి బృందావనం", "ಶ್ರೀ ರಾಘವೇಂದ್ರ ಸ್ವಾಮಿ ಬೃಂದಾವನ"],
    source: "https://kurnool.ap.gov.in/tourist-place/mantralayam/", path: "/mantralayam-route",
    action: ["Stops via Pattikonda", "పత్తికొండ మీదుగా ప్రయాణం", "ಪತ್ತಿಕೊಂಡ ಮಾರ್ಗದ ನಿಲ್ದಾಣಗಳು"] },
  { name: ["Yaganti", "యాగంటి", "ಯಾಗಂಟಿ"],
    shrine: ["Sri Uma Maheswara Swamy Temple", "శ్రీ ఉమామహేశ్వర స్వామి ఆలయం", "ಶ್ರೀ ಉಮಾಮಹೇಶ್ವರ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"], source: district },
  { name: ["Mahanandi", "మహానంది", "ಮಹಾನಂದಿ"],
    shrine: ["Sri Mahanandeeswara Swamy Temple", "శ్రీ మహానందీశ్వర స్వామి ఆలయం", "ಶ್ರೀ ಮಹಾನಂದೀಶ್ವರ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"], source: "https://tms.ap.gov.in/MSMHND/cnt/index" },
  { name: ["Ahobilam", "అహోబిలం", "ಅಹೋಬಿಲಂ"],
    shrine: ["Sri Lakshmi Narasimha Swamy Temple", "శ్రీ లక్ష్మీ నరసింహ స్వామి ఆలయం", "ಶ್ರೀ ಲಕ್ಷ್ಮೀ ನರಸಿಂಹ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"], source: "https://tms.ap.gov.in/LNAHBM/cnt/about-temple" },
  { name: ["Lepakshi", "లేపాక్షి", "ಲೇಪಾಕ್ಷಿ"],
    shrine: ["Veerabhadra Temple", "వీరభద్ర స్వామి ఆలయం", "ವೀರಭದ್ರ ದೇವಸ್ಥಾನ"], source: "https://www.incredibleindia.gov.in/en/andhra-pradesh/anantapur/lepakshi-temple" },
  { name: ["Kanipakam", "కాణిపాకం", "ಕಾಣಿಪಾಕಂ"],
    shrine: ["Sri Varasiddhi Vinayaka Swamy Temple", "శ్రీ వరసిద్ధి వినాయక స్వామి ఆలయం", "ಶ್ರೀ ವರಸಿದ್ಧಿ ವಿನಾಯಕ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"], source: "https://tms.ap.gov.in/VVSKPK/cnt/index" },
  { name: ["Srikalahasti", "శ్రీకాళహస్తి", "ಶ್ರೀಕಾಳಹಸ್ತಿ"],
    shrine: ["Sri Kalahasteeswara Swamy Temple", "శ్రీ కాళహస్తీశ్వర స్వామి ఆలయం", "ಶ್ರೀ ಕಾಳಹಸ್ತೀಶ್ವರ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"], source: "https://tms.ap.gov.in/SRIKHT/cnt/about-temple" },
  { name: ["Arunachalam", "అరుణాచలం", "ಅರುಣಾಚಲಂ"],
    shrine: ["Arunachaleswarar Temple, Tiruvannamalai", "అరుణాచలేశ్వర ఆలయం, తిరువణ్ణామలై", "ಅರುಣಾಚಲೇಶ್ವರ ದೇವಸ್ಥಾನ, ತಿರುವಣ್ಣಾಮಲೈ"], source: "https://annamalaiyar.hrce.tn.gov.in/", state: "Tamil Nadu" },
];

export function Pilgrimage() {
  const tr = useLabel();
  const { t } = useLang();
  const { has } = useSections();
  useTitle(tr(title));
  // Use the same IST boundaries as the home banner and the detailed darshan guide.
  const events: { active: boolean; label: Label; path: string }[] = [
    { active: useDwaraWindow(), path: "/tirumala", label: [
      "Vaikunta Ekadasi · Tirumala · 20–29 Dec 2026",
      "వైకుంఠ ఏకాదశి · తిరుమల · 20–29 డిసెంబర్ 2026",
      "ವೈಕುಂಠ ಏಕಾದಶಿ · ತಿರುಮಲ · 20–29 ಡಿಸೆಂಬರ್ 2026"] },
  ];
  return <div className="wrap pilgrimage-page" style={{ maxWidth: 960 }}>
    <nav className="crumbs"><Link to="/">{t("nav.home")}</Link> / {tr(title)}</nav>
    <h1>{tr(title)}</h1>
    {events.filter(event => event.active).map(event =>
      <Link key={event.path} to={event.path} className="my-5 block rounded-3xl bg-gradient-to-r from-[#591e15] to-[#983b16] p-6 no-underline">
        <strong className="block text-xl text-white">{tr(event.label)}</strong>
        <span className="mt-2 block text-amber-100">{tr(["Entry rules and TTD queue reports", "ప్రవేశ నియమాలు, టీటీడీ క్యూల సమాచారం", "ಪ್ರವೇಶ ನಿಯಮಗಳು ಮತ್ತು ಟಿಟಿಡಿ ಸರದಿ ವರದಿಗಳು"])} →</span>
      </Link>)}
    <Link to="/temple-trip" className="btn my-4">🗓️ {tr(["Plan a temple trip", "ఆలయ యాత్ర ప్లాన్ చేయండి", "ದೇವಸ್ಥಾನ ಯಾತ್ರೆ ಯೋಜಿಸಿ"])}</Link>
    <div className="my-5 grid gap-4 sm:grid-cols-2">
      {guides.map(g => <article key={g.name[0]} className="temple-guide flex flex-col rounded-3xl bg-white p-5 shadow-card ring-1 ring-amber-200">
        <h2 className="text-amber-950">{tr(g.name)}</h2>
        <p className="muted">{tr(g.shrine)}</p>
        {g.path && g.action && has(g.path) && <Link className="py-2 font-bold" to={g.path}>{tr(g.action)} →</Link>}
        <Link className="py-2 font-bold" to={"/temple-trip?t=" + g.name[0].toLowerCase()}>{tr(["Plan this trip", "ఈ యాత్ర ప్లాన్ చేయండి", "ಈ ಯಾತ್ರೆ ಯೋಜಿಸಿ"])} →</Link>
        {g.nearby && <Link className="py-2 font-bold" to={g.nearby}>{tr(nearbyTitle)} →</Link>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 pt-3 text-sm">
          <a className="inline-flex items-center gap-1 py-3" href={g.source}>{tr(["Official information", "అధికారిక సమాచారం", "ಅಧಿಕೃತ ಮಾಹಿತಿ"])} <ActionIcon name="external" /></a>
          <MapLink query={g.shrine[0] + ", " + g.name[0] + ", " + (g.state ?? "Andhra Pradesh")} />
        </div>
      </article>)}
    </div>
    <ShareButton text={tr(title)} path="/pilgrimage" />
  </div>;
}
