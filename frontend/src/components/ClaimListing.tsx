import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";

/** "Is this your business?": the owner asks to manage the listing. An editor calls them before anything changes.
    `to` is the address the claim is sent to; `start` shows the form at once (a place on the map list, pages/YourShop.tsx). */
export function ClaimListing({ to, start = false }: { to: string; start?: boolean }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const [open, setOpen] = useState(start);
  const [f, setF] = useState({ name: "", role: "owner", phone: "", note: "", website: "" });
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (done) return <p className="small" role="status" style={{ marginTop: 8 }}>{say("Thanks. An editor will call you to check, then send you a private link to update this page.", "ధన్యవాదాలు. ఎడిటర్ మీకు ఫోన్ చేసి తనిఖీ చేస్తారు, తర్వాత ఈ పేజీ మార్చడానికి ప్రైవేట్ లింక్ పంపుతారు.", "ಧನ್ಯವಾದ. ಸಂಪಾದಕರು ನಿಮಗೆ ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸುತ್ತಾರೆ, ನಂತರ ಈ ಪುಟ ಬದಲಿಸಲು ಖಾಸಗಿ ಲಿಂಕ್ ಕಳುಹಿಸುತ್ತಾರೆ.")}</p>;
  if (!open) return <p className="small" style={{ marginTop: 8, marginBottom: 0 }}>
    {say("Is this your business?", "ఇది మీ వ్యాపారమా?", "ಇದು ನಿಮ್ಮ ವ್ಯಾಪಾರವೇ?")}{" "}
    <button type="button" className="linkish small" onClick={() => setOpen(true)}>{say("Claim it for free", "ఉచితంగా క్లెయిమ్ చేయండి", "ಉಚಿತವಾಗಿ ಕ್ಲೈಮ್ ಮಾಡಿ")}</button></p>;
  const send = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await request(to, { body: { ...f, note: f.note || null } });
      setDone(true);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="panel panel-mist" style={{ marginTop: 10 }} onSubmit={send}>
      <p className="small" style={{ marginTop: 0 }}><strong>{say("Claim this listing", "ఈ లిస్టింగ్ క్లెయిమ్ చేయండి", "ಈ ಪಟ್ಟಿಯನ್ನು ಕ್ಲೈಮ್ ಮಾಡಿ")}</strong><br />
        {say("Free. Your number is seen only by editors, never on the site. A payment never buys a ✓ badge.", "ఉచితం. మీ నంబర్ ఎడిటర్లకు మాత్రమే కనిపిస్తుంది, సైట్‌లో ఎప్పుడూ కాదు. డబ్బు కట్టినా ✓ గుర్తు రాదు.", "ಉಚಿತ. ನಿಮ್ಮ ಸಂಖ್ಯೆ ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ, ಸೈಟ್‌ನಲ್ಲಿ ಎಂದೂ ಇಲ್ಲ. ಹಣ ಕೊಟ್ಟರೆ ✓ ಗುರುತು ಸಿಗುವುದಿಲ್ಲ.")}</p>
      <div className="field"><label htmlFor="cl-name">{say("Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು")}</label>
        <input id="cl-name" className="input" required minLength={2} maxLength={80} value={f.name} onChange={set("name")} /></div>
      <div className="field"><label htmlFor="cl-role">{say("You are the", "మీరు", "ನೀವು")}</label>
        <select id="cl-role" className="input" value={f.role} onChange={set("role")}>
          <option value="owner">{say("Owner", "యజమాని", "ಮಾಲೀಕರು")}</option>
          <option value="manager">{say("Manager", "మేనేజర్", "ವ್ಯವಸ್ಥಾಪಕರು")}</option>
          <option value="family">{say("Owner's family", "యజమాని కుటుంబం", "ಮಾಲೀಕರ ಕುಟುಂಬ")}</option>
          <option value="staff">{say("Staff", "సిబ్బంది", "ಸಿಬ್ಬಂದಿ")}</option>
        </select></div>
      <div className="field"><label htmlFor="cl-phone">{say("Mobile number", "మొబైల్ నంబర్", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ")}</label>
        <input id="cl-phone" className="input" type="tel" inputMode="tel" required maxLength={20} value={f.phone} onChange={set("phone")} /></div>
      <div className="field"><label htmlFor="cl-note">{say("Anything we should know (optional)", "మాకు తెలియాల్సింది (ఐచ్ఛికం)", "ನಮಗೆ ತಿಳಿಯಬೇಕಾದದ್ದು (ಐಚ್ಛಿಕ)")}</label>
        <textarea id="cl-note" className="input" rows={2} maxLength={500} value={f.note} onChange={set("note")} /></div>
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp" value={f.website} onChange={set("website")} />
      {err && <p className="error-box" role="alert">{err}</p>}
      <div className="btn-row"><button className="btn btn-small" disabled={busy}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button>
        {!start && <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{say("Cancel", "రద్దు", "ರದ್ದು")}</button>}</div>
    </form>
  );
}
