import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { hidePerson, showPerson, type Asked, type HiddenOne } from "./posting";

type Say = (en: string, te: string, kn: string) => string;
function useSay(): Say {
  const { lang } = useLang();
  return (en, te, kn) => (lang === "en" ? en : lang === "te" ? te : kn);
}

/** In App, on every page: the posting rules before a phone's first post, and the note with Undo after hiding someone. */
export function PostingHost() {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [hid, setHid] = useState<HiddenOne | null>(null);
  const client = useQueryClient();
  useEffect(() => {
    let timer = 0;
    const rules = (e: Event) => setAsked((e as CustomEvent<Asked>).detail);
    const people = (e: Event) => {
      const last = (e as CustomEvent<HiddenOne | undefined>).detail ?? null;
      setHid(last);
      clearTimeout(timer);
      if (last) timer = window.setTimeout(() => setHid(null), 10_000);
      void client.invalidateQueries();
    };
    window.addEventListener("mana:posting-rules", rules);
    window.addEventListener("mana:hidden-people", people);
    return () => { clearTimeout(timer); window.removeEventListener("mana:posting-rules", rules); window.removeEventListener("mana:hidden-people", people); };
  }, [client]);
  return <>
    {asked && <Rules asked={asked} done={() => setAsked(null)} />}
    {hid && <Hid one={hid} />}
  </>;
}

function Hid({ one }: { one: HiddenOne }) {
  const say = useSay();
  return (
    <div role="status" className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-2xl bg-ink px-4 py-3 text-white shadow-card">
      <span>{one.tag[0] === "p"
        ? say("This person's posts are hidden on this phone.", "ఈ వ్యక్తి పోస్టులు ఈ ఫోన్‌లో దాచాం.", "ಈ ವ್ಯಕ್ತಿಯ ಪೋಸ್ಟ್‌ಗಳನ್ನು ಈ ಫೋನ್‌ನಲ್ಲಿ ಮರೆಮಾಡಲಾಗಿದೆ.")
        : say("This post is hidden on this phone.", "ఈ పోస్ట్ ఈ ఫోన్‌లో దాచాం.", "ಈ ಪೋಸ್ಟ್ ಅನ್ನು ಈ ಫೋನ್‌ನಲ್ಲಿ ಮರೆಮಾಡಲಾಗಿದೆ.")}</span>
      <button type="button" className="btn btn-small btn-secondary" onClick={() => showPerson(one.tag)}>{say("Undo", "రద్దు చేయండి", "ರದ್ದುಮಾಡಿ")}</button>
    </div>);
}

function Rules({ asked, done }: { asked: Asked; done: () => void }) {
  const say = useSay();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  const no = () => { done(); asked.no(say("Not sent. Agree to the posting rules to send it. What you typed is still here.",
    "పంపలేదు. పంపడానికి పోస్టింగ్ నియమాలకు అంగీకరించండి. మీరు రాసింది ఇక్కడే ఉంది.", "ಕಳುಹಿಸಿಲ್ಲ. ಕಳುಹಿಸಲು ಪೋಸ್ಟ್ ನಿಯಮಗಳನ್ನು ಒಪ್ಪಿಕೊಳ್ಳಿ. ನೀವು ಬರೆದದ್ದು ಇಲ್ಲೇ ಇದೆ.")); };
  const list: [string, string][] = [
    ["✅", say("Post only what is true, and only what is yours to share.", "నిజమైనవి, మీరు పంచుకోదగినవి మాత్రమే పెట్టండి.", "ನಿಜವಾದದ್ದನ್ನು, ನೀವು ಹಂಚಿಕೊಳ್ಳಬಹುದಾದದ್ದನ್ನು ಮಾತ್ರ ಹಾಕಿ.")],
    ["🚫", say("No abuse, hate, threats or adult content.", "దూషణ, ద్వేషం, బెదిరింపులు, అశ్లీలం వద్దు.", "ನಿಂದನೆ, ದ್ವೇಷ, ಬೆದರಿಕೆ, ಅಶ್ಲೀಲ ವಿಷಯ ಬೇಡ.")],
    ["💸", say("No scams, no asking for money in advance, nothing illegal.", "మోసాలు, ముందుగా డబ్బు అడగడం, చట్టవిరుద్ధమైనవి వద్దు.", "ಮೋಸ, ಮುಂಗಡ ಹಣ ಕೇಳುವುದು, ಕಾನೂನುಬಾಹಿರವಾದದ್ದು ಬೇಡ.")],
    ["🔒", say("No one else's private details or photos without their permission.", "అనుమతి లేకుండా ఇతరుల వ్యక్తిగత వివరాలు, ఫోటోలు వద్దు.", "ಅನುಮತಿ ಇಲ್ಲದೆ ಇತರರ ಖಾಸಗಿ ವಿವರ, ಫೋಟೋ ಬೇಡ.")],
  ];
  return (
    <dialog ref={box} aria-labelledby="rules-h" data-testid="posting-rules" onCancel={(e) => { e.preventDefault(); no(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border-0 bg-white p-5 text-ink shadow-card backdrop:bg-black/50">
      <h2 id="rules-h" style={{ marginTop: 0 }}>{say("Before you post", "పోస్ట్ చేసే ముందు", "ಪೋಸ್ಟ್ ಮಾಡುವ ಮೊದಲು")}</h2>
      <ul className="m-0 grid list-none gap-3 p-0">{list.map(([icon, text]) => <li key={icon} className="flex gap-3"><span aria-hidden="true">{icon}</span><span>{text}</span></li>)}</ul>
      <p className="small muted" style={{ margin: "16px 0" }}>{say("Posts that break these rules are taken down. ", "ఈ నియమాలు పాటించని పోస్టులు తీసేస్తాం. ", "ಈ ನಿಯಮ ಮೀರಿದ ಪೋಸ್ಟ್‌ಗಳನ್ನು ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ. ")}
        <Link to="/terms" target="_blank">{say("Read the full terms", "పూర్తి నిబంధనలు చదవండి", "ಪೂರ್ಣ ನಿಯಮಗಳನ್ನು ಓದಿ")}</Link></p>
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => { done(); asked.yes(); }}>{say("I agree, send it", "అంగీకరిస్తున్నాను, పంపండి", "ಒಪ್ಪುತ್ತೇನೆ, ಕಳುಹಿಸಿ")}</button>
        <button type="button" className="btn btn-quiet" onClick={no}>{say("Not now", "ఇప్పుడు కాదు", "ಈಗ ಬೇಡ")}</button>
      </div>
    </dialog>);
}

/** Next to "Report" on what a person posted. */
export function HidePerson({ author, name }: { author?: string | null; name?: string | null }) {
  const say = useSay();
  if (!author) return null;
  return (
    <button type="button" className="link-btn small" onClick={() => hidePerson({ tag: author, name: name ?? "" })}>🙈 {author[0] === "p"
      ? say("Hide this person's posts", "ఈ వ్యక్తి పోస్టులు దాచండి", "ಈ ವ್ಯಕ್ತಿಯ ಪೋಸ್ಟ್‌ಗಳನ್ನು ಮರೆಮಾಡಿ")
      : say("Hide this post", "ఈ పోస్ట్ దాచండి", "ಈ ಪೋಸ್ಟ್ ಮರೆಮಾಡಿ")}</button>);
}
