import type { Lang } from "../i18n";

/* Shared by the Last dates page and the home page line. */

export type T3 = [string, string, string];
export interface Deadline {
  id: number; kind: string; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null;
  opens_on: string | null; last_day: string; days_left: number; source_url: string; checked_on: string | null; everywhere: boolean;
}

export const KINDS: { k: string; icon: string; name: T3 }[] = [
  { k: "exam", icon: "📝", name: ["Exams and jobs", "పరీక్షలు, ఉద్యోగాలు", "ಪರೀಕ್ಷೆ, ಉದ್ಯೋಗ"] },
  { k: "admission", icon: "🎓", name: ["Admissions", "అడ్మిషన్లు", "ಪ್ರವೇಶ"] },
  { k: "scheme", icon: "🏛️", name: ["Schemes", "పథకాలు", "ಯೋಜನೆಗಳು"] },
  { k: "documents", icon: "🪪", name: ["Cards and documents", "కార్డులు, పత్రాలు", "ಕಾರ್ಡ್, ದಾಖಲೆಗಳು"] },
  { k: "tax", icon: "🧾", name: ["Tax and bills", "పన్నులు, బిల్లులు", "ತೆರಿಗೆ, ಬಿಲ್‌ಗಳು"] },
  { k: "other", icon: "📌", name: ["Other", "ఇతరాలు", "ಇತರೆ"] },
];

export const pickT = (lang: Lang, x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
export const dTitle = (d: Deadline, lang: Lang) => (lang === "en" ? d.title_en : d.title_te || d.title_en);

/** "3 days left", "Last day today", "Closed". */
export function left(n: number, lang: Lang): string {
  if (n < 0) return pickT(lang, ["Closed", "ముగిసింది", "ಮುಕ್ತಾಯವಾಗಿದೆ"]);
  if (n === 0) return pickT(lang, ["Last day today", "ఈరోజే చివరి రోజు", "ಇಂದೇ ಕೊನೆಯ ದಿನ"]);
  if (n === 1) return pickT(lang, ["Last day tomorrow", "రేపే చివరి రోజు", "ನಾಳೆಯೇ ಕೊನೆಯ ದಿನ"]);
  return pickT(lang, [`${n} days left`, `ఇంకా ${n} రోజులు`, `ಇನ್ನೂ ${n} ದಿನ`]);
}

export const urgency = (n: number) =>
  n < 0 ? "bg-sand text-ink-2" : n <= 1 ? "bg-tomato-600 text-white" : n <= 3 ? "bg-tomato-50 text-tomato-700" : n <= 7 ? "bg-turmeric-100 text-ink" : "bg-leaf-50 text-leaf-800";

