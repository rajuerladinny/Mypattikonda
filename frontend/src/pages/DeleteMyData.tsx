import { forApp } from "../inApp";
import { hiddenPeople, showPerson } from "../components/posting";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { clearSearches, hasRecentSearches } from "../components/recentSearches";
import { forgetLocation, remembersLocation } from "../components/savedLocation";
import { useWords } from "../components/stockText";
import { currentPush, pushSupported, stopPush } from "../push";
import { useTitle } from "../util";

/* Delete my data: what is on this phone, what people can remove themselves, and a request for the rest. An editor calls
   the number before anything is deleted, because anyone can type someone else's number (backend/app/routers/data_requests.py). */

export function DeleteMyData() {
  const { w } = useWords();
  const title = w("Delete my data", "నా వివరాలు తొలగించండి", "ನನ್ನ ಮಾಹಿತಿ ಅಳಿಸಿ");
  useTitle(title);
  const own = forApp<[string, string]>([
    ["/board/manage", w("Community board post", "కమ్యూనిటీ బోర్డు పోస్ట్", "ಸಮುದಾಯ ಫಲಕದ ಪೋಸ್ಟ್")],
    ["/property/manage", w("House, plot or rental post", "ఇల్లు, స్థలం లేదా అద్దె పోస్ట్", "ಮನೆ, ನಿವೇಶನ ಅಥವಾ ಬಾಡಿಗೆ ಪೋಸ್ಟ್")],
    ["/wishes", w("Birthday wish or condolence", "శుభాకాంక్ష లేదా శ్రద్ధాంజలి", "ಶುಭಾಶಯ ಅಥವಾ ಶ್ರದ್ಧಾಂಜಲಿ")],
    ["/local-news", w("Local news story", "స్థానిక వార్త", "ಸ್ಥಳೀಯ ಸುದ್ದಿ")],
    ["/issues/mine", w("Local issue report", "స్థానిక సమస్య నివేదిక", "ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಯ ವರದಿ")],
    ["/blood", w("Blood donor list", "రక్తదాతల జాబితా", "ರಕ್ತದಾನಿಗಳ ಪಟ್ಟಿ")],
    ["/invite", w("Invite link", "ఆహ్వాన లింక్", "ಆಹ್ವಾನ ಲಿಂಕ್")],
  ]);
  return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 20, paddingBottom: 40 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{w("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / <Link to="/privacy">{w("Privacy", "గోప్యత", "ಗೌಪ್ಯತೆ")}</Link> / {title}</nav>
      <h1>{title}</h1>

      <h2>{w("On this phone", "ఈ ఫోన్‌లో", "ಈ ಫೋನ್‌ನಲ್ಲಿ")}</h2>
      <OnThisPhone />

      <h2>{w("Remove it yourself, right now", "మీరే ఇప్పుడే తీసేయండి", "ನೀವೇ ಈಗಲೇ ತೆಗೆದುಹಾಕಿ")}</h2>
      <p>{w("Use the reference and code you got when you posted. A post you remove disappears from the site at once and is deleted for good 90 days later.",
        "పోస్ట్ చేసినప్పుడు వచ్చిన రిఫరెన్స్, కోడ్ వాడండి. మీరు తీసేసిన పోస్ట్ వెంటనే సైట్ నుండి మాయమవుతుంది, 90 రోజుల తర్వాత శాశ్వతంగా తొలగిపోతుంది.",
        "ಪೋಸ್ಟ್ ಮಾಡಿದಾಗ ಸಿಕ್ಕ ಉಲ್ಲೇಖ ಮತ್ತು ಕೋಡ್ ಬಳಸಿ. ನೀವು ತೆಗೆದ ಪೋಸ್ಟ್ ತಕ್ಷಣ ಸೈಟ್‌ನಿಂದ ಮಾಯವಾಗುತ್ತದೆ, 90 ದಿನಗಳ ನಂತರ ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲಾಗುತ್ತದೆ.")}</p>
      <ul>{own.map(([to, text]) => <li key={to}><Link to={to}>{text}</Link></li>)}</ul>

      <h2 id="ask">{w("Ask us to delete everything", "అన్నీ తొలగించమని అడగండి", "ಎಲ್ಲವನ್ನೂ ಅಳಿಸಲು ಕೇಳಿ")}</h2>
      <AskUs />
    </div>
  );
}

function OnThisPhone() {
  const { w } = useWords();
  const [hidden, setHidden] = useState(hiddenPeople);
  const [alerts, setAlerts] = useState<"none" | "on" | "off">("none");
  const [place, setPlace] = useState<"none" | "on" | "off">(() => (remembersLocation() ? "on" : "none"));
  const [searches, setSearches] = useState<"none" | "on" | "off">(() => (hasRecentSearches() ? "on" : "none"));
  useEffect(() => { if (pushSupported()) currentPush().then((s) => { if (s) setAlerts("on"); }).catch(() => undefined); }, []);
  const stop = useMutation({ mutationFn: stopPush, onSuccess: () => setAlerts("off") });
  return (
    <div className="panel panel-mist" style={{ marginBottom: 28 }} data-testid="on-this-phone">
      <p className="mt-0">🔔 {alerts === "off" ? <span role="status">{w("Alerts are off. This phone's alert address is deleted.", "అలర్ట్స్ ఆగిపోయాయి. ఈ ఫోన్ అలర్ట్ చిరునామా తొలగించాం.", "ಎಚ್ಚರಿಕೆಗಳು ನಿಂತಿವೆ. ಈ ಫೋನ್‌ನ ಎಚ್ಚರಿಕೆ ವಿಳಾಸ ಅಳಿಸಲಾಗಿದೆ.")}</span>
        : alerts === "on" ? <>{w("This phone gets alerts.", "ఈ ఫోన్‌కు అలర్ట్స్ వస్తున్నాయి.", "ಈ ಫೋನ್‌ಗೆ ಎಚ್ಚರಿಕೆಗಳು ಬರುತ್ತಿವೆ.")}{" "}
          <button type="button" className="btn btn-quiet btn-small" disabled={stop.isPending} onClick={() => stop.mutate()}>{w("Stop all alerts", "అలర్ట్స్ అన్నీ ఆపండి", "ಎಲ್ಲ ಎಚ್ಚರಿಕೆ ನಿಲ್ಲಿಸಿ")}</button></>
          : w("This phone doesn't get alerts from us.", "ఈ ఫోన్‌కు మా నుండి అలర్ట్స్ రావడం లేదు.", "ಈ ಫೋನ್‌ಗೆ ನಮ್ಮಿಂದ ಎಚ್ಚರಿಕೆಗಳು ಬರುತ್ತಿಲ್ಲ.")}</p>
      {stop.isError && <p className="error-box" role="alert">{w("That didn't work. Check your internet and try again.", "అది జరగలేదు. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.", "ಅದು ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ನೋಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
      <p>📍 {place === "off" ? <span role="status">{w("Your location is forgotten.", "మీ లొకేషన్ మర్చిపోయాం.", "ನಿಮ್ಮ ಸ್ಥಳ ಮರೆತಿದ್ದೇವೆ.")}</span>
        : place === "on" ? <>{w("This phone remembers your location for nearby lists.", "దగ్గరి జాబితాల కోసం ఈ ఫోన్ మీ లొకేషన్ గుర్తుంచుకుంది.", "ಹತ್ತಿರದ ಪಟ್ಟಿಗಳಿಗಾಗಿ ಈ ಫೋನ್ ನಿಮ್ಮ ಸ್ಥಳ ನೆನಪಿಟ್ಟುಕೊಂಡಿದೆ.")}{" "}
          <button type="button" className="btn btn-quiet btn-small" onClick={() => { forgetLocation(); setPlace("off"); }}>{w("Forget my location", "నా లొకేషన్ మర్చిపోండి", "ನನ್ನ ಸ್ಥಳ ಮರೆತುಬಿಡಿ")}</button></>
          : w("This phone doesn't remember your location.", "ఈ ఫోన్ మీ లొకేషన్ గుర్తుంచుకోలేదు.", "ಈ ಫೋನ್ ನಿಮ್ಮ ಸ್ಥಳ ನೆನಪಿಟ್ಟುಕೊಂಡಿಲ್ಲ.")}</p>
      <p>🔎 {searches === "off" ? <span role="status">{w("Your recent searches are cleared.", "మీ పాత శోధనలు తీసేశాం.", "ನಿಮ್ಮ ಹಿಂದಿನ ಹುಡುಕಾಟಗಳನ್ನು ಅಳಿಸಿದ್ದೇವೆ.")}</span>
        : searches === "on" ? <>{w("This phone remembers your last few searches.", "ఈ ఫోన్ మీ చివరి కొన్ని శోధనలు గుర్తుంచుకుంది.", "ಈ ಫೋನ್ ನಿಮ್ಮ ಕೊನೆಯ ಕೆಲವು ಹುಡುಕಾಟ ನೆನಪಿಟ್ಟುಕೊಂಡಿದೆ.")}{" "}
          <button type="button" className="btn btn-quiet btn-small" onClick={() => { clearSearches(); setSearches("off"); }}>{w("Clear my searches", "నా శోధనలు తీసేయండి", "ನನ್ನ ಹುಡುಕಾಟ ಅಳಿಸಿ")}</button></>
          : w("This phone doesn't remember any searches.", "ఈ ఫోన్ శోధనలేవీ గుర్తుంచుకోలేదు.", "ಈ ಫೋನ್ ಯಾವುದೇ ಹುಡುಕಾಟ ನೆನಪಿಟ್ಟುಕೊಂಡಿಲ್ಲ.")}</p>
      <p data-testid="hidden-people">🙈 {hidden.length ? <>{w(`People and posts you hid on this phone: ${hidden.length}.`, `ఈ ఫోన్‌లో మీరు దాచిన వ్యక్తులు, పోస్టులు: ${hidden.length}.`, `ಈ ಫೋನ್‌ನಲ್ಲಿ ನೀವು ಮರೆಮಾಡಿದ ವ್ಯಕ್ತಿಗಳು, ಪೋಸ್ಟ್‌ಗಳು: ${hidden.length}.`)}{" "}
        {hidden.map((x) => <button key={x.tag} type="button" className="btn btn-quiet btn-small" onClick={() => { showPerson(x.tag); setHidden(hiddenPeople()); }}>{w("Show again", "మళ్ళీ చూపించండి", "ಮತ್ತೆ ತೋರಿಸಿ")}: {x.name || w("no name", "పేరు లేదు", "ಹೆಸರಿಲ್ಲ")}</button>)}</>
        : w("You haven't hidden anyone's posts on this phone.", "ఈ ఫోన్‌లో మీరు ఎవరి పోస్టులూ దాచలేదు.", "ಈ ಫೋನ್‌ನಲ್ಲಿ ನೀವು ಯಾರ ಪೋಸ್ಟ್‌ಗಳನ್ನೂ ಮರೆಮಾಡಿಲ್ಲ.")}</p>
      <p className="small muted mb-0">{w("To stop the site asking for your location or sending alerts at all, block them for this site in your browser's settings.",
        "సైట్ మీ లొకేషన్ అడగకుండా, అలర్ట్స్ పంపకుండా పూర్తిగా ఆపడానికి, బ్రౌజర్ సెట్టింగ్స్‌లో ఈ సైట్‌కు వాటిని బ్లాక్ చేయండి.",
        "ಸೈಟ್ ನಿಮ್ಮ ಸ್ಥಳ ಕೇಳದಂತೆ, ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸದಂತೆ ಪೂರ್ತಿ ನಿಲ್ಲಿಸಲು, ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಈ ಸೈಟ್‌ಗೆ ಅವನ್ನು ಬ್ಲಾಕ್ ಮಾಡಿ.")}</p>
    </div>
  );
}

function AskUs() {
  const { w } = useWords();
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [website, setWebsite] = useState("");
  const m = useMutation({ mutationFn: () => request("/data-requests", { body: { phone, note: note || null, website: website || null } }) });
  if (m.isSuccess) return (
    <p className="success" role="status">{w("Thank you. We will call that number to check it is yours. Nothing is deleted before the call.",
      "ధన్యవాదాలు. అది మీ నంబరేనా అని చూడటానికి ఆ నంబర్‌కు ఫోన్ చేస్తాం. ఫోన్ చేసే వరకు ఏదీ తొలగించం.",
      "ಧನ್ಯವಾದಗಳು. ಅದು ನಿಮ್ಮದೇ ಸಂಖ್ಯೆ ಎಂದು ಖಚಿತಪಡಿಸಲು ಆ ಸಂಖ್ಯೆಗೆ ಕರೆ ಮಾಡುತ್ತೇವೆ. ಕರೆಗೆ ಮೊದಲು ಏನನ್ನೂ ಅಳಿಸುವುದಿಲ್ಲ.")}</p>);
  return (
    <>
      <ol>
        <li>{w("Give us the mobile number you used on this site.", "ఈ సైట్‌లో మీరు ఇచ్చిన మొబైల్ నంబర్ చెప్పండి.", "ಈ ಸೈಟ್‌ನಲ್ಲಿ ನೀವು ಕೊಟ್ಟ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ತಿಳಿಸಿ.")}</li>
        <li>{w("We call it, so nobody else can delete your things.", "వేరెవరూ మీవి తొలగించకుండా, మేము ఆ నంబర్‌కు ఫోన్ చేస్తాం.", "ಬೇರೆ ಯಾರೂ ನಿಮ್ಮದನ್ನು ಅಳಿಸದಂತೆ, ನಾವು ಆ ಸಂಖ್ಯೆಗೆ ಕರೆ ಮಾಡುತ್ತೇವೆ.")}</li>
        <li>{w("We delete everything kept under it. Our backups are gone about 30 days later.", "దానిపై ఉన్నవన్నీ తొలగిస్తాం. మా బ్యాకప్‌ల నుండి సుమారు 30 రోజుల తర్వాత పోతాయి.", "ಅದರ ಅಡಿಯಲ್ಲಿರುವ ಎಲ್ಲವನ್ನೂ ಅಳಿಸುತ್ತೇವೆ. ನಮ್ಮ ಬ್ಯಾಕಪ್‌ಗಳಿಂದ ಸುಮಾರು 30 ದಿನಗಳ ನಂತರ ಹೋಗುತ್ತದೆ.")}</li>
      </ol>
      <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <div className="field"><label htmlFor="dd-phone">{w("Your mobile number", "మీ మొబైల్ నంబర్", "ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ")}</label>
          <input id="dd-phone" className="input" type="tel" autoComplete="tel" maxLength={20} required value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <div className="field"><label htmlFor="dd-note">{w("Anything without your number? (optional)", "మీ నంబర్ లేనివి ఏమైనా ఉన్నాయా? (ఐచ్ఛికం)", "ನಿಮ್ಮ ಸಂಖ್ಯೆ ಇಲ್ಲದವು ಏನಾದರೂ ಇವೆಯೇ? (ಐಚ್ಛಿಕ)")}</label>
          <textarea id="dd-note" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby="dd-help" />
          <p id="dd-help" className="help">{w("For example a question, an answer, a contest photo, or something about you that someone else posted. Paste its link or reference.",
            "ఉదాహరణకు ప్రశ్న, జవాబు, పోటీ ఫోటో, లేదా మీ గురించి వేరొకరు పెట్టినది. దాని లింక్ లేదా రిఫరెన్స్ ఇవ్వండి.",
            "ಉದಾಹರಣೆಗೆ ಪ್ರಶ್ನೆ, ಉತ್ತರ, ಸ್ಪರ್ಧೆಯ ಫೋಟೋ, ಅಥವಾ ನಿಮ್ಮ ಬಗ್ಗೆ ಬೇರೆಯವರು ಹಾಕಿದ್ದು. ಅದರ ಲಿಂಕ್ ಅಥವಾ ಉಲ್ಲೇಖ ಕೊಡಿ.")}</p></div>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={website} onChange={(e) => setWebsite(e.target.value)} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{w("Ask us to delete it", "తొలగించమని అడగండి", "ಅಳಿಸಲು ಕೇಳಿ")}</button></div>
        <p className="small muted">🔒 {w("Your number is stored encrypted, used only for this call, and deleted once the request is closed.",
          "మీ నంబర్‌ను ఎన్‌క్రిప్ట్ చేసి ఉంచుతాం, ఈ ఫోన్ కోసమే వాడతాం, పని పూర్తయ్యాక తొలగిస్తాం.",
          "ನಿಮ್ಮ ಸಂಖ್ಯೆಯನ್ನು ಎನ್‌ಕ್ರಿಪ್ಟ್ ಮಾಡಿ ಇಡುತ್ತೇವೆ, ಈ ಕರೆಗೆ ಮಾತ್ರ ಬಳಸುತ್ತೇವೆ, ಕೆಲಸ ಮುಗಿದ ನಂತರ ಅಳಿಸುತ್ತೇವೆ.")}</p>
      </form>
    </>
  );
}
