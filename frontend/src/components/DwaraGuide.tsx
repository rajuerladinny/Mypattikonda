import { useLang } from "../i18n";

const notice = "https://news.tirumala.org/%E0%B0%B5%E0%B1%88%E0%B0%95%E0%B1%81%E0%B0%82%E0%B0%A0-%E0%B0%8F%E0%B0%95%E0%B0%BE%E0%B0%A6%E0%B0%B6%E0%B0%BF-%E0%B0%AA%E0%B0%B0%E0%B1%8D%E0%B0%B5%E0%B0%A6%E0%B0%BF%E0%B0%A8%E0%B0%BE%E0%B0%B2%E0%B0%95/";
const crowdReport = "https://news.tirumala.org/total-pilgrims-who-had-darshan-on-19-12-2026-72652/";
const queues = "https://news.tirumala.org/category/darshan/";
const rules = "https://www.tirumala.org/Dos_Donot.aspx";

export function DwaraGuide() {
  const { lang } = useLang();
  const tr = (en: string, te: string, kn: string) => lang === "te" ? te : lang === "kn" ? kn : en;
  const dec = tr("Dec", "డిసెం", "ಡಿಸೆಂ");
  return <section aria-labelledby="dwara-title" className="my-5 overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-amber-200">
    <div className="bg-gradient-to-r from-[#591e15] to-[#983b16] p-5 sm:p-7">
      <strong className="text-sm tracking-wide text-amber-200">20–29 {dec} 2026 · {tr("Tirumala", "తిరుమల", "ತಿರುಮಲ")}</strong>
      <h2 id="dwara-title" style={{ color: "white", margin: "6px 0" }}>{tr("Vaikunta Ekadasi", "వైకుంఠ ఏకాదశి", "ವೈಕುಂಠ ಏಕಾದಶಿ")}</h2>
      <span className="text-amber-50">{tr("Vaikunta Dwara Darshanam", "వైకుంఠ ద్వార దర్శనం", "ವೈಕುಂಠ ದ್ವಾರ ದರ್ಶನ")}</span>
      <p data-testid="dwara-wishes" className="mt-3 mb-0 rounded-2xl bg-white/10 p-3 text-amber-50">🙏 {tr(
        "Vaikunta Ekadasi wishes to everyone. May all of you going for darshan have a safe journey and receive the Lord's blessings.",
        "అందరికీ వైకుంఠ ఏకాదశి శుభాకాంక్షలు. దర్శనానికి వెళ్తున్న వారందరికీ ప్రయాణం సురక్షితంగా సాగాలని, స్వామివారి ఆశీస్సులు లభించాలని కోరుకుంటున్నాం.",
        "ಎಲ್ಲರಿಗೂ ವೈಕುಂಠ ಏಕಾದಶಿಯ ಶುಭಾಶಯಗಳು. ದರ್ಶನಕ್ಕೆ ಹೋಗುತ್ತಿರುವ ಎಲ್ಲರ ಪ್ರಯಾಣ ಸುರಕ್ಷಿತವಾಗಿರಲಿ, ಸ್ವಾಮಿಯ ಆಶೀರ್ವಾದ ದೊರೆಯಲಿ.")}</p>
    </div>
    <div className="space-y-4 p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <strong className="shrink-0 rounded-xl bg-amber-100 px-2 py-1 text-sm text-amber-950">20–21 {dec}</strong>
        <div><strong>{tr("Token required", "టోకెన్ తప్పనిసరి", "ಟೋಕನ್ ಕಡ್ಡಾಯ")}</strong><br/>
          {tr("Only pilgrims with a valid TTD festival token may enter. Arrive at your assigned slot; no tokenless entry on these dates.", "చెల్లుబాటు అయ్యే టీటీడీ పండుగ టోకెన్ ఉన్నవారికే ప్రవేశం. కేటాయించిన సమయానికే రండి; ఈ తేదీల్లో టోకెన్ లేకుండా ప్రవేశం లేదు.", "ಮಾನ್ಯ ಟಿಟಿಡಿ ಉತ್ಸವ ಟೋಕನ್ ಇರುವವರಿಗೆ ಮಾತ್ರ ಪ್ರವೇಶ. ನಿಗದಿತ ಸಮಯಕ್ಕೆ ಬನ್ನಿ; ಈ ದಿನಗಳಲ್ಲಿ ಟೋಕನ್ ಇಲ್ಲದೆ ಪ್ರವೇಶವಿಲ್ಲ.")}</div>
      </div>
      <div className="flex items-start gap-3">
        <strong className="shrink-0 rounded-xl bg-emerald-100 px-2 py-1 text-sm text-emerald-950">22–29 {dec}</strong>
        <div><strong>{tr("Free Sarva Darshan: you can join the queue without a token.", "ఉచిత సర్వదర్శనం: టోకెన్ లేకుండా క్యూలో చేరవచ్చు.", "ಉಚಿತ ಸರ್ವದರ್ಶನ: ಟೋಕನ್ ಇಲ್ಲದೆಯೂ ಸರದಿಗೆ ಸೇರಬಹುದು.")}</strong></div>
      </div>
      <a className="inline-block text-sm font-bold" href={notice}>{tr("TTD festival notice", "టీటీడీ ప్రకటన", "ಟಿಟಿಡಿ ಪ್ರಕಟಣೆ")} · 17 {dec} 2026 ↗</a>
      <div className="rounded-2xl bg-amber-50 p-4 text-amber-950">
        <strong>{tr("How busy is Tirumala?", "తిరుమలలో రద్దీ ఎలా ఉంది?", "ತಿರುಮಲದಲ್ಲಿ ಜನದಟ್ಟಣೆ ಎಷ್ಟಿದೆ?")}</strong>
        <p className="my-2 text-sm">{tr("TTD planned darshan for 8.34 lakh pilgrims over ten days. That is a target, not a headcount or queue estimate.",
          "పది రోజుల్లో 8.34 లక్షల మందికి దర్శనం కల్పించాలని టీటీడీ ప్రణాళిక. ఇది లక్ష్యం మాత్రమే; మొత్తం హాజరు లేదా క్యూ అంచనా కాదు.",
          "ಹತ್ತು ದಿನಗಳಲ್ಲಿ 8.34 ಲಕ್ಷ ಮಂದಿಗೆ ದರ್ಶನ ನೀಡುವುದು ಟಿಟಿಡಿಯ ಗುರಿ. ಇದು ಹಾಜರಾತಿ ಅಥವಾ ಸರದಿಯ ಅಂದಾಜು ಅಲ್ಲ.")}</p>
        <p data-testid="dwara-crowd-report" className="my-2 text-sm">{tr(
          "20 Dec TTD report: approximately 8–10 hours at the time of the report. TTD did not identify which category of queue this was. This is not a live wait, a wait for your slot, or permission to enter without a token.",
          "డిసెంబర్ 20 టీటీడీ నివేదిక: నివేదిక సమయానికి సుమారు 8–10 గంటలు. ఇది ఏ రకం క్యూ అనేది టీటీడీ పేర్కొనలేదు. ఇది ప్రస్తుత నిరీక్షణ సమయం కాదు, మీ స్లాట్‌కు వర్తించే అంచనా కాదు, టోకెన్ లేకుండా ప్రవేశానికి అనుమతి కాదు.",
          "ಡಿಸೆಂಬರ್ 20ರ ಟಿಟಿಡಿ ವರದಿ: ವರದಿಯ ಸಮಯದಲ್ಲಿ ಸುಮಾರು 8–10 ಗಂಟೆಗಳು. ಅದು ಯಾವ ಸರದಿ ಎಂಬುದನ್ನು ಟಿಟಿಡಿ ತಿಳಿಸಿಲ್ಲ. ಇದು ಈಗಿನ ಕಾಯುವ ಅವಧಿಯಲ್ಲ, ನಿಮ್ಮ ಸಮಯದ ಸ್ಲಾಟ್‌ನ ಅಂದಾಜಲ್ಲ, ಟೋಕನ್ ಇಲ್ಲದೆ ಪ್ರವೇಶಿಸಲು ಅನುಮತಿಯೂ ಅಲ್ಲ.")}{" "}
          <a className="font-bold" href={crowdReport}>{tr("Read the 20 Dec report", "డిసెంబర్ 20 నివేదిక", "ಡಿಸೆಂಬರ್ 20ರ ವರದಿ")} ↗</a></p>
        <a className="font-bold" href={queues}>{tr("Check TTD queue reports", "టీటీడీ రద్దీ నివేదికలు చూడండి", "ಟಿಟಿಡಿ ಸರದಿ ವರದಿ ನೋಡಿ")} ↗</a>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><strong className="text-emerald-800">{tr("Do", "చేయాల్సినవి", "ಮಾಡಬೇಕಾದವು")}</strong>
          <div>{tr("Wear clean clothes, keep quiet inside the temple and wait your turn.", "శుభ్రమైన దుస్తులు ధరించండి. ఆలయంలో మౌనం పాటించండి. క్యూలో మీ వంతు వరకు వేచి ఉండండి.", "ಸ್ವಚ್ಛ ಬಟ್ಟೆ ಧರಿಸಿ. ದೇವಾಲಯದಲ್ಲಿ ಮೌನ ಪಾಲಿಸಿ. ಸರದಿಯಲ್ಲಿ ನಿಮ್ಮ ಪಾಳಿಗಾಗಿ ಕಾಯಿರಿ.")}</div></div>
        <div><strong className="text-red-800">{tr("Don’t", "చేయకూడనివి", "ಮಾಡಬಾರದವು")}</strong>
          <div>{tr("Avoid brokers for rooms or darshan. Leave footwear outside the temple premises.", "గదులు, దర్శనం కోసం దళారులను ఆశ్రయించవద్దు. ఆలయ పరిసరాల్లో చెప్పులు ధరించవద్దు.", "ಕೊಠಡಿ ಅಥವಾ ದರ್ಶನಕ್ಕಾಗಿ ದಲ್ಲಾಳಿಗಳನ್ನು ಸಂಪರ್ಕಿಸಬೇಡಿ. ದೇವಾಲಯದ ಆವರಣದಲ್ಲಿ ಪಾದರಕ್ಷೆ ಧರಿಸಬೇಡಿ.")}</div></div>
      </div>
      <a className="inline-block text-sm font-bold" href={rules}>{tr("All TTD do’s and don’ts", "టీటీడీ సూచనలన్నీ చూడండి", "ಟಿಟಿಡಿಯ ಎಲ್ಲ ಸೂಚನೆಗಳು")} ↗</a>
    </div>
  </section>;
}
