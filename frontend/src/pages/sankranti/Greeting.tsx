import { type FormEvent, useEffect, useRef, useState } from "react";
import { shareCanvas } from "../../canvasUtil";
import { trackShare } from "../../components/shareCount";
import { useLang } from "../../i18n";
import { siteUrl, useOoru } from "../../ooru";
import { useSay } from "../PhotoContest";
import { drawCard } from "./card";

/** A greeting picture with the family's name, drawn on the phone. */
export function FestivalGreeting({ hello, line, festival, painting }: { hello: string; line: string; festival: "sankranti" | "shivaratri"; painting?: string }) {
  const { town } = useOoru();
  const say = useSay();
  const { lang, pick } = useLang();
  const [name, setName] = useState("");
  const [picture, setPicture] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const who = name.trim();
  const from = who && say(`From ${who}`, `ఇట్లు, ${who}`, `ಇಂತಿ, ${who}`);
  const place = pick(town.name_en, town.name_te);
  useEffect(() => {
    let off = false;
    const wait = setTimeout(async () => {
      const c = await drawCard({ hello, line, from, town: place, site: new URL(siteUrl("")).host }, festival, painting);
      if (off) return;
      canvas.current = c;
      setPicture(c.toDataURL("image/png"));
    }, 250);
    return () => { off = true; clearTimeout(wait); };
  }, [hello, line, from, place, lang, festival, painting]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!canvas.current) return;
    trackShare("wish");
    const url = await shareCanvas(canvas.current, `${festival}.png`, `${hello}${from ? ` ${from}` : ""}\n${siteUrl(`/${festival}`)}`);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = `${festival}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setSaved(true);
  };
  return (
    <section className="sk-greet" id="greeting">
      <div>
        <h2>💌 {say("Send a greeting", "శుభాకాంక్షలు పంపండి", "ಶುಭಾಶಯ ಕಳುಹಿಸಿ")}</h2>
        <p>{say("Type your family's name. The picture is ready to send on WhatsApp.", "మీ కుటుంబం పేరు రాయండి. వాట్సాప్‌లో పంపడానికి చిత్రం సిద్ధం.",
          "ನಿಮ್ಮ ಕುಟುಂಬದ ಹೆಸರು ಬರೆಯಿರಿ. ವಾಟ್ಸ್‌ಆ್ಯಪ್‌ನಲ್ಲಿ ಕಳುಹಿಸಲು ಚಿತ್ರ ಸಿದ್ಧ.")}</p>
        <form onSubmit={send}>
          <label htmlFor="sk-name">{say("Your name or family", "మీ పేరు లేదా కుటుంబం", "ನಿಮ್ಮ ಹೆಸರು ಅಥವಾ ಕುಟುಂಬ")}</label>
          <input id="sk-name" value={name} maxLength={40} autoComplete="off" onChange={(e) => { setName(e.target.value); setSaved(false); }} />
          <button className="btn" disabled={!picture}>{say("Share the picture", "చిత్రాన్ని పంపండి", "ಚಿತ್ರ ಕಳುಹಿಸಿ")}</button>
        </form>
        <p className="small muted">🔒 {say("The name stays on your phone. We never receive it.", "పేరు మీ ఫోన్‌లోనే ఉంటుంది. మాకు రాదు.", "ಹೆಸರು ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ. ನಮಗೆ ಬರುವುದಿಲ್ಲ.")}</p>
        {saved && <p role="status">✓ {say("Picture saved to your downloads. Send it from there.", "చిత్రం డౌన్‌లోడ్స్‌లో ఉంది. అక్కడి నుంచి పంపండి.", "ಚಿತ್ರ ಡೌನ್‌ಲೋಡ್ಸ್‌ನಲ್ಲಿದೆ. ಅಲ್ಲಿಂದ ಕಳುಹಿಸಿ.")}</p>}
      </div>
      {picture ? <img className="sk-card" src={picture} width={1080} height={1350} alt={`${hello} ${from}`.trim()} /> : <div className="sk-card skeleton" aria-hidden="true" />}
    </section>
  );
}
