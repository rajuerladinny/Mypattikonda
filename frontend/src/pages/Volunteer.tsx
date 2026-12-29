import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

const LANGS: [string, string][] = [["te", "తెలుగు"], ["kn", "ಕನ್ನಡ"], ["en", "English"], ["hi", "हिन्दी"], ["ur", "اردو"]];

/** "Become your town's editor": an offer to help, read only by the site's admins, who call back. */
export function Volunteer() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  useTitle(say("Become your town's editor", "మీ ఊరి ఎడిటర్ అవ్వండి", "ನಿಮ್ಮ ಊರಿನ ಸಂಪಾದಕರಾಗಿ"));
  const info = useQuery({ queryKey: ["volunteer"], queryFn: () => request<{ town: string; town_te: string; has_editor: boolean }>("/volunteer") });
  const [f, setF] = useState({ name: "", phone: "", email: "", hours: "1-2", about: "", website: "" });
  const { town: here } = useOoru();
  const far = here.second_lang === "hi"; // a Hindi-speaking city: Telugu and Kannada aren't needed there
  const [langs, setLangs] = useState<string[]>([far ? "en" : lang === "kn" ? "kn" : "te"]);
  const [consent, setConsent] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: () => request("/volunteer", { body: { ...f, email: f.email || null, website: f.website || null, languages: langs, consent } }) });
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  const town = info.data ? (lang === "en" ? info.data.town : info.data.town_te || info.data.town) : "";

  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.5rem" }}>{say("Thank you! We'll call you within a week.", "ధన్యవాదాలు! వారంలోపు మీకు ఫోన్ చేస్తాం.", "ಧನ್ಯವಾದ! ವಾರದೊಳಗೆ ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತೇವೆ.")}</h1>
        <p>{say("Meanwhile, you can already help: check places and add missing shops.", "ఈలోగా మీరు ఇప్పటికే సాయం చేయవచ్చు: స్థలాలను సరిచూడండి, లేని దుకాణాలు చేర్చండి.", "ಅಷ್ಟರಲ್ಲಿ ನೀವು ಈಗಲೇ ಸಹಾಯ ಮಾಡಬಹುದು: ಸ್ಥಳಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ಇಲ್ಲದ ಅಂಗಡಿಗಳನ್ನು ಸೇರಿಸಿ.")}</p>
        <div className="btn-row"><Link className="btn" to="/help-check">🧐 {say("Help check", "సరిచూడండి", "ಪರಿಶೀಲಿಸಿ")}</Link><Link className="btn btn-secondary" to="/add-place">➕ {say("Add a shop", "దుకాణం చేర్చండి", "ಅಂಗಡಿ ಸೇರಿಸಿ")}</Link></div>
      </div>
    </div>
  );

  return (
    <div className="wrap" style={{ maxWidth: 680 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {say("Become an editor", "ఎడిటర్ అవ్వండి", "ಸಂಪಾದಕರಾಗಿ")}</nav>
      <h1>✍️ {say(`Become ${town || "your town"}'s editor`, `${town || "మీ ఊరి"} ఎడిటర్ అవ్వండి`, `${town || "ನಿಮ್ಮ ಊರಿನ"} ಸಂಪಾದಕರಾಗಿ`)}</h1>
      {info.data && !info.data.has_editor && <p className="notice notice-info">{say(`${info.data.town} doesn't have its own editor yet. Be the first.`, `${town}కు ఇంకా సొంత ఎడిటర్ లేరు. మొదటివారు మీరే అవ్వండి.`, `${town}ಗೆ ಇನ್ನೂ ಸ್ವಂತ ಸಂಪಾದಕರಿಲ್ಲ. ಮೊದಲಿಗರಾಗಿ.`)}</p>}
      <div className="panel panel-mist">
        <p style={{ marginTop: 0 }}><strong>{say("What an editor does", "ఎడిటర్ ఏం చేస్తారు", "ಸಂಪಾದಕರು ಏನು ಮಾಡುತ್ತಾರೆ")}</strong></p>
        <ul style={{ margin: 0 }}>
          <li>{say("Checks shops, numbers and bus times, by phone or in person, before they go on the site.", "దుకాణాలు, నంబర్లు, బస్సు సమయాలను ఫోన్‌లో లేదా స్వయంగా సరిచూసి సైట్‌లో పెడతారు.", "ಅಂಗಡಿ, ಸಂಖ್ಯೆ, ಬಸ್ ಸಮಯಗಳನ್ನು ಫೋನ್ ಅಥವಾ ನೇರವಾಗಿ ಪರಿಶೀಲಿಸಿ ಸೈಟ್‌ಗೆ ಹಾಕುತ್ತಾರೆ.")}</li>
          <li>{say("Approves notices, wishes and local news sent by residents.", "ప్రజలు పంపిన నోటీసులు, శుభాకాంక్షలు, స్థానిక వార్తలను ఆమోదిస్తారు.", "ನಿವಾಸಿಗಳು ಕಳುಹಿಸಿದ ಸೂಚನೆ, ಶುಭಾಶಯ, ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳನ್ನು ಅನುಮೋದಿಸುತ್ತಾರೆ.")}</li>
          <li>{say("Works from a phone, an hour or two a week. The site does the rest by itself.", "ఫోన్ నుండే, వారానికి గంట రెండు గంటలు. మిగతాది సైట్ తానే చేస్తుంది.", "ಫೋನ್‌ನಿಂದಲೇ, ವಾರಕ್ಕೆ ಒಂದೆರಡು ಗಂಟೆ. ಉಳಿದದ್ದನ್ನು ಸೈಟ್ ತಾನೇ ಮಾಡುತ್ತದೆ.")}</li>
          <li>{say("Gets a share of the town's shop plans and sponsor income that they bring in.", "తాము తెచ్చిన దుకాణ ప్లాన్లు, స్పాన్సర్ ఆదాయంలో వాటా పొందుతారు.", "ತಾವು ತಂದ ಅಂಗಡಿ ಯೋಜನೆ, ಪ್ರಾಯೋಜಕ ಆದಾಯದಲ್ಲಿ ಪಾಲು ಪಡೆಯುತ್ತಾರೆ.")}</li>
        </ul>
      </div>
      <form className="form" onSubmit={submit} style={{ marginTop: 16 }}>
        <div className="field"><label htmlFor="v-name">{say("Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು")}</label>
          <input id="v-name" className="input" required minLength={2} maxLength={120} autoComplete="name" value={f.name} onChange={set("name")} /></div>
        <div className="field"><label htmlFor="v-phone">{say("Mobile number (we'll call you)", "మొబైల్ నంబర్ (మేం ఫోన్ చేస్తాం)", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (ನಾವು ಕರೆ ಮಾಡುತ್ತೇವೆ)")}</label>
          <input id="v-phone" className="input" type="tel" inputMode="tel" required maxLength={20} autoComplete="tel" value={f.phone} onChange={set("phone")} /></div>
        <div className="field"><label htmlFor="v-email">{say("Email", "ఈమెయిల్", "ಇಮೇಲ್")} <span className="muted">{say("optional", "ఐచ్ఛికం", "ಐಚ್ಛಿಕ")}</span></label>
          <input id="v-email" className="input" type="email" maxLength={255} autoComplete="email" value={f.email} onChange={set("email")} /></div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>{say("Languages you read and write", "మీరు చదివి రాసే భాషలు", "ನೀವು ಓದಿ ಬರೆಯುವ ಭಾಷೆಗಳು")}</legend>
          <div className="flex flex-wrap gap-3">{LANGS.filter(([code]) => !far || !["te", "kn"].includes(code)).map(([code, name]) => (
            <label key={code} className="flex items-center gap-1"><input type="checkbox" checked={langs.includes(code)}
              onChange={(e) => setLangs(e.target.checked ? [...langs, code] : langs.filter((x) => x !== code))} /> {name}</label>))}</div>
        </fieldset>
        <div className="field"><label htmlFor="v-hours">{say("Time you can give", "మీరు ఇవ్వగల సమయం", "ನೀವು ನೀಡಬಹುದಾದ ಸಮಯ")}</label>
          <select id="v-hours" className="input" value={f.hours} onChange={set("hours")}>
            <option value="1-2">{say("1–2 hours a week", "వారానికి 1–2 గంటలు", "ವಾರಕ್ಕೆ 1–2 ಗಂಟೆ")}</option>
            <option value="3-5">{say("3–5 hours a week", "వారానికి 3–5 గంటలు", "ವಾರಕ್ಕೆ 3–5 ಗಂಟೆ")}</option>
            <option value="6+">{say("6 hours or more", "6 గంటలు లేదా ఎక్కువ", "6 ಗಂಟೆ ಅಥವಾ ಹೆಚ್ಚು")}</option>
          </select></div>
        <div className="field"><label htmlFor="v-about">{say("A few words about you", "మీ గురించి కొన్ని మాటలు", "ನಿಮ್ಮ ಬಗ್ಗೆ ಕೆಲವು ಮಾತು")}</label>
          <textarea id="v-about" required minLength={10} maxLength={1500} style={{ minHeight: 96 }} value={f.about} onChange={set("about")}
            placeholder={say("e.g. I run a shop near the bus stand and know most traders here.", "ఉదా. బస్ స్టాండ్ దగ్గర నాకు దుకాణం ఉంది, ఇక్కడి వ్యాపారులు చాలామంది తెలుసు.", "ಉದಾ. ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ ನನ್ನ ಅಂಗಡಿ ಇದೆ, ಇಲ್ಲಿನ ವ್ಯಾಪಾರಿಗಳು ಹೆಚ್ಚಿನವರು ಗೊತ್ತು.")} /></div>
        <div aria-hidden="true" style={{ position: "absolute", left: -9999 }}><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
        <label className="consent"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{say("You may call me about this. Only the site's admins see these details; they are deleted if it doesn't go ahead.", "దీని గురించి నాకు ఫోన్ చేయవచ్చు. ఈ వివరాలు సైట్ అడ్మిన్లు మాత్రమే చూస్తారు; ముందుకు వెళ్లకపోతే తొలగిస్తారు.", "ಈ ಬಗ್ಗೆ ನನಗೆ ಕರೆ ಮಾಡಬಹುದು. ಈ ವಿವರಗಳನ್ನು ಸೈಟ್ ನಿರ್ವಾಹಕರು ಮಾತ್ರ ನೋಡುತ್ತಾರೆ; ಮುಂದುವರಿಯದಿದ್ದರೆ ಅಳಿಸಲಾಗುತ್ತದೆ.")}</span></label>
        {m.isError && <p className="field-error" role="alert">{(m.error as Error).message}</p>}
        <div><button className="btn" disabled={m.isPending || langs.length === 0}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button></div>
      </form>
    </div>
  );
}
