import type { Lang } from "../i18n";

/** The words and look of the "near you" button, shared by its light first version (NearDoor) and the real one (NearYou). */
const WORDS = {
  find: { en: "Find places near you", kn: "ನಿಮ್ಮ ಹತ್ತಿರದ ಸ್ಥಳಗಳನ್ನು ಹುಡುಕಿ", te: "మీ దగ్గరి చోట్లు చూడండి" },
  finding: { en: "Finding you…", kn: "ಹುಡುಕಲಾಗುತ್ತಿದೆ…", te: "మీ లొకేషన్ చూస్తున్నాం…" },
};
export const nearWord = (key: keyof typeof WORDS, lang: Lang) => WORDS[key][lang];
export const nearBox = "mb-3 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-turmeric-200 px-4 py-2 text-left font-bold text-leaf-900 no-underline";
