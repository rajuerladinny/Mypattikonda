import { Link } from "react-router-dom";
import { useLang } from "../i18n";

type T3 = [string, string, string];
type Temple = { id: string; name: T3; place: T3; text: T3; href?: string; site?: T3 };

/* Vaikunta Ekadasi in a few well-known temples. Facts from Wikipedia ("Vaikuntha Ekadashi" and each temple's
   article, Dec 2026); links go to the temple's own site where Wikipedia lists one that works. No timings or crowd
   figures: those change every year and belong to each temple. */
const TEMPLES: Temple[] = [
  { id: "tirumala", name: ["Venkateswara Temple, Tirumala", "శ్రీ వేంకటేశ్వర ఆలయం, తిరుమల", "ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ದೇವಾಲಯ, ತಿರುಮಲ"],
    place: ["Andhra Pradesh", "ఆంధ్రప్రదేశ్", "ಆಂಧ್ರಪ್ರದೇಶ"],
    text: ["Called Mukkoti Ekadasi in Telugu lands. The Vaikunta Dwaram around the sanctum opens for the festival; dates and tokens are in the guide above.",
      "తెలుగు నాట ముక్కోటి ఏకాదశిగా పిలుస్తారు. గర్భాలయం చుట్టూ ఉన్న వైకుంఠ ద్వారం ఈ పండుగకు తెరుస్తారు. తేదీలు, టోకెన్ల వివరాలు పైన ఉన్నాయి.",
      "ತೆಲುಗು ನಾಡಿನಲ್ಲಿ ಮುಕ್ಕೋಟಿ ಏಕಾದಶಿ ಎಂದು ಕರೆಯುತ್ತಾರೆ. ಗರ್ಭಗುಡಿಯ ಸುತ್ತಲಿನ ವೈಕುಂಠ ದ್ವಾರವನ್ನು ಈ ಹಬ್ಬಕ್ಕೆ ತೆರೆಯುತ್ತಾರೆ. ದಿನಾಂಕ ಮತ್ತು ಟೋಕನ್ ವಿವರ ಮೇಲಿದೆ."] },
  { id: "srirangam", name: ["Ranganathaswamy Temple, Srirangam", "శ్రీ రంగనాథస్వామి ఆలయం, శ్రీరంగం", "ಶ್ರೀ ರಂಗನಾಥಸ್ವಾಮಿ ದೇವಾಲಯ, ಶ್ರೀರಂಗಂ"],
    place: ["Tamil Nadu", "తమిళనాడు", "ತಮಿಳುನಾಡು"],
    text: ["The best-known celebration: 20 days, Pagal Pathu and Ira Pathu. At daybreak on Ekadasi, Namperumal comes out through the Paramapada Vasal, a gate opened only on this day.",
      "అత్యంత ప్రసిద్ధ ఉత్సవం: పగల్ పత్తు, ఇరా పత్తు కలిపి 20 రోజులు. ఏకాదశి తెల్లవారుజామున నంపెరుమాళ్ పరమపద వాసల్ గుండా వస్తారు. ఈ ద్వారం ఈ ఒక్క రోజే తెరుస్తారు.",
      "ಅತ್ಯಂತ ಪ್ರಸಿದ್ಧ ಉತ್ಸವ: ಪಗಲ್ ಪತ್ತು, ಇರಾ ಪತ್ತು ಸೇರಿ 20 ದಿನಗಳು. ಏಕಾದಶಿಯ ಮುಂಜಾನೆ ನಂಪೆರುಮಾಳ್ ಪರಮಪದ ವಾಸಲ್ ಮೂಲಕ ಬರುತ್ತಾರೆ. ಈ ದ್ವಾರವನ್ನು ಈ ಒಂದು ದಿನ ಮಾತ್ರ ತೆರೆಯುತ್ತಾರೆ."],
    href: "https://srirangamranganathar.hrce.tn.gov.in/", site: ["Temple website", "ఆలయ వెబ్‌సైట్", "ದೇವಾಲಯದ ವೆಬ್‌ಸೈಟ್"] },
  { id: "bhadrachalam", name: ["Sita Ramachandraswamy Temple, Bhadrachalam", "శ్రీ సీతారామచంద్రస్వామి ఆలయం, భద్రాచలం", "ಶ್ರೀ ಸೀತಾರಾಮಚಂದ್ರಸ್ವಾಮಿ ದೇವಾಲಯ, ಭದ್ರಾಚಲಂ"],
    place: ["Telangana", "తెలంగాణ", "ತೆಲಂಗಾಣ"],
    text: ["One of the temple's main festivals. Its northern entrance, under the Rajagopuram, is called the Vaikuntha Dwaram.",
      "ఆలయ ప్రధాన ఉత్సవాల్లో ఒకటి. రాజగోపురం ఉన్న ఉత్తర ద్వారాన్నే వైకుంఠ ద్వారం అంటారు.",
      "ದೇವಾಲಯದ ಪ್ರಮುಖ ಉತ್ಸವಗಳಲ್ಲಿ ಒಂದು. ರಾಜಗೋಪುರ ಇರುವ ಉತ್ತರ ದ್ವಾರವನ್ನೇ ವೈಕುಂಠ ದ್ವಾರ ಎನ್ನುತ್ತಾರೆ."],
    href: "https://bhadradritemple.telangana.gov.in/", site: ["Temple website", "ఆలయ వెబ్‌సైట్", "ದೇವಾಲಯದ ವೆಬ್‌ಸೈಟ್"] },
  { id: "triplicane", name: ["Parthasarathy Temple, Chennai", "శ్రీ పార్థసారథి ఆలయం, చెన్నై", "ಶ್ರೀ ಪಾರ್ಥಸಾರಥಿ ದೇವಾಲಯ, ಚೆನ್ನೈ"],
    place: ["Triplicane, Tamil Nadu", "తిరువల్లిక్కేణి, తమిళనాడు", "ತಿರುವಲ್ಲಿಕ್ಕೇಣಿ, ತಮಿಳುನಾಡು"],
    text: ["Vaikunta Ekadasi in the month of Margazhi draws large crowds of pilgrims to one of Chennai's oldest temples.",
      "మార్గళి మాసంలో వచ్చే వైకుంఠ ఏకాదశికి చెన్నైలోని ఈ అతి పురాతన ఆలయానికి భక్తులు పెద్ద సంఖ్యలో వస్తారు.",
      "ಮಾರ್ಗಳಿ ಮಾಸದ ವೈಕುಂಠ ಏಕಾದಶಿಗೆ ಚೆನ್ನೈನ ಈ ಅತಿ ಪುರಾತನ ದೇವಾಲಯಕ್ಕೆ ಭಕ್ತರು ದೊಡ್ಡ ಸಂಖ್ಯೆಯಲ್ಲಿ ಬರುತ್ತಾರೆ."],
    href: "https://parthasarathy.hrce.tn.gov.in/hrcehome/index_temple.php?tid=5", site: ["Official temple website", "ఆలయ అధికారిక వెబ్‌సైట్", "ಅಧಿಕೃತ ದೇವಾಲಯದ ವೆಬ್‌ಸೈಟ್"] },
];

export function EkadasiIndia() {
  const { lang } = useLang();
  const i = lang === "te" ? 1 : lang === "kn" ? 2 : 0;
  const T = (x: T3) => x[i];
  return <section aria-labelledby="ekadasi-india-h" data-testid="ekadasi-india" className="my-6">
    <h2 id="ekadasi-india-h">🪔 {T(["Vaikunta Ekadasi across India", "దేశమంతటా వైకుంఠ ఏకాదశి", "ದೇಶದಾದ್ಯಂತ ವೈಕುಂಠ ಏಕಾದಶಿ"])}</h2>
    <p className="muted">{T([
      "Vaikunta Ekadasi falls in the solar month of Dhanu (mid-December to mid-January). Vishnu temples across India set up a Vaikunta Dwaram, the gate to Vaikuntha, for devotees to walk through. Shaivas observe the day as Trikoti Ekadasi.",
      "వైకుంఠ ఏకాదశి ధనుర్మాసంలో (డిసెంబర్ మధ్య నుంచి జనవరి మధ్య) వస్తుంది. దేశమంతటా విష్ణు ఆలయాల్లో భక్తులు నడిచి వెళ్లేందుకు వైకుంఠ ద్వారం ఏర్పాటు చేస్తారు. శైవులు ఈ రోజును త్రికోటి ఏకాదశిగా జరుపుకుంటారు.",
      "ವೈಕುಂಠ ಏಕಾದಶಿ ಧನುರ್ಮಾಸದಲ್ಲಿ (ಡಿಸೆಂಬರ್ ಮಧ್ಯದಿಂದ ಜನವರಿ ಮಧ್ಯ) ಬರುತ್ತದೆ. ದೇಶದಾದ್ಯಂತ ವಿಷ್ಣು ದೇವಾಲಯಗಳಲ್ಲಿ ಭಕ್ತರು ಹಾದು ಹೋಗಲು ವೈಕುಂಠ ದ್ವಾರ ನಿರ್ಮಿಸುತ್ತಾರೆ. ಶೈವರು ಈ ದಿನವನ್ನು ತ್ರಿಕೋಟಿ ಏಕಾದಶಿಯಾಗಿ ಆಚರಿಸುತ್ತಾರೆ."])}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {TEMPLES.map((t) => <article key={t.id} data-temple={t.id} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-amber-200">
        <small className="font-bold uppercase tracking-wide text-amber-800">{T(t.place)}</small>
        <h3 className="my-1 text-base">{T(t.name)}</h3>
        <p className="my-2 text-sm">{T(t.text)}</p>
        {t.href && t.site && <a className="text-sm font-bold" href={t.href} target="_blank" rel="noreferrer">{T(t.site)} ↗</a>}
      </article>)}
    </div>
    <p className="mt-3 text-sm"><Link className="font-bold" to="/temples">🛕 {T(["Temples near you", "మీ దగ్గర ఆలయాలు", "ನಿಮ್ಮ ಹತ್ತಿರದ ದೇವಾಲಯಗಳು"])} →</Link></p>
    <p className="small muted">{T([
      "From Wikipedia. Timings and queues change every year: check the temple's own website or notice before you travel.",
      "వివరాలు వికీపీడియా నుంచి. సమయాలు, క్యూలు ఏటా మారుతాయి: ప్రయాణానికి ముందు ఆలయ వెబ్‌సైట్ లేదా ప్రకటన చూడండి.",
      "ಮಾಹಿತಿ ವಿಕಿಪೀಡಿಯದಿಂದ. ಸಮಯ ಮತ್ತು ಸರದಿ ಪ್ರತಿ ವರ್ಷ ಬದಲಾಗುತ್ತದೆ: ಪ್ರಯಾಣಕ್ಕೆ ಮೊದಲು ದೇವಾಲಯದ ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಪ್ರಕಟಣೆ ನೋಡಿ."])}</p>
  </section>;
}
