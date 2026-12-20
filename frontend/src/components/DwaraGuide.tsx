import { useLang } from "../i18n";

const notice = "https://news.tirumala.org/elaborate-arrangements-in-offing-for-vaikuntha-dwara-darshanams-eo/";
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
          {tr("Arrive only at the time on your ticket or token.", "టికెట్ లేదా టోకెన్‌పై ఉన్న సమయానికే రండి.", "ಟಿಕೆಟ್ ಅಥವಾ ಟೋಕನ್‌ನಲ್ಲಿ ನೀಡಿದ ಸಮಯಕ್ಕೆ ಮಾತ್ರ ಬನ್ನಿ.")}</div>
      </div>
      <div className="flex items-start gap-3">
        <strong className="shrink-0 rounded-xl bg-emerald-100 px-2 py-1 text-sm text-emerald-950">22–29 {dec}</strong>
        <div><strong>{tr("No token? You can join the queue.", "టోకెన్ లేకున్నా క్యూలో చేరవచ్చు.", "ಟೋಕನ್ ಇಲ್ಲದಿದ್ದರೂ ಸರದಿ ಸೇರಬಹುದು.")}</strong></div>
      </div>
      <a className="inline-block text-sm font-bold" href={notice}>{tr("TTD festival notice", "టీటీడీ ప్రకటన", "ಟಿಟಿಡಿ ಪ್ರಕಟಣೆ")} · 10 {dec} 2026 ↗</a>
      <div className="rounded-2xl bg-amber-50 p-4 text-amber-950">
        <strong>{tr("How busy is Tirumala?", "తిరుమలలో రద్దీ ఎలా ఉంది?", "ತಿರುಮಲದಲ್ಲಿ ಜನದಟ್ಟಣೆ ಎಷ್ಟಿದೆ?")}</strong>
        <div className="my-2 text-sm">{tr("TTD planned for 8.34 lakh pilgrims over 10 days. For a wait estimate, check the date and queue type in TTD’s report. This page has no live wait time.",
          "పది రోజుల్లో 8.34 లక్షల మందికి దర్శనం కల్పించాలని టీటీడీ ప్రణాళిక. ఇక్కడ ప్రత్యక్ష సమాచారం లేదు. వేచి ఉండే సమయం కోసం టీటీడీ నివేదికలో తేదీ, క్యూ రకం చూడండి.",
          "ಹತ್ತು ದಿನಗಳಲ್ಲಿ 8.34 ಲಕ್ಷ ಮಂದಿಗೆ ದರ್ಶನ ಕಲ್ಪಿಸಲು ಟಿಟಿಡಿ ಯೋಜಿಸಿದೆ. ಇಲ್ಲಿ ನೇರ ಮಾಹಿತಿ ಇಲ್ಲ. ಕಾಯುವ ಅವಧಿಗಾಗಿ ಟಿಟಿಡಿ ವರದಿಯಲ್ಲಿ ದಿನಾಂಕ ಮತ್ತು ಸರದಿ ಪ್ರಕಾರ ಪರಿಶೀಲಿಸಿ.")}</div>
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
