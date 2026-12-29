import { useLang } from "../i18n";

export type T3 = [string, string, string]; // English, Telugu, Kannada

/** Words given in English, Telugu and Kannada. */
export function useT3() {
  const { lang, pick } = useLang();
  return (x: T3) => (lang === "kn" ? x[2] : pick(x[0], x[1]));
}
