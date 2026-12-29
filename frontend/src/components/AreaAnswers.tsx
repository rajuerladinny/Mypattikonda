import { Link } from "react-router-dom";
import { ShopIcon } from "./ShopIcon";
import { categoryIcon } from "./categoryIcon";
import { makeTr } from "./cityText";
import { about } from "./distText";
import "./area-answers.css";

/* The top of an area page: a hospital, medical shop, school, bank and grocery store close by, by name, and how far the
   station is. The server chooses them (area_answers.py): only places whose own name says what they are. In the app the
   health ones are already gone from the answer (inApp.ts). */

export type Answer = { category: string; name: string; area: string | null; dist: number };
export type Travel = { kind: "railway" | "bus" | "metro"; name: string; name_local: string | null; dist: number; slug?: string; several?: boolean };

const KIND: Record<string, [string, string, string]> = {
  hospitals: ["Hospital", "ಆಸ್ಪತ್ರೆ", "ఆసుపత్రి"], pharmacies: ["Medical shop", "ಔಷಧ ಅಂಗಡಿ", "మందుల షాపు"], schools: ["School", "ಶಾಲೆ", "బడి"],
  "banks-atms": ["Bank or ATM", "ಬ್ಯಾಂಕ್ ಅಥವಾ ಎಟಿಎಂ", "బ్యాంకు లేదా ఏటీఎం"], kirana: ["Groceries", "ದಿನಸಿ", "కిరాణా"],
  "transport-stops": ["Bus station", "ಬಸ್ ನಿಲ್ದಾಣ", "బస్టాండ్"],
};
const RIDE: Record<Travel["kind"], [string, string, string, string]> = {
  railway: ["🚆", "Main railway station", "ಮುಖ್ಯ ರೈಲು ನಿಲ್ದಾಣ", "ప్రధాన రైల్వే స్టేషన్"], bus: ["🚌", "Main bus station", "ಮುಖ್ಯ ಬಸ್ ನಿಲ್ದಾಣ", "ప్రధాన బస్ స్టేషన్"],
  metro: ["🚇", "Metro", "ಮೆಟ್ರೋ", "మెట్రో"],
};

/** Places by name, each with its kind and how far it is; `to` gives where a kind leads. */
export function AnswerList({ answers, to, lang }: { answers: Pick<Answer, "category" | "name" | "dist">[]; to: (category: string) => string; lang: string }) {
  const n = lang === "kn" ? 1 : lang === "te" ? 2 : 0;
  if (!answers.length) return null;
  return <ul className="answer-list">{answers.map((a) => <li key={a.category}>
    <Link to={to(a.category)}>
      <ShopIcon kind={categoryIcon(a.category)} />
      <span><small>{KIND[a.category]?.[n]}</small><b lang="en">{a.name.replace(/\s*,\s*/g, ", ")}</b></span>
      <i>{about(a.dist, lang)}</i>
    </Link></li>)}</ul>;
}

export function AreaAnswers({ slug, name, answers, travel, lang }: { slug: string; name: string; answers: Answer[]; travel: Travel[]; lang: string }) {
  const t = makeTr(lang);
  const n = lang === "kn" ? 1 : lang === "te" ? 2 : 0;
  if (!answers.length && !travel.length) return null;
  return <section className="area-top" data-testid="area-answers" aria-labelledby="area-top-h">
    <h2 id="area-top-h">{t(`Close to ${name}`, `${name} ಹತ್ತಿರದಲ್ಲೇ`, `${name} దగ్గరలోనే`)}</h2>
    <AnswerList answers={answers} to={(c) => `/near/${slug}/${c}`} lang={lang} />
    {travel.length > 0 && <dl>{travel.map((r) => <div key={r.kind}>
      <dt><span aria-hidden="true">{RIDE[r.kind][0]}</span> {RIDE[r.kind][n + 1]}</dt>
      <dd>{about(r.dist, lang)}{(r.kind === "metro" || r.several) && <small>{r.slug ? <Link to={`/metro/${r.slug}`}>{n && r.name_local ? r.name_local : r.name} →</Link> : n && r.name_local ? r.name_local : r.name}</small>}</dd></div>)}</dl>}
    <p>{t(`Straight-line distance from the middle of ${name}; the road is longer. Check before you go.`,
      `${name} ಮಧ್ಯದಿಂದ ನೇರ ದೂರ; ರಸ್ತೆ ದೂರ ಹೆಚ್ಚು. ಹೋಗುವ ಮುನ್ನ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.`,
      `${name} మధ్య నుంచి నేరు దూరం; రోడ్డు దూరం ఎక్కువ. వెళ్లే ముందు కనుక్కోండి.`)}</p>
  </section>;
}
