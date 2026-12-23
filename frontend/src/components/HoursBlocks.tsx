import { useLang } from "../i18n";

/* Opening hours by tapping: the days as buttons, then the times. Used by a temple or clinic that sends its timings and
   by a shop owner on the private page. */

export interface Block { days: number[]; opens: string; closes: string; opens2: string; closes2: string }
export interface Rule { days: number[]; opens: string; closes: string }
type Say = (en: string, te: string, kn: string) => string;

const DAYS: [string, string, string][] = [["Mon", "సోమ", "ಸೋಮ"], ["Tue", "మంగళ", "ಮಂಗಳ"], ["Wed", "బుధ", "ಬುಧ"], ["Thu", "గురు", "ಗುರು"],
  ["Fri", "శుక్ర", "ಶುಕ್ರ"], ["Sat", "శని", "ಶನಿ"], ["Sun", "ఆది", "ಭಾನು"]];
const CODES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const EVERY = [0, 1, 2, 3, 4, 5, 6];
export const block = (days: number[]): Block => ({ days, opens: "", closes: "", opens2: "", closes2: "" });

export function useSay(): Say {
  const { lang, pick } = useLang();
  return (en, te, kn) => (lang === "kn" ? kn : pick(en, te));
}

/** The form's first look: the hours the shop has now, or one empty row for every day. */
export function toBlocks(rules: Rule[]): Block[] {
  const groups = new Map<string, Rule[]>();
  for (const r of rules) groups.set(r.days.join(), [...(groups.get(r.days.join()) ?? []), r]);
  const out = [...groups.values()].flatMap((g) => Array.from({ length: Math.ceil(g.length / 2) }, (_, i) => g.slice(i * 2, i * 2 + 2)))
    .map(([a, b]) => ({ days: a.days, opens: a.opens, closes: a.closes, opens2: b?.opens ?? "", closes2: b?.closes ?? "" }));
  return out.length ? out : [block(EVERY)];
}

/** "Mon,Tue 09:00-13:00, 16:00-20:00; Sun 10:00-14:00", the form the site keeps hours in. */
export const toSpec = (blocks: Block[]) => blocks.filter((b) => b.opens).map((b) =>
  `${b.days.map((d) => CODES[d]).join(",")} ${b.opens}-${b.closes}${b.opens2 ? `, ${b.opens2}-${b.closes2}` : ""}`).join("; ");

export const isEmpty = (blocks: Block[]) => blocks.every((b) => !b.opens && !b.closes && !b.opens2 && !b.closes2);

/** What is wrong with the rows, in the reader's language, or null. */
export function slip(blocks: Block[], say: Say): string | null {
  if (blocks.some((b) => !b.days.length)) return say("Choose at least one day.", "కనీసం ఒక రోజు ఎంచుకోండి.", "ಕನಿಷ್ಠ ಒಂದು ದಿನ ಆರಿಸಿ.");
  if (blocks.some((b) => !b.opens || !b.closes)) return say("Write both the opening and the closing time.", "తెరిచే, మూసే సమయాలు రెండూ రాయండి.", "ತೆರೆಯುವ ಮತ್ತು ಮುಚ್ಚುವ ಸಮಯ ಎರಡನ್ನೂ ಬರೆಯಿರಿ.");
  if (blocks.some((b) => !!b.opens2 !== !!b.closes2)) return SECOND(say);
  return null;
}
export const SECOND = (say: Say) => say("Write both the opening and the closing time of the second row, or leave both empty.",
      "రెండో వరుసలో తెరిచే, మూసే సమయాలు రెండూ రాయండి, లేదా రెండూ ఖాళీగా వదిలేయండి.", "ಎರಡನೇ ಸಾಲಿನಲ್ಲಿ ತೆರೆಯುವ ಮತ್ತು ಮುಚ್ಚುವ ಸಮಯ ಎರಡನ್ನೂ ಬರೆಯಿರಿ, ಅಥವಾ ಎರಡನ್ನೂ ಖಾಲಿ ಬಿಡಿ.");

export function HoursBlocks({ id, blocks, onChange, required = true }: { id: string; blocks: Block[]; onChange: (next: Block[]) => void; required?: boolean }) {
  const say = useSay();
  const setBlocks = (f: (now: Block[]) => Block[]) => onChange(f(blocks));
  const change = (i: number, next: Partial<Block>) => setBlocks((now) => now.map((b, n) => (n === i ? { ...b, ...next } : b)));
  const time = (i: number, k: "opens" | "closes" | "opens2" | "closes2", label: string, required: boolean) => <div className="field" style={{ flex: "1 1 130px", margin: 0 }}>
    <label htmlFor={`${id}-${k}-${i}`}>{label}</label>
    <input id={`${id}-${k}-${i}`} type="time" className="input" required={required} value={blocks[i][k]} onChange={(e) => change(i, { [k]: e.target.value })} /></div>;
  return <>
    {blocks.map((b, i) => <fieldset key={i} className="panel" style={{ margin: "0 0 12px", padding: 16, border: "1px solid var(--line)" }}>
      <legend style={{ fontWeight: 700, padding: "0 6px" }}>{i === 0 ? say("Timings", "సమయాలు", "ಸಮಯ") : say("Other days", "వేరే రోజులు", "ಬೇರೆ ದಿನಗಳು")}</legend>
      <div className="chips" role="group" aria-label={say("Days", "రోజులు", "ದಿನಗಳು")} style={{ marginBottom: 12 }}>{DAYS.map((d, n) => {
        const on = b.days.includes(n);
        return <button key={n} type="button" className={`chip${on ? " chip-on" : ""}`} aria-pressed={on}
          onClick={() => change(i, { days: on ? b.days.filter((x) => x !== n) : [...b.days, n].sort() })}>{say(...d)}</button>;
      })}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {time(i, "opens", say("Opens", "తెరిచే సమయం", "ತೆರೆಯುವ ಸಮಯ"), required)}{time(i, "closes", say("Closes", "మూసే సమయం", "ಮುಚ್ಚುವ ಸಮಯ"), required)}</div>
      <p className="small muted" style={{ margin: "12px 0 4px" }}>{say("Opens again later the same day? (optional)", "అదే రోజు మళ్లీ తెరుస్తారా? (ఐచ్ఛికం)", "ಅದೇ ದಿನ ಮತ್ತೆ ತೆರೆಯುತ್ತದೆಯೇ? (ಐಚ್ಛಿಕ)")}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {time(i, "opens2", say("Opens again", "మళ్లీ తెరిచే సమయం", "ಮತ್ತೆ ತೆರೆಯುವ ಸಮಯ"), false)}{time(i, "closes2", say("Closes again", "మళ్లీ మూసే సమయం", "ಮತ್ತೆ ಮುಚ್ಚುವ ಸಮಯ"), false)}</div>
      {i > 0 && <p style={{ margin: "12px 0 0" }}><button type="button" className="linkish small" onClick={() => setBlocks((now) => now.filter((_, n) => n !== i))}>{say("Remove these days", "ఈ రోజులు తీసేయండి", "ಈ ದಿನಗಳನ್ನು ತೆಗೆದುಹಾಕಿ")}</button></p>}
    </fieldset>)}
    {blocks.length < 4 && <p style={{ marginTop: 0 }}><button type="button" className="btn btn-quiet btn-small" onClick={() => {
      // the days not ticked above; when all are, the person unticks the ones that differ
      setBlocks((now) => [...now, block(EVERY.filter((d) => !now.some((b) => b.days.includes(d))))]);
    }}>+ {say("Different times on some days", "కొన్ని రోజుల్లో వేరే సమయాలు", "ಕೆಲವು ದಿನ ಬೇರೆ ಸಮಯ")}</button></p>}
  </>;
}
