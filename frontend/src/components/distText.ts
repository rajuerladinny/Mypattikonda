/* On its own, so that a page outside Bengaluru's lists can use it (see withArea in areaStore.ts). */
/** "≈ 350 m", "≈ 1.2 km": the same rounding as the page's text for search engines. */
export function about(m: number, lang: string): string {
  const [metre, km] = lang === "te" ? ["మీ.", "కి.మీ."] : lang === "kn" ? ["ಮೀ", "ಕಿಮೀ"] : ["m", "km"];
  return `≈ ${m < 1000 ? `${Math.floor(m / 50) * 50 || 50} ${metre}` : `${(m / 1000).toFixed(1)} ${km}`}`;
}
